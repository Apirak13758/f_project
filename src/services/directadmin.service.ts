interface DirectAdminServerConfig {
  id: string
  name: string
  description: string
  url: string
  username: string
  password: string
}

const DIRECTADMIN_SERVERS: DirectAdminServerConfig[] = [
  {
    id: 'external-dns',
    name: 'External DNS',
    description: 'DirectAdmin DNS server (external)',
    url: process.env.DIRECTADMIN_URL ?? '',
    username: process.env.DIRECTADMIN_USERNAME ?? '',
    password: process.env.DIRECTADMIN_PASSWORD ?? '',
  },
]

function getServerById(serverId: string): DirectAdminServerConfig | undefined {
  return DIRECTADMIN_SERVERS.find(s => s.id === serverId)
}

function requireServer(serverId: string): DirectAdminServerConfig {
  const server = getServerById(serverId)
  if (!server) throw new Error(`DirectAdmin server not found: ${serverId}`)
  if (!server.url) throw new Error(`DirectAdmin server "${serverId}" has no URL configured`)
  return server
}

function authHeader(server: DirectAdminServerConfig): string {
  const credentials = Buffer.from(`${server.username}:${server.password}`).toString('base64')
  return `Basic ${credentials}`
}

async function daFetch(server: DirectAdminServerConfig, path: string, init?: RequestInit): Promise<string> {
  const url = `${server.url.replace(/\/$/, '')}${path}`
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: authHeader(server),
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(init?.headers ?? {}),
    },
    // DirectAdmin often uses self-signed certs or IP-only SANs
    tls: { rejectUnauthorized: false },
  } as any)
  return res.text()
}

// Impersonate a user via DirectAdmin's "admin|username:password" Basic auth format.
// This lets the admin call user-level endpoints (e.g. CMD_API_DNS_CONTROL) as that user.
async function daFetchAsUser(server: DirectAdminServerConfig, username: string, path: string, init?: RequestInit): Promise<string> {
  const url = `${server.url.replace(/\/$/, '')}${path}`
  const credentials = Buffer.from(`${server.username}|${username}:${server.password}`).toString('base64')
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(init?.headers ?? {}),
    },
    tls: { rejectUnauthorized: false },
  } as any)
  return res.text()
}

function parseResponse(body: string): { error: string; text: string } {
  const params = new URLSearchParams(body)
  return {
    error: params.get('error') ?? '1',
    text: params.get('text') ?? body,
  }
}

// Newer DA returns the updated BIND zone file on successful write ops instead of error=0&text=...
function parseWriteResponse(body: string): void {
  const trimmed = body.trim()
  if (trimmed.startsWith('$TTL') || trimmed.startsWith('; Zone') || /\d+\s+IN\s+SOA/i.test(trimmed)) return
  const { error, text } = parseResponse(body)
  if (error !== '0') throw new Error(text || 'DirectAdmin returned an error')
}

// ── DNS record types ──

export interface DaZoneRecord {
  type: string
  name: string
  value: string
  ttl: number
  priority?: number
}

// ── URL-encoded format parser (older DirectAdmin versions) ──
const RECORD_TYPE_PREFIXES = [
  { type: 'A',     prefix: 'a'     },
  { type: 'AAAA',  prefix: 'aaaa'  },
  { type: 'CNAME', prefix: 'cname' },
  { type: 'MX',    prefix: 'mx'    },
  { type: 'TXT',   prefix: 'txt'   },
  { type: 'NS',    prefix: 'ns'    },
  { type: 'PTR',   prefix: 'ptr'   },
  { type: 'SRV',   prefix: 'srv'   },
]

function parseUrlEncodedRecords(body: string): DaZoneRecord[] {
  const p = new URLSearchParams(body)
  const records: DaZoneRecord[] = []
  for (const { type, prefix } of RECORD_TYPE_PREFIXES) {
    for (let i = 0; ; i++) {
      const name = p.get(`${prefix}${i}`)
      if (name === null) break
      const value = p.get(`${prefix}_val${i}`) ?? ''
      const ttl = parseInt(p.get(`${prefix}_ttl${i}`) ?? '14400') || 14400
      const hasPriority = type === 'MX' || type === 'SRV'
      const priority = hasPriority ? (parseInt(p.get(`${prefix}_prio${i}`) ?? '10') || 10) : undefined
      records.push({ type, name, value, ttl, ...(priority !== undefined ? { priority } : {}) })
    }
  }
  return records
}

