import { Client, Change, Attribute } from 'ldapts';
import { randomInt } from 'crypto';
import type {
  LdapServerConfig,
  LdapUser,
  LdapOuNode,
  ProcessedLdapUser,
  CreateLdapUserRequest,
  UpdateLdapUserRequest,
  LdapOperationResult,
  AccountStatus,
  ServerStatus
} from '../models/ldap.model';

// ── LDAP Server Registry ──
// Scalable: add more servers here in the future
const LDAP_SERVERS: LdapServerConfig[] = [
  {
    id: 'itkmitl',
    name: 'ITKMITL AD (Internal)',
    description: 'เซิร์ฟเวอร์ LDAP ภายใน สำหรับบุคลากร นักศึกษา และเจ้าหน้าที่',
    url: process.env.LDAP_URL || 'ldap://nitrogen.it.kmitl.ac.th',
    baseDn: process.env.LDAP_BASE_DN || 'DC=it,DC=kmitl,DC=ac,DC=th',
    bindDn: process.env.LDAP_BIND_DN || '',
    bindPassword: process.env.LDAP_BIND_PASSWORD || '',
    type: 'internal',
    // ITKMITL AD is Active Directory — uses sAMAccountName, objectClass=user
    directoryType: 'ad',
    ldapsUrl: process.env.LDAP_LDAPS_URL || ''
  },
  {
    id: 'identitium',
    name: 'Identitium (External)',
    description: 'เซิร์ฟเวอร์ LDAP สำหรับกิจกรรม (Events) และผู้ใช้ภายนอก',
    url: process.env.OPEN_LDAP_URL || 'identitium.it.kmitl.ac.th',
    baseDn: process.env.OPEN_LDAP_BASE_DN || 'dc=it,dc=kmitl,dc=ac,dc=th',
    bindDn: process.env.OPEN_LDAP_BIND_DN || '',
    bindPassword: process.env.OPEN_LDAP_BIND_PASSWORD || '',
    type: 'external',
    usersOuBase: 'ou=Events',
    // Identitium is OpenLDAP — uses uid, objectClass=inetOrgPerson
    directoryType: 'openldap'
  }
];

// ── Helpers ──

export function getServerById(serverId: string): LdapServerConfig | undefined {
  return LDAP_SERVERS.find(s => s.id === serverId);
}

export async function withLdapClient<T>(
  server: LdapServerConfig,
  fn: (client: Client) => Promise<T>,
  timeoutMs = 20000
): Promise<T> {
  const client = new Client({ url: server.url, connectTimeout: 10000 });
  const opTimeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('ETIMEDOUT')), timeoutMs)
  );
  try {
    const result = await Promise.race([
      (async () => {
        await client.bind(server.bindDn, server.bindPassword);
        return fn(client);
      })(),
      opTimeout
    ]);
    return result;
  } finally {
    try { await client.unbind(); } catch {}
  }
}

async function withLdapsClient<T>(
  server: LdapServerConfig,
  fn: (client: Client) => Promise<T>,
  timeoutMs = 20000
): Promise<T> {
  const tlsOpts = { rejectUnauthorized: false };
  const opTimeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('ETIMEDOUT')), timeoutMs)
  );

  // Try LDAPS (port 636) first; fall back to StartTLS on plain LDAP port if LDAPS unavailable
  const ldapsUrl = server.ldapsUrl || (() => {
    const u = new URL(server.url);
    u.protocol = 'ldaps:';
    if (u.port === '389' || u.port === '') u.port = '636';
    return u.toString();
  })();

  const tryLdaps = async (): Promise<T> => {
    const client = new Client({ url: ldapsUrl, connectTimeout: 10000, tlsOptions: tlsOpts });
    try {
      return await Promise.race([
        (async () => {
          await client.bind(server.bindDn, server.bindPassword);
          return fn(client);
        })(),
        opTimeout
      ]);
    } finally {
      try { await client.unbind(); } catch {}
    }
  };

  // StartTLS: connect on plain port then upgrade to TLS in-band
  const tryStartTls = async (): Promise<T> => {
    const client = new Client({ url: server.url, connectTimeout: 10000 });
    try {
      return await Promise.race([
        (async () => {
          await client.startTLS(tlsOpts);
          await client.bind(server.bindDn, server.bindPassword);
          return fn(client);
        })(),
        opTimeout
      ]);
    } finally {
      try { await client.unbind(); } catch {}
    }
  };

  try {
    return await tryLdaps();
  } catch (ldapsErr: any) {
    // LDAPS connection refused or timeout — try StartTLS on plain LDAP port
    if (ldapsErr?.code === 'ECONNREFUSED' || ldapsErr?.code === 'ETIMEDOUT' || ldapsErr?.code === 'ECONNRESET') {
      return await tryStartTls();
    }
    throw ldapsErr;
  }
}

function mkChange(operation: 'add' | 'delete' | 'replace', type: string, values: string | string[]): Change {
  return new Change({
    operation,
    modification: new Attribute({ type, values: Array.isArray(values) ? values : [values] })
  });
}

function parseOUsFromDN(dn: string): { activity: string; round: string } {
  const ouMatches = dn.match(/ou=([^,]+)/gi) || [];
  const ous = ouMatches.map(ou => ou.substring(3));
  const filteredOus = ous.filter(ou => !['Events', 'Users', 'People'].includes(ou));
  return {
    round: filteredOus[0] || '',
    activity: filteredOus[1] || ''
  };
}

/** Parse DN from AD to extract role (Staff/Lecturer/Student) */
function parseRoleFromDN(dn: string): string {
  if (dn.includes('Staff')) return 'Staff';
  if (dn.includes('Lecturer')) return 'Lecturer';
  if (dn.includes('Student')) return 'Student';
  return '';
}

/** Parse department/faculty from DN */
function parseDepartmentFromDN(dn: string): string {
  const ouMatches = dn.match(/OU=([^,]+)/g) || [];
  const ous = ouMatches.map(ou => ou.substring(3));
  const filteredOus = ous.filter(ou =>
    !['Users', 'People', 'Staff', 'Student', 'Lecturer', 'Domain Controllers'].includes(ou)
  );
  return filteredOus[0] || '';
}

/**
 * Convert Windows FILETIME (100-ns ticks since 1601-01-01) to ISO date string.
 * Returns null for "never" sentinel values (0 or Long.MAX_VALUE).
 */
function winFileTimeToIso(raw: string | undefined | null): string | null {
  const s = String(raw || '0');
  if (!s || s === '0' || s === '9223372036854775807') return null;
  try {
    const EPOCH_DIFF = BigInt('116444736000000000'); // 100-ns ticks between 1601 and 1970
    const ticks = BigInt(s);
    const unixMs = Number((ticks - EPOCH_DIFF) / BigInt(10000));
    if (unixMs <= 0) return null;
    return new Date(unixMs).toISOString();
  } catch {
    return null;
  }
}

// userAccountControl bit flags
const UAC = {
  ACCOUNTDISABLE:    0x0002,
  PASSWD_CANT_CHANGE: 0x0040,
  DONT_EXPIRE_PASSWD: 0x10000,
  PASSWORD_EXPIRED:  0x800000
} as const;

/** Parse full account status from AD entry */
function parseAdAccountStatus(entry: any): AccountStatus {
  const uac = parseInt(String(entry.userAccountControl || '512'));
  const lockoutTime = String(entry.lockoutTime || '0');
  const accountExpires = String(entry.accountExpires || '0');
  const badPwdCount = parseInt(String(entry.badPwdCount || '0'));

  // Core flags derived from userAccountControl
  const isDisabled          = (uac & UAC.ACCOUNTDISABLE) !== 0;
  const passwordNeverExpires = (uac & UAC.DONT_EXPIRE_PASSWD) !== 0;
  const passwordExpired     = (uac & UAC.PASSWORD_EXPIRED) !== 0;
  const canChangePassword   = (uac & UAC.PASSWD_CANT_CHANGE) === 0;

  // lockoutTime: non-zero Windows FILETIME = account locked
  const isLocked = lockoutTime !== '0' && lockoutTime !== '';

  // accountExpires: convert and compare to now
  let isExpired = false;
  let expireDate: string | null = null;
  const expireIso = winFileTimeToIso(accountExpires);
  if (expireIso) {
    expireDate = expireIso.split('T')[0];
    isExpired = new Date(expireIso) < new Date();
  }

  // Last logon / password set dates
  const lastLogon  = winFileTimeToIso(String(entry.lastLogon  || '0'));
  const pwdLastSet = winFileTimeToIso(String(entry.pwdLastSet || '0'));

  return {
    isDisabled,
    isLocked,
    isExpired,
    passwordExpired,
    passwordNeverExpires,
    canChangePassword,
    expireDate,
    lastLogon,
    pwdLastSet,
    badPwdCount,
    userAccountControl: uac,
    lockoutTime
  };
}