// ── BIND zone file parser (newer DirectAdmin versions return raw zone files) ──
function parseBindZoneFile(zoneText: string, zoneName: string): DaZoneRecord[] {
  // Flatten parenthetical groups (SOA serials, multi-line DKIM TXT)
  const flat = zoneText.replace(/\(([^)]*)\)/gs, (_, inner) =>
    inner.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()
  )

  const zoneApex = zoneName.endsWith('.') ? zoneName : `${zoneName}.`

  function normName(raw: string): string {
    if (raw === '@') return ''
    if (raw === zoneApex || raw === zoneName) return ''
    const suffix = `.${zoneApex}`
    if (raw.endsWith(suffix)) return raw.slice(0, -suffix.length)
    if (!raw.endsWith('.')) return raw   // already relative
    return raw.slice(0, -1)             // external FQDN — strip trailing dot
  }

  const records: DaZoneRecord[] = []

  for (const rawLine of flat.split(/[\r\n]+/)) {
    const line = rawLine.replace(/;.*$/, '').trim()
    if (!line || line.startsWith('$')) continue

    // name [ttl] IN type rdata
    const m = line.match(/^(\S+)\s+(?:(\d+)\s+)?IN\s+(\S+)(?:\s+(.*))?$/i)
    if (!m) continue

    const [, rawName, ttlStr, rawType, rdata = ''] = m
    const name = normName(rawName)
    const ttl = parseInt(ttlStr ?? '300') || 300
    const type = rawType.toUpperCase()
    const rd = rdata.trim()

    switch (type) {
      case 'A':
      case 'AAAA':
        records.push({ type, name, value: rd, ttl })
        break
      case 'CNAME':
      case 'NS':
      case 'PTR':
        records.push({ type, name, value: rd.replace(/\.$/, ''), ttl })
        break
      case 'MX': {
        const mx = rd.match(/^(\d+)\s+(\S+)$/)
        if (mx) records.push({ type, name, value: mx[2].replace(/\.$/, ''), ttl, priority: parseInt(mx[1]) })
        break
      }
      case 'TXT': {
        // Join all quoted segments; fall back to raw value if unquoted
        const segs = [...rd.matchAll(/"([^"]*)"/g)].map(s => s[1])
        records.push({ type, name, value: segs.length ? segs.join('') : rd.replace(/^"|"$/g, ''), ttl })
        break
      }
      case 'SRV': {
        const srv = rd.match(/^(\d+)\s+(\d+)\s+(\d+)\s+(\S+)$/)
        if (srv) records.push({ type, name, value: `${srv[2]} ${srv[3]} ${srv[4].replace(/\.$/, '')}`, ttl, priority: parseInt(srv[1]) })
        break
      }
      // SOA: skip — not useful for record management
    }
  }

  return records
}

// ── Public API ──

export function getServers() {
  return DIRECTADMIN_SERVERS.map(({ id, name, description, url }) => ({ id, name, description, url }))
}

export async function listDomains(serverId: string): Promise<string[]> {
  const server = requireServer(serverId)

  // Admin is above reseller level — CMD_API_ALLDOMAINS is reseller-only.
  // Enumerate all users then collect their domains from user config + additional domains endpoint.
  const usersBody = await daFetch(server, '/CMD_API_SHOW_ALL_USERS')
  const users = new URLSearchParams(usersBody).getAll('list[]')
  if (users.length === 0) return []

  const allDomains = new Set<string>()

  await Promise.all(users.map(async (user) => {
    try {
      const [cfgBody, addlBody] = await Promise.all([
        daFetch(server, `/CMD_API_SHOW_USER_CONFIG?user=${encodeURIComponent(user)}`),
        daFetch(server, `/CMD_API_ADDITIONAL_DOMAINS?user=${encodeURIComponent(user)}`),
      ])
      const cfg = new URLSearchParams(cfgBody)
      const primary = cfg.get('domain')
      if (primary) allDomains.add(primary)
      // additional domains: colon-separated in `domains` key
      ;(cfg.get('domains') ?? '').split(':').filter(Boolean).forEach(d => allDomains.add(d.trim()))
      // also from dedicated endpoint
      new URLSearchParams(addlBody).getAll('list[]').forEach(d => allDomains.add(d.trim()))
    } catch {}
  }))

  return [...allDomains].filter(Boolean).sort()
}

export async function addDomain(serverId: string, domain: string): Promise<{ success: boolean; message: string }> {
  const server = requireServer(serverId)
  const body = await daFetch(server, '/CMD_DNS_ADMIN', {
    method: 'POST',
    body: new URLSearchParams({ action: 'add', domain }).toString(),
  })
  parseWriteResponse(body)
  return { success: true, message: `Added domain "${domain}" successfully` }
}