/** Parse account status from OpenLDAP shadowExpire */
function parseOpenLdapAccountStatus(entry: any): AccountStatus {
  const shadowExpire = String(entry.shadowExpire || '');

  const base: AccountStatus = {
    isDisabled: false,
    isLocked: false,
    isExpired: false,
    passwordExpired: false,
    passwordNeverExpires: true,
    canChangePassword: true,
    expireDate: null,
    lastLogon: null,
    pwdLastSet: null
  };

  // No expiry set → always valid
  if (!shadowExpire || shadowExpire === '0') return base;

  // -1 = explicitly disabled by admin
  if (shadowExpire === '-1') {
    return { ...base, isDisabled: true, passwordNeverExpires: false };
  }

  // Days since Unix epoch
  const expireDays = parseInt(shadowExpire);
  const expireMs = expireDays * 24 * 60 * 60 * 1000;
  const expireDate = new Date(expireMs);
  const isExpired = expireDate < new Date();

  return {
    ...base,
    isExpired,
    isDisabled: isExpired,
    passwordNeverExpires: false,
    expireDate: expireDate.toISOString().split('T')[0]
  };
}

function generateRandomPassword(length = 12): string {
  const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lowercase = 'abcdefghijklmnopqrstuvwxyz';
  const numbers = '0123456789';
  const special = '!@#$%&*_+-=';
  const all = uppercase + lowercase + numbers + special;

  let password = '';
  password += uppercase[randomInt(uppercase.length)];
  password += lowercase[randomInt(lowercase.length)];
  password += numbers[randomInt(numbers.length)];
  password += special[randomInt(special.length)];

  for (let i = 4; i < length; i++) {
    password += all[randomInt(all.length)];
  }

  // Fisher-Yates shuffle using crypto randomInt
  const chars = password.split('');
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/** Map raw LDAP/network errors to Thai-language human-readable messages. Always appends original message. */
export function ldapErrorMessage(err: unknown): string {
  const msg = String((err as any)?.message ?? err ?? '');
  if (msg.includes('ECONNREFUSED'))
    return `ไม่สามารถเชื่อมต่อ LDAP Server ได้: ${msg}`;
  if (msg.includes('ETIMEDOUT') || msg.toLowerCase().includes('timeout'))
    return `การเชื่อมต่อ timeout — Server ไม่ตอบสนอง: ${msg}`;
  if (msg.includes('ENOTFOUND'))
    return `ไม่สามารถ resolve ชื่อ Server — ตรวจสอบ DNS: ${msg}`;
  if (msg.includes('code: 49') || msg.toLowerCase().includes('invalid credentials'))
    return `Bind credentials ไม่ถูกต้อง: ${msg}`;
  if (msg.includes('code: 50') || msg.toLowerCase().includes('insufficient access'))
    return `ไม่มีสิทธิ์แก้ไขข้อมูลนี้: ${msg}`;
  if (msg.includes('code: 32') || msg.toLowerCase().includes('no such object'))
    return `ไม่พบ entry ใน Directory: ${msg}`;
  if (msg.includes('code: 19') || msg.toLowerCase().includes('constraint violation'))
    return `ค่าไม่ถูกต้องตาม AD policy (เช่น password policy): ${msg}`;
  return `เกิดข้อผิดพลาด LDAP: ${msg}`;
}

/** Validate a value intended for use as a DN component (RDN value). Throws if dangerous chars found. */
function validateDnComponent(value: string, label: string): string {
  if (/[,+="\\<>;]/.test(value)) {
    throw new Error(`${label} มีอักขระที่ไม่อนุญาตใน DN: "${value}"`);
  }
  return value;
}

/** Map a raw AD search entry to a ProcessedLdapUser. */
function mapAdEntryToUser(
  entry: any,
  serverId: string,
  opts: { activity?: string; round?: string } = {}
): ProcessedLdapUser {
  const dn = entry.dn || '';
  const samAccountName = String(entry.sAMAccountName || '');
  const displayName = String(entry.displayName || '');
  const cn = String(entry.cn || displayName);
  const sn = String(entry.sn || '');
  const accountStatus = parseAdAccountStatus(entry);
  return {
    uid: samAccountName,
    sAMAccountName: samAccountName,
    userPrincipalName: String(entry.userPrincipalName || ''),
    cn,
    sn,
    givenName: String(entry.givenName || ''),
    displayName,
    mail: String(entry.mail || ''),
    dn,
    userAccountControl: parseInt(String(entry.userAccountControl || '512')),
    lockoutTime: String(entry.lockoutTime || '0'),
    accountExpires: String(entry.accountExpires || '9223372036854775807'),
    badPwdCount: parseInt(String(entry.badPwdCount || '0')),
    lastLogon: String(entry.lastLogon || '0'),
    pwdLastSet: String(entry.pwdLastSet || '0'),
    fullName: displayName || `${cn} ${sn}`.trim(),
    activity: opts.activity ?? parseRoleFromDN(dn),
    round: opts.round ?? parseDepartmentFromDN(dn),
    serverId,
    accountStatus
  };
}

/** Return full OU/group tree from the server's baseDn (max depth 10). */
export async function browseTree(serverId: string): Promise<TreeNode[]> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  return withLdapClient(server, async (client) => {
    // WARNING: depth-10 walk issues sequential searches per OU; slow on large AD forests
    return buildLdapTree(client, server.baseDn, 0, 10);
  });
}

/** Return all non-binary attributes for any LDAP entry by its exact DN. */
export async function getEntryAttributes(
  serverId: string,
  dn: string
): Promise<Record<string, string | string[]>> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  return withLdapClient(server, async (client) => {
    const result = await client.search(dn, {
      scope: 'base',
      filter: '(objectClass=*)',
      attributes: ['*']
    });
    if (result.searchEntries.length === 0) throw new Error(`ไม่พบ entry: ${dn}`);
    const entry = result.searchEntries[0];
    const attrs: Record<string, string | string[]> = { dn: entry.dn };
    for (const [key, val] of Object.entries(entry)) {
      if (key === 'dn') continue;
      if (Buffer.isBuffer(val)) continue;
      if (Array.isArray(val)) {
        const filtered = (val as any[]).filter(v => !Buffer.isBuffer(v)).map(String);
        if (filtered.length > 0) attrs[key] = filtered;
      } else {
        attrs[key] = String(val ?? '');
      }
    }
    return attrs;
  });
}

// ── Public API ──

/** Get list of configured LDAP servers */
export function getServers(): Omit<LdapServerConfig, 'bindDn' | 'bindPassword'>[] {
  return LDAP_SERVERS.map(({ bindDn, bindPassword, ...safe }) => safe);
}

/** Check connection status and user count for a specific LDAP server */
export async function getServerStatus(serverId: string): Promise<ServerStatus> {
  const server = getServerById(serverId);
  if (!server) {
    return { serverId, connected: false, userCount: 0, error: 'ไม่พบ server' };
  }

  try {
    return await withLdapClient(server, async (client) => {
      const filter = server.directoryType === 'ad'
        ? '(&(objectClass=user)(objectCategory=person)(sAMAccountName=*))'
        : '(objectClass=inetOrgPerson)';

      const searchDn = server.directoryType === 'openldap' && server.usersOuBase
        ? `${server.usersOuBase},${server.baseDn}`
        : server.baseDn;

      const result = await client.search(searchDn, {
        scope: 'sub',
        filter,
        attributes: ['dn'],
        paged: { pageSize: 1000 }
      });

      return { serverId, connected: true, userCount: result.searchEntries.length };
    });
  } catch (err: any) {
    return { serverId, connected: false, userCount: 0, error: err.message };
  }
}

/** Get users from a specific LDAP server */
export async function getUsers(serverId: string): Promise<ProcessedLdapUser[]> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    if (server.directoryType === 'ad') {
      // ── Active Directory (ITKMITL AD) ──
      const searchDn = server.baseDn;
      const result = await client.search(searchDn, {
        scope: 'sub',
        filter: '(&(objectClass=user)(objectCategory=person)(sAMAccountName=*))',
        attributes: [
          'sAMAccountName', 'userPrincipalName',
          'displayName', 'cn', 'sn', 'givenName', 'mail', 'dn',
          'userAccountControl', 'lockoutTime', 'accountExpires',
          'badPwdCount', 'lastLogon', 'pwdLastSet'
        ],
        paged: { pageSize: 500 }
      });

      return result.searchEntries.map(entry => mapAdEntryToUser(entry, serverId));

    } else {
      // ── OpenLDAP (Identitium) ──
      const searchDn = server.usersOuBase
        ? `${server.usersOuBase},${server.baseDn}`
        : server.baseDn;

      const result = await client.search(searchDn, {
        scope: 'sub',
        filter: '(objectClass=inetOrgPerson)',
        attributes: ['uid', 'cn', 'sn', 'givenName', 'displayName', 'mail', 'dn', 'shadowExpire'],
        paged: { pageSize: 500 }   // same paging control as the AD branch
      });

      return result.searchEntries.map(entry => {
        const dn = entry.dn || '';
        const { activity, round } = parseOUsFromDN(dn);
        const cn = String(entry.cn || '');
        const sn = String(entry.sn || '');
        const accountStatus = parseOpenLdapAccountStatus(entry);

        return {
          uid: String(entry.uid || ''),
          cn,
          sn,
          givenName: String(entry.givenName || ''),
          displayName: String(entry.displayName || ''),
          mail: String(entry.mail || ''),
          dn,
          shadowExpire: String(entry.shadowExpire || ''),
          fullName: `${cn} ${sn}`.trim(),
          activity,
          round,
          serverId,
          accountStatus
        };
      });
    }
  });
}

/** Get a single user by UID from a specific server */
export async function getUserByUid(serverId: string, uid: string): Promise<LdapUser | null> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const filter = server.directoryType === 'ad'
      ? `(sAMAccountName=${uid})`
      : `(uid=${uid})`;

    if (server.directoryType === 'ad') {
      // ── Active Directory ──
      const result = await client.search(server.baseDn, {
        scope: 'sub',
        filter,
        attributes: [
          'sAMAccountName', 'userPrincipalName',
          'cn', 'sn', 'givenName', 'displayName', 'mail', 'dn',
          'userAccountControl', 'lockoutTime', 'accountExpires',
          'badPwdCount', 'lastLogon', 'pwdLastSet'
        ]
      });

      if (result.searchEntries.length === 0) return null;
      const entry = result.searchEntries[0];
      const samAccountName = String(entry.sAMAccountName || '');

      // Compute status flags directly from entry
      const status = parseAdAccountStatus(entry);

      // Return flat structure matching expected AD schema
      return {
        uid: samAccountName,
        sAMAccountName: samAccountName,
        userPrincipalName: String(entry.userPrincipalName || ''),
        cn: String(entry.cn || ''),
        sn: String(entry.sn || ''),
        givenName: String(entry.givenName || ''),
        displayName: String(entry.displayName || ''),
        mail: String(entry.mail || ''),
        dn: entry.dn || '',
        // AD numeric fields (proper types)
        userAccountControl: parseInt(String(entry.userAccountControl || '512')),
        lockoutTime: String(entry.lockoutTime || '0'),
        accountExpires: String(entry.accountExpires || '9223372036854775807'),
        badPwdCount: parseInt(String(entry.badPwdCount || '0')),
        lastLogon: String(entry.lastLogon || '0'),
        pwdLastSet: String(entry.pwdLastSet || '0'),
        // Computed status fields (flat, same level as raw attrs)
        isDisabled: status.isDisabled,
        isLocked: status.isLocked,
        isExpired: status.isExpired,
        passwordExpired: status.passwordExpired,
        passwordNeverExpires: status.passwordNeverExpires,
        canChangePassword: status.canChangePassword
      };
    } else {
      // ── OpenLDAP ──
      const result = await client.search(server.baseDn, {
        scope: 'sub',
        filter,
        attributes: [
          'uid', 'cn', 'sn', 'givenName', 'displayName', 'mail', 'dn',
          'uidNumber', 'gidNumber', 'homeDirectory', 'objectClass', 'shadowExpire'
        ]
      });

      if (result.searchEntries.length === 0) return null;
      const entry = result.searchEntries[0];
      return {
        uid: String(entry.uid || ''),
        cn: String(entry.cn || ''),
        sn: String(entry.sn || ''),
        givenName: String(entry.givenName || ''),
        displayName: String(entry.displayName || ''),
        mail: String(entry.mail || ''),
        dn: entry.dn || '',
        uidNumber: String(entry.uidNumber || ''),
        gidNumber: String(entry.gidNumber || ''),
        homeDirectory: String(entry.homeDirectory || ''),
        objectClass: Array.isArray(entry.objectClass)
          ? entry.objectClass.map(String)
          : entry.objectClass ? [String(entry.objectClass)] : [],
        shadowExpire: String(entry.shadowExpire || '')
      };
    }
  });
}

/** Get account status for a specific user */
export async function getAccountStatus(serverId: string, uid: string): Promise<AccountStatus | null> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const filter = server.directoryType === 'ad'
      ? `(sAMAccountName=${uid})`
      : `(uid=${uid})`;

    const attrs = server.directoryType === 'ad'
      ? ['userAccountControl', 'lockoutTime', 'accountExpires', 'badPwdCount', 'lastLogon', 'pwdLastSet']
      : ['shadowExpire'];

    const result = await client.search(server.baseDn, { scope: 'sub', filter, attributes: attrs });
    if (result.searchEntries.length === 0) return null;

    const entry = result.searchEntries[0];
    return server.directoryType === 'ad'
      ? parseAdAccountStatus(entry)
      : parseOpenLdapAccountStatus(entry);
  });
}

/** Enable, disable, or unlock a user account */
export async function updateAccountStatus(
  serverId: string,
  uid: string,
  action: 'enable' | 'disable' | 'unlock'
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const filter = server.directoryType === 'ad'
      ? `(sAMAccountName=${uid})`
      : `(uid=${uid})`;

    const attrs = server.directoryType === 'ad'
      ? ['dn', 'userAccountControl', 'lockoutTime', 'badPwdCount', 'lastLogon', 'pwdLastSet', 'accountExpires']
      : ['dn', 'shadowExpire', 'objectClass'];

    const result = await client.search(server.baseDn, { scope: 'sub', filter, attributes: attrs });
    if (result.searchEntries.length === 0) throw new Error(`ไม่พบผู้ใช้: ${uid}`);

    const entry = result.searchEntries[0];
    const userDn = entry.dn;

    if (server.directoryType === 'ad') {
      const DISABLE_BIT = 2;
      const uac = parseInt(String(entry.userAccountControl || '512'));
      const modifications: Change[] = [];

      if (action === 'enable') {
        modifications.push(mkChange('replace', 'userAccountControl', String(uac & ~DISABLE_BIT)));
      } else if (action === 'disable') {
        modifications.push(mkChange('replace', 'userAccountControl', String(uac | DISABLE_BIT)));
      } else if (action === 'unlock') {
        modifications.push(mkChange('replace', 'lockoutTime', '0'));
      }

      await client.modify(userDn, modifications);
    } else {
      // OpenLDAP: shadowExpire requires shadowAccount objectClass — add it if missing
      const objectClasses = [entry.objectClass].flat().map(String);
      if (!objectClasses.map(c => c.toLowerCase()).includes('shadowaccount')) {
        await client.modify(userDn, [mkChange('add', 'objectClass', 'shadowAccount')]);
      }

      if (action === 'disable') {
        await client.modify(userDn, [mkChange('replace', 'shadowExpire', '-1')]);
      } else if (action === 'enable') {
        const farFuture = Math.floor(new Date('2099-12-31').getTime() / (1000 * 60 * 60 * 24));
        await client.modify(userDn, [mkChange('replace', 'shadowExpire', String(farFuture))]);
      } else if (action === 'unlock') {
        const farFuture = Math.floor(new Date('2099-12-31').getTime() / (1000 * 60 * 60 * 24));
        await client.modify(userDn, [mkChange('replace', 'shadowExpire', String(farFuture))]);
      }
    }

    const actionMessages: Record<string, string> = {
      enable: 'เปิดใช้งาน',
      disable: 'ปิดใช้งาน',
      unlock: 'ปลดล็อค'
    };
    return { success: true, message: `${actionMessages[action]}บัญชี ${uid} สำเร็จ` };
  });
}

/** List direct child OUs of a given parent DN */
export async function listOuChildren(
  serverId: string,
  parentDn: string
): Promise<LdapOuNode[]> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const result = await client.search(parentDn, {
      scope: 'one',
      filter: '(objectClass=organizationalUnit)',
      attributes: ['ou', 'distinguishedName']
    });

    const nodes: LdapOuNode[] = [];
    for (const entry of result.searchEntries) {
      const childDn = entry.dn;
      const ouAttr = entry['ou'] ?? entry['distinguishedName'] ?? '';
      const name = Array.isArray(ouAttr) ? ouAttr[0] : String(ouAttr);

      // Check if this OU has child OUs
      let hasChildren = false;
      try {
        const childCheck = await client.search(childDn, {
          scope: 'one',
          filter: '(objectClass=organizationalUnit)',
          attributes: ['ou'],
          sizeLimit: 1
        });
        hasChildren = childCheck.searchEntries.length > 0;
      } catch { /* treat as no children */ }

      nodes.push({ dn: childDn, name, hasChildren });
    }
    return nodes;
  });
}