// Resolve which user/reseller owns a domain so admin can specify user= in API calls.
async function findDomainOwner(server: DirectAdminServerConfig, domain: string): Promise<string | null> {
  const domainLower = domain.toLowerCase()

  async function checkAccounts(accounts: string[]): Promise<string | null> {
    for (const account of accounts) {
      try {
        const [cfgBody, addlBody] = await Promise.all([
          daFetch(server, `/CMD_API_SHOW_USER_CONFIG?user=${encodeURIComponent(account)}`),
          daFetch(server, `/CMD_API_ADDITIONAL_DOMAINS?user=${encodeURIComponent(account)}`),
        ])
        const p = new URLSearchParams(cfgBody)
        const primary = (p.get('domain') ?? '').toLowerCase()
        const extra = (p.get('domains') ?? '').split(':').map(d => d.trim().toLowerCase()).filter(Boolean)
        const addl = new URLSearchParams(addlBody).getAll('list[]').map(d => d.trim().toLowerCase())
        if ([primary, ...extra, ...addl].includes(domainLower)) return account
      } catch {}
    }
    return null
  }

  // 1. Regular users
  const usersBody = await daFetch(server, '/CMD_API_SHOW_ALL_USERS')
  const users = new URLSearchParams(usersBody).getAll('list[]')
  const userOwner = await checkAccounts(users)
  if (userOwner) return userOwner

  // 2. Resellers
  const resellersBody = await daFetch(server, '/CMD_API_SHOWRESELLERS')
  const resellers = new URLSearchParams(resellersBody).getAll('list[]')
  const resellerOwner = await checkAccounts(resellers)
  if (resellerOwner) return resellerOwner

  // 3. Admin's own domains
  const adminOwner = await checkAccounts([server.username])
  if (adminOwner) return adminOwner

  return null
}

export async function deleteDomain(serverId: string, domain: string): Promise<{ success: boolean; message: string }> {
  const server = requireServer(serverId)
  const owner = await findDomainOwner(server, domain)
  const params: Record<string, string> = { action: 'delete', domain }
  if (owner) params.user = owner
  const body = await daFetch(server, '/CMD_DNS_ADMIN', {
    method: 'POST',
    body: new URLSearchParams(params).toString(),
  })
  parseWriteResponse(body)
  return { success: true, message: `Deleted domain "${domain}" successfully` }
}

// ── Zone record management ──

export async function listZoneRecords(serverId: string, domain: string): Promise<DaZoneRecord[]> {
  const server = requireServer(serverId)
  const owner = await findDomainOwner(server, domain)
  const fetch = owner
    ? (path: string) => daFetchAsUser(server, owner, path)
    : (path: string) => daFetch(server, path)
  const body = await fetch(`/CMD_API_DNS_CONTROL?domain=${encodeURIComponent(domain)}`)
  // Newer DA versions return a raw BIND zone file; older ones use URL-encoded key=value format
  const trimmed = body.trim()
  if (trimmed.startsWith('$TTL') || trimmed.startsWith('; Zone') || /\d+\s+IN\s+SOA/.test(trimmed)) {
    return parseBindZoneFile(body, domain)
  }
  const { error, text } = parseResponse(body)
  if (error !== '0') throw new Error(text || 'DirectAdmin: failed to load DNS records')
  return parseUrlEncodedRecords(body)
}

export async function addZoneRecord(
  serverId: string,
  domain: string,
  type: string,
  name: string,
  value: string,
  ttl: number,
  priority?: number
): Promise<{ success: boolean; message: string }> {
  const server = requireServer(serverId)
  const owner = await findDomainOwner(server, domain)
  const params: Record<string, string> = { action: 'add', domain, type, name, value, ttl: String(ttl) }
  if (priority !== undefined) params.priority = String(priority)
  const init = { method: 'POST', body: new URLSearchParams(params).toString() }
  const body = owner
    ? await daFetchAsUser(server, owner, '/CMD_API_DNS_CONTROL', init)
    : await daFetch(server, '/CMD_API_DNS_CONTROL', init)
  parseWriteResponse(body)
  return { success: true, message: `Added ${type} record for "${name}"` }
}

export async function deleteZoneRecord(
  serverId: string,
  domain: string,
  type: string,
  name: string,
  value: string,
  priority?: number
): Promise<{ success: boolean; message: string }> {
  const server = requireServer(serverId)
  const owner = await findDomainOwner(server, domain)
  const params: Record<string, string> = { action: 'delete', domain, type, name, value }
  if (priority !== undefined) params.priority = String(priority)
  const init = { method: 'POST', body: new URLSearchParams(params).toString() }
  const body = owner
    ? await daFetchAsUser(server, owner, '/CMD_API_DNS_CONTROL', init)
    : await daFetch(server, '/CMD_API_DNS_CONTROL', init)
  parseWriteResponse(body)
  return { success: true, message: `Deleted ${type} record for "${name}"` }
}