/** Create an OU under a given parent DN */
export async function createOu(
  serverId: string,
  parentDn: string,
  ouName: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  const ouDn = `OU=${ouName},${parentDn}`;
  return withLdapClient(server, async (client) => {
    await client.add(ouDn, {
      objectClass: ['top', 'organizationalUnit'],
      ou: ouName
    });
    return { success: true, message: `สร้าง OU "${ouName}" สำเร็จ` };
  });
}

/** Create a single LDAP user (OpenLDAP only) */
export async function createSingleUser(
  serverId: string,
  data: CreateLdapUserRequest
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  if (server.directoryType === 'ad') {
    if (!data.targetOuDn) throw new Error('ต้องระบุ targetOuDn สำหรับ Active Directory');

    // Derive domain from baseDn: DC=it,DC=kmitl,DC=ac,DC=th → it.kmitl.ac.th
    const domain = server.baseDn
      .split(',')
      .filter(p => p.toLowerCase().startsWith('dc='))
      .map(p => p.slice(3))
      .join('.');

    const samAccountName = data.uid;
    const upn = `${samAccountName}@${domain}`;
    const userDn = `CN=${data.cn},${data.targetOuDn}`;
    const encodedPassword = Buffer.from(`"${data.password}"`, 'utf16le');

    return withLdapsClient(server, async (client) => {
      // Step 1: create user account (disabled) — AD requires account disabled before password set
      const adAttrs: Record<string, any> = {
        objectClass: ['top', 'person', 'organizationalPerson', 'user'],
        cn: data.cn,
        sAMAccountName: samAccountName,
        userPrincipalName: upn,
        givenName: data.givenName || data.cn.split(' ')[0] || data.cn,
        sn: data.sn || data.cn.split(' ').pop() || data.cn,
        displayName: data.displayName || data.cn,
        mail: data.mail,
        userAccountControl: '514'  // NORMAL_ACCOUNT (512) | ACCOUNTDISABLE (2)
      };
      if (data.initials) adAttrs.initials = data.initials;
      if (data.title)    adAttrs.personalTitle = data.title;
      await client.add(userDn, adAttrs);

      // Step 2: set password (requires LDAPS)
      await client.modify(userDn, [
        new Change({ operation: 'replace', modification: new Attribute({ type: 'unicodePwd', values: [encodedPassword] }) })
      ]);

      // Step 3: enable account
      await client.modify(userDn, [
        new Change({ operation: 'replace', modification: new Attribute({ type: 'userAccountControl', values: ['512'] }) })
      ]);

      return {
        success: true,
        message: `สร้างบัญชี AD ${samAccountName} สำเร็จ`,
        createdCount: 1,
        createdUsers: [{
          uid: samAccountName,
          cn: data.cn,
          mail: data.mail,
          password: data.password,
          activity: data.targetOuDn
        }]
      };
    });
  }

  const activityLabel = data.activityName + (data.activityYearInstance ? data.activityYearInstance : '');
  const displayName = data.displayName || `${data.cn} [${data.activityName}${data.activityYearInstance ? ' - ' + data.activityYearInstance : ''}]`;
  const snValue = data.sn || `[${activityLabel}] | ${data.cn}`;

  // Calculate shadowExpire (days since epoch)
  const expireDate = new Date(data.expireDate);
  const shadowExpire = Math.floor(expireDate.getTime() / (1000 * 60 * 60 * 24));

  return withLdapClient(server, async (client) => {
    const ouPath = server.type === 'external'
      ? `ou=${data.activityYearInstance || 'default'},ou=${data.activityName},${server.usersOuBase},${server.baseDn}`
      : `ou=Users,${server.baseDn}`;

    if (server.type === 'external') {
      await ensureOUExists(client, data.activityName, server);
      if (data.activityYearInstance) {
        await ensureSubOUExists(client, data.activityName, data.activityYearInstance, server);
      }
    }

    const userDn = `uid=${data.uid},${ouPath}`;

    const attributes: Record<string, any> = {
      objectClass: ['inetOrgPerson', 'posixAccount', 'shadowAccount'],
      uid: data.uid,
      cn: data.cn,
      sn: snValue,
      givenName: data.givenName || data.cn.split(' ')[0] || data.cn,
      displayName,
      mail: data.mail,
      userPassword: data.password,
      uidNumber: String(Date.now() % 100000 + 10000),
      gidNumber: '10000',
      homeDirectory: `/home/${data.uid}`,
      loginShell: '/bin/bash',
      shadowExpire: String(shadowExpire)
    };
    if (data.initials) attributes.initials = data.initials;
    if (data.title)    attributes.title     = data.title;

    await client.add(userDn, attributes);

    // Auto-add user to corresponding group in ou=Groups
    if (data.activityName) {
      const groupCn = `${data.activityName}${data.activityYearInstance || ''}`;
      const groupDn = `cn=${groupCn},ou=Groups,${server.baseDn}`;
      const placeholderMember = server.bindDn || `cn=admin,${server.baseDn}`;
      if (data.activityYearInstance) {
        await createGroupForEvent(client, server, data.activityName, data.activityYearInstance);
      } else {
        await ensureGroupsOU(client, server);
        try {
          await client.add(groupDn, { objectClass: ['groupOfNames'], cn: groupCn, member: placeholderMember });
        } catch { /* already exists */ }
      }
      try {
        await client.modify(groupDn, [mkChange('add', 'member', userDn)]);
      } catch (e: any) {
        // code 20 = attributeOrValueExists (OpenLDAP), code 68 = entryAlreadyExists (AD) — both mean member already present
        if (e.code !== 20 && e.code !== 68) throw e;
      }
    }

    return {
      success: true,
      message: `สร้างบัญชี ${data.uid} (${activityLabel}) สำเร็จ`,
      createdCount: 1,
      createdUsers: [{
        uid: data.uid,
        cn: data.cn,
        mail: data.mail,
        password: data.password,
        activity: activityLabel
      }]
    };
  });
}

/** Create multiple LDAP users */
export async function createMultipleUsers(
  serverId: string,
  users: CreateLdapUserRequest[],
  activityName: string,
  activityYearInstance: string,
  defaultExpireDate: string,
  generateMissingPasswords: boolean
): Promise<LdapOperationResult> {
  let createdCount = 0;
  const errors: string[] = [];
  const createdUsers: LdapOperationResult['createdUsers'] = [];

  for (let i = 0; i < users.length; i++) {
    const user = users[i];

    if (!user.password && generateMissingPasswords) {
      user.password = generateRandomPassword();
    }

    if (!user.password) {
      errors.push(`ผู้ใช้ #${i + 1} (UID: ${user.uid || 'ไม่ระบุ'}): รหัสผ่านเป็นค่าที่จำเป็น`);
      continue;
    }

    try {
      const result = await createSingleUser(serverId, {
        ...user,
        activityName: activityName || user.activityName,
        activityYearInstance: activityYearInstance || user.activityYearInstance,
        expireDate: user.expireDate || defaultExpireDate
      });

      if (result.success && result.createdUsers) {
        createdUsers.push(...result.createdUsers);
        createdCount++;
      }
    } catch (err: any) {
      errors.push(`ผู้ใช้ #${i + 1} (UID: ${user.uid || 'ไม่ระบุ'}): ${err.message}`);
    }
  }

  return {
    success: errors.length === 0,
    message: errors.length === 0
      ? `สร้างบัญชีสำเร็จ ${createdCount} บัญชี`
      : `สร้างบัญชี ${createdCount} จาก ${users.length} บัญชี (มีข้อผิดพลาด ${errors.length} รายการ)`,
    createdCount,
    errors,
    createdUsers
  };
}

/** Update an existing LDAP user */
export async function updateUser(
  serverId: string,
  data: UpdateLdapUserRequest
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    if (server.directoryType === 'ad') {
      // ── Active Directory ──
      // Find user by sAMAccountName to get their current DN and cn
      const searchResult = await client.search(server.baseDn, {
        scope: 'sub',
        filter: `(sAMAccountName=${data.uid})`,
        attributes: ['dn', 'cn']
      });
      if (searchResult.searchEntries.length === 0)
        throw new Error(`ไม่พบผู้ใช้: ${data.uid}`);

      const entry = searchResult.searchEntries[0];
      let userDn = entry.dn;
      const currentCn = String(entry.cn || '');

      // cn is the RDN in AD — changing it requires modifyDN, not modify
      if (data.cn !== undefined && data.cn !== currentCn) {
        const parentDn = userDn.substring(userDn.indexOf(',') + 1);
        if (/[,+="\\<>;]/.test(data.cn)) {
          throw new Error(`CN มีอักขระที่ไม่อนุญาตใน DN: ${data.cn}`);
        }
        const newDn = `CN=${data.cn},${parentDn}`;
        await client.modifyDN(userDn, newDn);
        userDn = newDn;
      }

      if (data.expireDate || data.passwordResetType) {
        throw new Error('expireDate และ passwordResetType ไม่รองรับสำหรับ Active Directory ในเวอร์ชันนี้');
      }

      // All other editable attributes via regular modify
      const modifications: Change[] = [];
      if (data.sn          !== undefined) modifications.push(mkChange('replace', 'sn',          data.sn));
      if (data.givenName   !== undefined) modifications.push(mkChange('replace', 'givenName',   data.givenName));
      if (data.displayName !== undefined) modifications.push(mkChange('replace', 'displayName', data.displayName));
      if (data.mail        !== undefined) modifications.push(mkChange('replace', 'mail',        data.mail));

      if (modifications.length > 0) {
        await client.modify(userDn, modifications);
      }

      return { success: true, message: `อัปเดตข้อมูลผู้ใช้ ${data.uid} สำเร็จ` };

    } else {
      // ── OpenLDAP ──
      const searchResult = await client.search(server.baseDn, {
        scope: 'sub',
        filter: `(uid=${data.uid})`,
        attributes: ['dn']
      });
      if (searchResult.searchEntries.length === 0)
        throw new Error(`ไม่พบผู้ใช้: ${data.uid}`);

      const userDn = searchResult.searchEntries[0].dn;
      const modifications: Change[] = [];

      if (data.cn          !== undefined) modifications.push(mkChange('replace', 'cn',          data.cn));
      if (data.sn          !== undefined) modifications.push(mkChange('replace', 'sn',          data.sn));
      if (data.givenName   !== undefined) modifications.push(mkChange('replace', 'givenName',   data.givenName));
      if (data.displayName !== undefined) modifications.push(mkChange('replace', 'displayName', data.displayName));
      if (data.mail        !== undefined) modifications.push(mkChange('replace', 'mail',        data.mail));

      if (data.expireDate) {
        const expDate = new Date(data.expireDate);
        const shadowExpire = Math.floor(expDate.getTime() / (1000 * 60 * 60 * 24));
        modifications.push(mkChange('replace', 'shadowExpire', String(shadowExpire)));
      }

      let generatedPassword: string | undefined;
      if (data.passwordResetType === 'manual' && data.newPassword) {
        modifications.push(mkChange('replace', 'userPassword', data.newPassword));
      } else if (data.passwordResetType === 'random') {
        generatedPassword = generateRandomPassword();
        modifications.push(mkChange('replace', 'userPassword', generatedPassword));
      }

      if (modifications.length > 0) {
        try {
          await client.modify(userDn, modifications);
        } catch (err: any) {
          if (err.message?.includes('shadowExpire') || err.message?.includes('objectClass')) {
            const retryMods = modifications.filter(m => m.modification.type !== 'shadowExpire');
            if (retryMods.length > 0) await client.modify(userDn, retryMods);
          } else {
            throw err;
          }
        }
      }

      return {
        success: true,
        message: `อัปเดตข้อมูลผู้ใช้ ${data.uid} สำเร็จ`,
        generatedPassword
      };
    }
  });
}

/**
 * Change password for an Active Directory user via unicodePwd.
 * Requires the LDAP connection to be over LDAPS (ldaps://) for AD to accept the operation.
 */
export async function changeAdPassword(
  serverId: string,
  uid: string,
  newPassword: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType !== 'ad') throw new Error('การเปลี่ยนรหัสผ่านผ่าน API นี้รองรับเฉพาะ Active Directory');

  return withLdapsClient(server, async (client) => {
    const result = await client.search(server.baseDn, {
      scope: 'sub',
      filter: `(sAMAccountName=${uid})`,
      attributes: ['dn']
    });
    if (result.searchEntries.length === 0) throw new Error(`ไม่พบผู้ใช้: ${uid}`);
    const userDn = result.searchEntries[0].dn;

    // AD requires password encoded as UTF-16LE wrapped in double quotes
    const encodedPassword = Buffer.from(`"${newPassword}"`, 'utf16le');
    await client.modify(userDn, [
      new Change({ operation: 'replace', modification: new Attribute({ type: 'unicodePwd', values: [encodedPassword] }) })
    ]);

    return { success: true, message: `เปลี่ยนรหัสผ่านของ ${uid} สำเร็จ` };
  });
}

/** Delete an LDAP user */
export async function deleteUser(serverId: string, uid: string): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const filter = server.directoryType === 'ad'
      ? `(sAMAccountName=${uid})`
      : `(uid=${uid})`;

    const searchResult = await client.search(server.baseDn, {
      scope: 'sub',
      filter,
      attributes: ['dn']
    });

    if (searchResult.searchEntries.length === 0) {
      throw new Error(`ไม่พบผู้ใช้: ${uid}`);
    }

    const userDn = searchResult.searchEntries[0].dn;
    await client.del(userDn);

    return {
      success: true,
      message: `ลบผู้ใช้ ${uid} สำเร็จ`
    };
  });
}

// ── OU Helpers ──

async function ensureOUExists(client: Client, ouName: string, server: LdapServerConfig) {
  const ouDn = `ou=${ouName},${server.usersOuBase},${server.baseDn}`;
  try {
    await client.search(ouDn, { scope: 'base', filter: '(objectClass=organizationalUnit)' });
  } catch {
    try {
      await client.add(ouDn, { objectClass: ['organizationalUnit'], ou: ouName });
    } catch { /* OU might already exist */ }
  }
}

async function ensureSubOUExists(client: Client, parentOu: string, subOu: string, server: LdapServerConfig) {
  const subOuDn = `ou=${subOu},ou=${parentOu},${server.usersOuBase},${server.baseDn}`;
  try {
    await client.search(subOuDn, { scope: 'base', filter: '(objectClass=organizationalUnit)' });
  } catch {
    try {
      await client.add(subOuDn, { objectClass: ['organizationalUnit'], ou: subOu });
    } catch { /* OU might already exist */ }
  }
}

async function ensureBaseEventsOU(client: Client, server: LdapServerConfig) {
  const eventsDn = `ou=Events,${server.baseDn}`;
  try {
    await client.search(eventsDn, { scope: 'base', filter: '(objectClass=organizationalUnit)' });
  } catch {
    try {
      await client.add(eventsDn, { objectClass: ['organizationalUnit'], ou: 'Events' });
    } catch { /* already exists */ }
  }
}

async function ensureGroupsOU(client: Client, server: LdapServerConfig) {
  const groupsDn = `ou=Groups,${server.baseDn}`;
  try {
    await client.search(groupsDn, { scope: 'base', filter: '(objectClass=organizationalUnit)' });
  } catch {
    try {
      await client.add(groupsDn, { objectClass: ['organizationalUnit'], ou: 'Groups' });
    } catch { /* already exists */ }
  }
}

async function createGroupForEvent(client: Client, server: LdapServerConfig, eventName: string, eventNumber: string) {
  await ensureGroupsOU(client, server);
  const groupCn = `${eventName}${eventNumber}`;
  const groupDn = `cn=${groupCn},ou=Groups,${server.baseDn}`;
  // groupOfNames requires at least one member — use bindDn only if non-empty
  const placeholderMember = server.bindDn || `cn=admin,${server.baseDn}`;
  try {
    await client.add(groupDn, {
      objectClass: ['groupOfNames'],
      cn: groupCn,
      member: placeholderMember
    });
  } catch (e: any) {
    const msg: string = e.message ?? '';
    const isAlreadyExists =
      msg.toLowerCase().includes('already exists') ||
      msg.includes('68') ||
      msg.includes('0x44');
    if (!isAlreadyExists) throw e;
  }
}

// ── Recursive OU Delete Helper ──

/** Delete all direct children (users/entries) of an OU, then delete the OU itself */
async function deleteOUContentsAndSelf(client: Client, ouDn: string) {
  // Search all direct children
  let children: any[] = [];
  try {
    const res = await client.search(ouDn, { scope: 'one', filter: '(objectClass=*)', attributes: ['dn'] });
    children = res.searchEntries;
  } catch { return; }

  for (const child of children) {
    // Recurse if child is an OU, otherwise delete directly
    const childDn = child.dn;
    const isOU = childDn.toLowerCase().startsWith('ou=');
    if (isOU) {
      await deleteOUContentsAndSelf(client, childDn);
    } else {
      try { await client.del(childDn); } catch { /* ignore */ }
    }
  }

  // Delete the OU itself
  try { await client.del(ouDn); } catch { /* ignore */ }
}

// ── Events Public API ──

/** Get all events and their event numbers from ou=Events */
export async function getEvents(serverId: string): Promise<{ name: string; eventNumbers: string[] }[]> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType !== 'openldap') throw new Error('Events are only supported on OpenLDAP servers');

  return withLdapClient(server, async (client) => {
    const eventsDn = `ou=Events,${server.baseDn}`;

    let eventsResult;
    try {
      eventsResult = await client.search(eventsDn, {
        scope: 'one',
        filter: '(objectClass=organizationalUnit)',
        attributes: ['ou']
      });
    } catch {
      return [];
    }

    const events: { name: string; eventNumbers: string[] }[] = [];
    for (const entry of eventsResult.searchEntries) {
      const eventName = String(entry.ou || '');
      if (!eventName) continue;
      const eventDn = `ou=${eventName},${eventsDn}`;
      try {
        const numbersResult = await client.search(eventDn, {
          scope: 'one',
          filter: '(objectClass=organizationalUnit)',
          attributes: ['ou']
        });
        const eventNumbers = numbersResult.searchEntries.map(e => String(e.ou || '')).filter(Boolean);
        events.push({ name: eventName, eventNumbers });
      } catch {
        events.push({ name: eventName, eventNumbers: [] });
      }
    }
    return events;
  });
}

/** Create a new event OU (and optionally event number + group) */
export async function createEvent(
  serverId: string,
  eventName: string,
  eventNumber?: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType !== 'openldap') throw new Error('Events are only supported on OpenLDAP servers');

  return withLdapClient(server, async (client) => {
    await ensureBaseEventsOU(client, server);

    const eventOuDn = `ou=${validateDnComponent(eventName, 'eventName')},ou=Events,${server.baseDn}`;
    try {
      await client.add(eventOuDn, { objectClass: ['organizationalUnit'], ou: eventName });
    } catch (e: any) {
      if (!e.message?.includes('68') && !e.message?.includes('0x44') && !e.message?.toLowerCase().includes('already exists')) throw e;
    }

    if (eventNumber) {
      const numberOuDn = `ou=${eventNumber},ou=${eventName},ou=Events,${server.baseDn}`;
      try {
        await client.add(numberOuDn, { objectClass: ['organizationalUnit'], ou: eventNumber });
      } catch (e: any) {
        if (!e.message?.includes('68') && !e.message?.includes('0x44') && !e.message?.toLowerCase().includes('already exists')) throw e;
      }
      await createGroupForEvent(client, server, eventName, eventNumber);
    }

    return {
      success: true,
      message: eventNumber
        ? `สร้าง Event "${eventName}" ครั้งที่ "${eventNumber}" สำเร็จ`
        : `สร้าง Event "${eventName}" สำเร็จ`
    };
  });
}

/** Add a new event number under an existing event */
export async function createEventNumber(
  serverId: string,
  eventName: string,
  eventNumber: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType !== 'openldap') throw new Error('Events are only supported on OpenLDAP servers');

  return withLdapClient(server, async (client) => {
    const safeEventName = validateDnComponent(eventName, 'eventName');
    const safeEventNumber = validateDnComponent(eventNumber, 'eventNumber');
    const numberOuDn = `ou=${safeEventNumber},ou=${safeEventName},ou=Events,${server.baseDn}`;
    try {
      await client.add(numberOuDn, { objectClass: ['organizationalUnit'], ou: safeEventNumber });
    } catch (e: any) {
      if (!e.message?.includes('68') && !e.message?.includes('0x44') && !e.message?.toLowerCase().includes('already exists')) throw e;
    }
    await createGroupForEvent(client, server, safeEventName, safeEventNumber);
    return { success: true, message: `สร้าง Event Number "${safeEventNumber}" ใน "${safeEventName}" สำเร็จ` };
  });
}

/** Rename an event OU and all its associated groups */
export async function renameEvent(
  serverId: string,
  oldName: string,
  newName: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType !== 'openldap') throw new Error('Events are only supported on OpenLDAP servers');

  return withLdapClient(server, async (client) => {
    const eventsDn = `ou=Events,${server.baseDn}`;
    const oldOuDn = `ou=${validateDnComponent(oldName, 'oldName')},${eventsDn}`;
    const newOuDn = `ou=${validateDnComponent(newName, 'newName')},${eventsDn}`;

    // Rename the OU (modifyDN handles all children automatically)
    await client.modifyDN(oldOuDn, newOuDn);

    // Rename all associated groups in ou=Groups
    const groupsDn = `ou=Groups,${server.baseDn}`;
    try {
      const groupsResult = await client.search(groupsDn, {
        scope: 'one',
        filter: `(cn=${oldName.replace(/[*\(\)\\]/g, '')}*)`,
        attributes: ['cn']
      });
      for (const entry of groupsResult.searchEntries) {
        const oldCn = String(entry.cn || '');
        if (!oldCn.startsWith(oldName)) continue;
        const suffix = oldCn.slice(oldName.length);
        const newCn = `${newName}${suffix}`;
        try {
          await client.modifyDN(`cn=${oldCn},${groupsDn}`, `cn=${newCn},${groupsDn}`);
        } catch { /* ignore group rename errors */ }
      }
    } catch { /* ignore if no groups */ }

    return { success: true, message: `เปลี่ยนชื่อ Event "${oldName}" เป็น "${newName}" สำเร็จ` };
  });
}

/** Rename an event number sub-OU and its associated group */
export async function renameEventNumber(
  serverId: string,
  eventName: string,
  oldNumber: string,
  newNumber: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType !== 'openldap') throw new Error('Events are only supported on OpenLDAP servers');

  return withLdapClient(server, async (client) => {
    const eventsDn = `ou=Events,${server.baseDn}`;
    const safeEvent = validateDnComponent(eventName, 'eventName');
    const oldOuDn = `ou=${validateDnComponent(oldNumber, 'oldNumber')},ou=${safeEvent},${eventsDn}`;
    const newOuDn = `ou=${validateDnComponent(newNumber, 'newNumber')},ou=${safeEvent},${eventsDn}`;

    await client.modifyDN(oldOuDn, newOuDn);

    // Rename the associated group
    const groupsDn = `ou=Groups,${server.baseDn}`;
    const oldGroupCn = `${eventName}${oldNumber}`;
    const newGroupCn = `${eventName}${newNumber}`;
    try {
      await client.modifyDN(`cn=${oldGroupCn},${groupsDn}`, `cn=${newGroupCn},${groupsDn}`);
    } catch { /* group may not exist */ }

    return { success: true, message: `เปลี่ยนครั้งที่ "${oldNumber}" เป็น "${newNumber}" สำเร็จ` };
  });
}

/** Delete an entire event OU (all sub-OUs, all users) and associated groups */
export async function deleteEvent(
  serverId: string,
  eventName: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType !== 'openldap') throw new Error('Events are only supported on OpenLDAP servers');

  return withLdapClient(server, async (client) => {
    const eventOuDn = `ou=${validateDnComponent(eventName, 'eventName')},ou=Events,${server.baseDn}`;

    // Recursively delete all contents and the OU itself
    await deleteOUContentsAndSelf(client, eventOuDn);

    // Delete all associated groups (cn starts with eventName)
    const groupsDn = `ou=Groups,${server.baseDn}`;
    try {
      const groupsResult = await client.search(groupsDn, {
        scope: 'one',
        filter: `(cn=${eventName.replace(/[*\(\)\\]/g, '')}*)`,
        attributes: ['cn']
      });
      for (const entry of groupsResult.searchEntries) {
        const cn = String(entry.cn || '');
        if (!cn.startsWith(eventName)) continue;
        try { await client.del(`cn=${cn},${groupsDn}`); } catch { /* ignore */ }
      }
    } catch { /* ignore if groups OU missing */ }

    return { success: true, message: `ลบ Event "${eventName}" และข้อมูลที่เกี่ยวข้องทั้งหมดสำเร็จ` };
  });
}

/** Delete an event number sub-OU (all users inside) and its associated group */
export async function deleteEventNumber(
  serverId: string,
  eventName: string,
  eventNumber: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType !== 'openldap') throw new Error('Events are only supported on OpenLDAP servers');

  return withLdapClient(server, async (client) => {
    const safeEventName = validateDnComponent(eventName, 'eventName');
    const safeEventNumber = validateDnComponent(eventNumber, 'eventNumber');
    const numberOuDn = `ou=${safeEventNumber},ou=${safeEventName},ou=Events,${server.baseDn}`;

    // Delete all users in this OU, then the OU itself
    await deleteOUContentsAndSelf(client, numberOuDn);

    // Delete the associated group
    const groupCn = `${safeEventName}${safeEventNumber}`;
    const groupDn = `cn=${groupCn},ou=Groups,${server.baseDn}`;
    try { await client.del(groupDn); } catch { /* group may not exist */ }

    return { success: true, message: `ลบ Event Number "${eventNumber}" ใน "${eventName}" และข้อมูลที่เกี่ยวข้องสำเร็จ` };
  });
}

// ── Groups Public API ──

/** Get all groups — supports both OpenLDAP (ou=Groups, groupOfNames) and AD (objectClass=group) */
export async function getGroups(serverId: string): Promise<{ cn: string; dn: string; memberCount: number; members: string[] }[]> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    if (server.directoryType === 'openldap') {
      await ensureGroupsOU(client, server);
      const groupsDn = `ou=Groups,${server.baseDn}`;
      let result;
      try {
        result = await client.search(groupsDn, {
          scope: 'one',
          filter: '(objectClass=groupOfNames)',
          attributes: ['cn', 'member']
        });
      } catch {
        return [];
      }
      return result.searchEntries.map(entry => {
        const raw = Array.isArray(entry.member)
          ? entry.member.map(String)
          : entry.member ? [String(entry.member)] : [];
        const members = raw.filter(m => m.toLowerCase().startsWith('uid='));
        return { cn: String(entry.cn || ''), dn: entry.dn, memberCount: members.length, members };
      });
    } else {
      // AD: search entire directory for group objects
      let result;
      try {
        result = await client.search(server.baseDn, {
          scope: 'sub',
          filter: '(objectClass=group)',
          attributes: ['cn', 'member']
        });
      } catch {
        return [];
      }
      return result.searchEntries.map(entry => {
        const raw = Array.isArray(entry.member)
          ? entry.member.map(String)
          : entry.member ? [String(entry.member)] : [];
        return { cn: String(entry.cn || ''), dn: entry.dn, memberCount: raw.length, members: raw };
      });
    }
  });
}

/** Lightweight group list — cn + dn only, no member loading. Use for dropdowns/selectors. */
export async function getGroupNames(serverId: string): Promise<{ cn: string; dn: string }[]> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    if (server.directoryType === 'openldap') {
      await ensureGroupsOU(client, server);
      const groupsDn = `ou=Groups,${server.baseDn}`;
      let result;
      try {
        result = await client.search(groupsDn, {
          scope: 'one',
          filter: '(objectClass=groupOfNames)',
          attributes: ['cn']
        });
      } catch {
        return [];
      }
      return result.searchEntries.map(entry => ({ cn: String(entry.cn || ''), dn: entry.dn }));
    } else {
      let result;
      try {
        result = await client.search(server.baseDn, {
          scope: 'sub',
          filter: '(objectClass=group)',
          attributes: ['cn']
        });
      } catch {
        return [];
      }
      return result.searchEntries.map(entry => ({ cn: String(entry.cn || ''), dn: entry.dn }));
    }
  });
}

/** Get groups a specific user belongs to */
export async function getUserGroups(
  serverId: string,
  uid: string
): Promise<{ cn: string; dn: string; memberCount: number }[]> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  const groups = await getGroups(serverId);

  if (server.directoryType === 'openldap') {
    const prefix = `uid=${uid},`.toLowerCase();
    return groups
      .filter(g => g.members.some(m => m.toLowerCase().startsWith(prefix)))
      .map(({ cn, dn, memberCount }) => ({ cn, dn, memberCount }));
  } else {
    // AD: find user DN first, then match groups
    return withLdapClient(server, async (client) => {
      const result = await client.search(server.baseDn, {
        scope: 'sub',
        filter: `(sAMAccountName=${uid})`,
        attributes: ['distinguishedName']
      });
      if (result.searchEntries.length === 0) return [];
      const userDn = result.searchEntries[0].dn.toLowerCase();
      return groups
        .filter(g => g.members.some(m => m.toLowerCase() === userDn))
        .map(({ cn, dn, memberCount }) => ({ cn, dn, memberCount }));
    });
  }
}

/** Lock an account for N minutes (OpenLDAP only — disables via shadowExpire) */
export async function lockAccountTimed(
  serverId: string,
  uid: string,
  durationMinutes: number
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType === 'ad') {
    return { success: false, message: 'ไม่รองรับการล็อคชั่วคราวบน Active Directory' };
  }

  return withLdapClient(server, async (client) => {
    const result = await client.search(server.baseDn, {
      scope: 'sub',
      filter: `(uid=${uid})`,
      attributes: ['dn']
    });
    if (result.searchEntries.length === 0) throw new Error(`ไม่พบผู้ใช้: ${uid}`);
    const userDn = result.searchEntries[0].dn;
    // Disable via shadowExpire = -1; admin unlocks manually after duration
    await client.modify(userDn, [mkChange('replace', 'shadowExpire', '-1')]);
    return { success: true, message: `ล็อคบัญชี ${uid} เป็นเวลา ${durationMinutes} นาที (ปิดใช้งาน — กรุณาปลดล็อคด้วยตนเองหลัง ${durationMinutes} นาที)` };
  });
}

/** Resolve group DN from CN — for OpenLDAP constructs path, for AD searches directory */
async function resolveGroupDn(client: Client, server: LdapServerConfig, groupCn: string, groupDn?: string): Promise<string> {
  if (groupDn) return groupDn;
  if (server.directoryType === 'openldap') return `cn=${groupCn},ou=Groups,${server.baseDn}`;
  const result = await client.search(server.baseDn, {
    scope: 'sub',
    filter: `(&(objectClass=group)(cn=${groupCn}))`,
    attributes: ['distinguishedName']
  });
  if (result.searchEntries.length === 0) throw new Error(`ไม่พบกลุ่ม: ${groupCn}`);
  return result.searchEntries[0].dn;
}

/** Add members (by DN) to a group */
export async function addMembersToGroup(
  serverId: string,
  groupCn: string,
  memberDns: string[],
  groupDn?: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const resolvedDn = await resolveGroupDn(client, server, groupCn, groupDn);
    for (const memberDn of memberDns) {
      try {
        await client.modify(resolvedDn, [mkChange('add', 'member', memberDn)]);
      } catch (e: any) {
        // code 20 = attributeOrValueExists (OpenLDAP), code 68 = entryAlreadyExists (AD) — both mean member already present
        if (e.code !== 20 && e.code !== 68) throw e;
      }
    }
    return { success: true, message: `เพิ่มสมาชิก ${memberDns.length} คน สำเร็จ` };
  });
}

/** Remove members (by DN) from a group */
export async function removeMembersFromGroup(
  serverId: string,
  groupCn: string,
  memberDns: string[],
  groupDn?: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const resolvedDn = await resolveGroupDn(client, server, groupCn, groupDn);
    for (const memberDn of memberDns) {
      try {
        await client.modify(resolvedDn, [mkChange('delete', 'member', memberDn)]);
      } catch (e: any) {
        // Ignore "no such attribute" / type 16 errors
        if (e.code !== 16) throw e;
      }
    }
    return { success: true, message: `ลบสมาชิก ${memberDns.length} คน สำเร็จ` };
  });
}

// ── Test Login ──

export interface TestLoginResult {
  success: boolean;
  message: string;
  user?: Record<string, string | string[]>;
  groups?: string[];
  tree?: TreeNode[];
}

export interface TreeNode {
  dn: string;
  name: string;
  type: 'ou' | 'group' | 'other';
  children: TreeNode[];
}

async function buildLdapTree(client: Client, baseDn: string, depth: number, maxDepth: number): Promise<TreeNode[]> {
  if (depth >= maxDepth) return [];
  try {
    const result = await client.search(baseDn, {
      scope: 'one',
      filter: '(|(objectClass=organizationalUnit)(objectClass=groupOfNames))',
      attributes: ['ou', 'cn', 'objectClass']
    });
    const nodes: TreeNode[] = [];
    for (const entry of result.searchEntries) {
      const classes = (Array.isArray(entry.objectClass) ? entry.objectClass : [entry.objectClass]).map(String);
      const isGroup = classes.includes('groupOfNames');
      const node: TreeNode = {
        dn: entry.dn,
        name: String(isGroup ? entry.cn : entry.ou) || entry.dn.split(',')[0],
        type: isGroup ? 'group' : 'ou',
        children: isGroup ? [] : await buildLdapTree(client, entry.dn, depth + 1, maxDepth)
      };
      nodes.push(node);
    }
    return nodes;
  } catch {
    return [];
  }
}

export async function testLogin(serverId: string, username: string, password: string): Promise<TestLoginResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  const adminClient = new Client({ url: server.url, connectTimeout: 10000 });
  try {
    await adminClient.bind(server.bindDn, server.bindPassword);

    // Find user DN
    const safeUsername = username.replace(/[*\(\)\\]/g, '');
    const filter = server.directoryType === 'ad' ? `(sAMAccountName=${safeUsername})` : `(uid=${safeUsername})`;
    const searchResult = await adminClient.search(server.baseDn, {
      scope: 'sub',
      filter,
      attributes: ['*']
    });

    if (searchResult.searchEntries.length === 0) {
      return { success: false, message: `ไม่พบผู้ใช้: ${username}` };
    }

    const entry = searchResult.searchEntries[0];
    const userDn = entry.dn;

    // Fetch groups
    let groups: string[] = [];
    if (server.directoryType === 'openldap') {
      try {
        const gr = await adminClient.search(`ou=Groups,${server.baseDn}`, {
          scope: 'one',
          filter: `(member=${userDn})`,
          attributes: ['cn']
        });
        groups = gr.searchEntries.map(e => String(e.cn || ''));
      } catch {}
    } else {
      const raw = entry.memberOf;
      groups = Array.isArray(raw) ? raw.map(String) : raw ? [String(raw)] : [];
    }

    // Build tree (max depth 3)
    const tree = await buildLdapTree(adminClient, server.baseDn, 0, 3);
    await adminClient.unbind();

    // Attempt user bind
    const userClient = new Client({ url: server.url, connectTimeout: 10000 });
    let loginSuccess = false;
    let loginMessage = '';
    try {
      const bindDn = server.directoryType === 'ad'
        ? `${username}@${server.baseDn.replace(/DC=/gi, '').replace(/,/g, '.').toLowerCase()}`
        : userDn;
      await userClient.bind(bindDn, password);
      await userClient.unbind();
      loginSuccess = true;
      loginMessage = `เข้าสู่ระบบสำเร็จ: ${username}`;
    } catch (e: any) {
      loginMessage = `รหัสผ่านไม่ถูกต้อง`;
    }

    // Flatten entry to plain object (skip binary/buffer values)
    const userObj: Record<string, string | string[]> = { dn: userDn };
    for (const [key, val] of Object.entries(entry)) {
      if (key === 'dn') continue;
      if (Buffer.isBuffer(val)) continue;
      if (Array.isArray(val)) {
        userObj[key] = val.filter(v => !Buffer.isBuffer(v)).map(String);
      } else {
        userObj[key] = String(val ?? '');
      }
    }

    return { success: loginSuccess, message: loginMessage, user: userObj, groups, tree };
  } catch (err: any) {
    try { await adminClient.unbind(); } catch {}
    throw err;
  }
}

/** Delete a group */
export async function deleteGroup(
  serverId: string,
  groupCn: string,
  groupDn?: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const resolvedDn = await resolveGroupDn(client, server, groupCn, groupDn);
    await client.del(resolvedDn);
    return { success: true, message: `ลบกลุ่ม ${groupCn} สำเร็จ` };
  });
}

export async function createGroup(
  serverId: string,
  groupCn: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    await ensureGroupsOU(client, server);
    const groupDn = `cn=${groupCn},ou=Groups,${server.baseDn}`;

    if (server.directoryType === 'ad') {
      await client.add(groupDn, {
        objectClass: ['top', 'group'],
        cn: groupCn,
        sAMAccountName: groupCn,
        groupType: '-2147483646'  // ponytail: Global Security Group; change to '-2147483644' for Domain Local
      });
    } else {
      const placeholderMember = server.bindDn || `cn=admin,${server.baseDn}`;
      await client.add(groupDn, { objectClass: ['groupOfNames'], cn: groupCn, member: placeholderMember });
    }
    return { success: true, message: `สร้างกลุ่ม ${groupCn} สำเร็จ` };
  });
}

// ── Service Accounts ──

const SERVICE_ACCOUNTS_OU  = `OU=Service Accounts,DC=it,DC=kmitl,DC=ac,DC=th`;
const SERVICE_ACCOUNTS_GRP = `CN=Service Accounts,OU=Service Accounts,DC=it,DC=kmitl,DC=ac,DC=th`;
const UAC_SERVICE_ACCOUNT  = 512 | 64 | 65536; // NORMAL_ACCOUNT | PASSWD_CANT_CHANGE | DONT_EXPIRE_PASSWD = 66112

/** Port of Go generateSecurePassword: 21 chars (19 lower + 1 upper + 1 digit), Fisher-Yates shuffled, formatted 7-7-7 */
export function generateServiceAccountPassword(): string {
  const lower  = 'abcdefghijklmnopqrstuvwxyz';
  const upper  = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const digits = '0123456789';

  const chars: string[] = [];
  for (let i = 0; i < 19; i++) chars.push(lower[randomInt(lower.length)]);
  chars.push(upper[randomInt(upper.length)]);
  chars.push(digits[randomInt(digits.length)]);

  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return `${chars.slice(0, 7).join('')}-${chars.slice(7, 14).join('')}-${chars.slice(14, 21).join('')}`;
}

export async function createServiceAccount(
  serverId: string,
  name: string,
  description: string
): Promise<LdapOperationResult & { account?: { sam: string; upn: string; dn: string } }> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType !== 'ad') throw new Error('Service accounts รองรับเฉพาะ Active Directory');

  const sam = `ldap-bind-${name}`;
  const upn = `${sam}@it.kmitl.ac.th`;
  const dn  = `CN=${sam},${SERVICE_ACCOUNTS_OU}`;
  const pw  = generateServiceAccountPassword();

  return withLdapsClient(server, async (client) => {
    // Step 1: create disabled account (UAC=514)
    await client.add(dn, {
      objectClass: ['top', 'person', 'organizationalPerson', 'user'],
      cn: sam,
      sAMAccountName: sam,
      userPrincipalName: upn,
      mail: upn,
      displayName: sam,
      description: description || '',
      userAccountControl: '514'
    });

    // Step 2: set password (requires LDAPS)
    await client.modify(dn, [
      new Change({ operation: 'replace', modification: new Attribute({ type: 'unicodePwd', values: [Buffer.from(`"${pw}"`, 'utf16le')] }) })
    ]);

    // Step 3: enable + hardened UAC (NORMAL_ACCOUNT | PASSWD_CANT_CHANGE | DONT_EXPIRE_PASSWD)
    await client.modify(dn, [
      new Change({ operation: 'replace', modification: new Attribute({ type: 'userAccountControl', values: [String(UAC_SERVICE_ACCOUNT)] }) })
    ]);

    // Step 4: add to Service Accounts group
    try {
      await client.modify(SERVICE_ACCOUNTS_GRP, [mkChange('add', 'member', dn)]);
    } catch (err: any) {
      // already a member or group doesn't exist — non-fatal, log only
      console.warn(`[createServiceAccount] group add warning: ${err?.message}`);
    }

    return {
      success: true,
      message: `สร้าง service account ${sam} สำเร็จ`,
      generatedPassword: pw,
      account: { sam, upn, dn }
    };
  });
}

export async function deleteServiceAccount(
  serverId: string,
  sam: string
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType !== 'ad') throw new Error('Service accounts รองรับเฉพาะ Active Directory');

  return withLdapsClient(server, async (client) => {
    const result = await client.search(SERVICE_ACCOUNTS_OU, {
      scope: 'sub',
      filter: `(&(objectClass=user)(sAMAccountName=${sam.replace(/[*\(\)\\]/g, '')}))`,
      attributes: ['dn']
    });
    if (result.searchEntries.length === 0) throw new Error(`ไม่พบ service account: ${sam}`);
    const dn = result.searchEntries[0].dn;
    await client.del(dn);
    return { success: true, message: `ลบ service account ${sam} สำเร็จ` };
  });
}

export async function getServiceAccounts(serverId: string): Promise<ProcessedLdapUser[]> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const result = await client.search(SERVICE_ACCOUNTS_OU, {
      scope: 'sub',
      filter: '(&(objectClass=user)(objectCategory=person)(sAMAccountName=ldap-bind-*))',
      attributes: [
        'sAMAccountName', 'userPrincipalName', 'displayName', 'cn', 'sn', 'givenName',
        'mail', 'dn', 'description', 'userAccountControl', 'lockoutTime',
        'accountExpires', 'badPwdCount', 'lastLogon', 'pwdLastSet'
      ],
      paged: { pageSize: 500 }
    });

    return result.searchEntries.map(entry => ({
      ...mapAdEntryToUser(entry, serverId, { activity: 'Service Account', round: 'Service Accounts' }),
      description: String((entry as any).description || '')
    }));
  });
}
