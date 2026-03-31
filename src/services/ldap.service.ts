import { Client } from 'ldapts';
import type { 
  LdapServerConfig, 
  LdapUser, 
  ProcessedLdapUser, 
  CreateLdapUserRequest, 
  UpdateLdapUserRequest, 
  LdapOperationResult 
} from '../models/ldap.model';

// ── LDAP Server Registry ──
// Scalable: add more servers here in the future
const LDAP_SERVERS: LdapServerConfig[] = [
  {
    id: 'nitrogen',
    name: 'Nitrogen (Internal)',
    description: 'เซิร์ฟเวอร์ LDAP ภายใน สำหรับบุคลากร นักศึกษา และเจ้าหน้าที่',
    url: process.env.LDAP_URL || 'ldap://nitrogen.it.kmitl.ac.th',
    baseDn: process.env.LDAP_BASE_DN || 'DC=it,DC=kmitl,DC=ac,DC=th',
    bindDn: process.env.LDAP_BIND_DN || '',
    bindPassword: process.env.LDAP_BIND_PASSWORD || '',
    type: 'internal'
  },
  {
    id: 'identitium',
    name: 'Identitium (External)',
    description: 'เซิร์ฟเวอร์ LDAP สำหรับกิจกรรม (Events) และผู้ใช้ภายนอก',
    url: process.env.LDAP_EXT_URL || 'ldap://identitium.it.kmitl.ac.th',
    baseDn: process.env.LDAP_EXT_BASE_DN || 'DC=identitium,DC=it,DC=kmitl,DC=ac,DC=th',
    bindDn: process.env.LDAP_EXT_BIND_DN || process.env.LDAP_BIND_DN || '',
    bindPassword: process.env.LDAP_EXT_BIND_PASSWORD || process.env.LDAP_BIND_PASSWORD || '',
    type: 'external',
    usersOuBase: 'ou=Events'
  }
];

// ── Helpers ──

function getServerById(serverId: string): LdapServerConfig | undefined {
  return LDAP_SERVERS.find(s => s.id === serverId);
}

async function withLdapClient<T>(
  server: LdapServerConfig, 
  fn: (client: Client) => Promise<T>
): Promise<T> {
  const client = new Client({ url: server.url });
  try {
    await client.bind(server.bindDn, server.bindPassword);
    const result = await fn(client);
    return result;
  } finally {
    try { await client.unbind(); } catch {}
  }
}

function parseOUsFromDN(dn: string): { activity: string; round: string } {
  const ouMatches = dn.match(/ou=([^,]+)/g) || [];
  const ous = ouMatches.map(ou => ou.substring(3));
  const filteredOus = ous.filter(ou => !['Events', 'Users', 'People'].includes(ou));
  return {
    round: filteredOus[0] || '',
    activity: filteredOus[1] || ''
  };
}

function generateRandomPassword(length = 12): string {
  const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lowercase = 'abcdefghijklmnopqrstuvwxyz';
  const numbers = '0123456789';
  const special = '!@#$%&*_+-=';
  const all = uppercase + lowercase + numbers + special;

  let password = '';
  password += uppercase[Math.floor(Math.random() * uppercase.length)];
  password += lowercase[Math.floor(Math.random() * lowercase.length)];
  password += numbers[Math.floor(Math.random() * numbers.length)];
  password += special[Math.floor(Math.random() * special.length)];

  for (let i = 4; i < length; i++) {
    password += all[Math.floor(Math.random() * all.length)];
  }

  // Shuffle
  return password.split('').sort(() => Math.random() - 0.5).join('');
}

// ── Public API ──

/** Get list of configured LDAP servers */
export function getServers(): Omit<LdapServerConfig, 'bindDn' | 'bindPassword'>[] {
  return LDAP_SERVERS.map(({ bindDn, bindPassword, ...safe }) => safe);
}

/** Get users from a specific LDAP server */
export async function getUsers(serverId: string): Promise<ProcessedLdapUser[]> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const searchDn = server.usersOuBase 
      ? `${server.usersOuBase},${server.baseDn}` 
      : server.baseDn;

    const result = await client.search(searchDn, {
      scope: 'sub',
      filter: '(objectClass=inetOrgPerson)',
      attributes: ['uid', 'cn', 'sn', 'givenName', 'displayName', 'mail', 'dn']
    });

    return result.searchEntries.map(entry => {
      const dn = entry.dn || '';
      const { activity, round } = parseOUsFromDN(dn);
      const cn = String(entry.cn || '');
      const sn = String(entry.sn || '');
      
      return {
        uid: String(entry.uid || ''),
        cn,
        sn,
        givenName: String(entry.givenName || ''),
        displayName: String(entry.displayName || ''),
        mail: String(entry.mail || ''),
        dn,
        fullName: `${cn} ${sn}`.trim(),
        activity,
        round,
        serverId
      };
    });
  });
}

/** Get a single user by UID from a specific server */
export async function getUserByUid(serverId: string, uid: string): Promise<LdapUser | null> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const result = await client.search(server.baseDn, {
      scope: 'sub',
      filter: `(uid=${uid})`,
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
  });
}

/** Create a single LDAP user */
export async function createSingleUser(
  serverId: string, 
  data: CreateLdapUserRequest
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  const activityLabel = data.activityName + (data.activityYearInstance ? data.activityYearInstance : '');
  const displayName = data.displayName || `${data.cn} [${data.activityName}${data.activityYearInstance ? ' - ' + data.activityYearInstance : ''}]`;
  const snValue = data.sn || `[${activityLabel}] | ${data.cn}`;

  // Calculate shadowExpire (days since epoch)
  const expireDate = new Date(data.expireDate);
  const shadowExpire = Math.floor(expireDate.getTime() / (1000 * 60 * 60 * 24));

  return withLdapClient(server, async (client) => {
    // Build OU path for external servers
    const ouPath = server.type === 'external'
      ? `ou=${data.activityYearInstance || 'default'},ou=${data.activityName},${server.usersOuBase},${server.baseDn}`
      : `ou=Users,${server.baseDn}`;

    // Ensure OUs exist (for external)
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

    await client.add(userDn, attributes);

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
    
    // Generate password if missing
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
    // Find user first
    const searchResult = await client.search(server.baseDn, {
      scope: 'sub',
      filter: `(uid=${data.uid})`,
      attributes: ['dn']
    });

    if (searchResult.searchEntries.length === 0) {
      throw new Error(`ไม่พบผู้ใช้: ${data.uid}`);
    }

    const userDn = searchResult.searchEntries[0].dn;
    const modifications: any[] = [];

    if (data.cn) modifications.push({ operation: 'replace', modification: { cn: data.cn } });
    if (data.sn) modifications.push({ operation: 'replace', modification: { sn: data.sn } });
    if (data.displayName) modifications.push({ operation: 'replace', modification: { displayName: data.displayName } });
    if (data.mail) modifications.push({ operation: 'replace', modification: { mail: data.mail } });

    if (data.expireDate) {
      const expDate = new Date(data.expireDate);
      const shadowExpire = Math.floor(expDate.getTime() / (1000 * 60 * 60 * 24));
      modifications.push({ operation: 'replace', modification: { shadowExpire: String(shadowExpire) } });
    }

    // Handle password reset
    let generatedPassword: string | undefined;
    if (data.passwordResetType === 'manual' && data.newPassword) {
      modifications.push({ operation: 'replace', modification: { userPassword: data.newPassword } });
    } else if (data.passwordResetType === 'random') {
      generatedPassword = generateRandomPassword();
      modifications.push({ operation: 'replace', modification: { userPassword: generatedPassword } });
    }

    if (modifications.length > 0) {
      try {
        await client.modify(userDn, modifications);
      } catch (err: any) {
        // Retry without shadowExpire if it fails
        if (err.message?.includes('shadowExpire') || err.message?.includes('objectClass')) {
          const retryMods = modifications.filter(
            (m: any) => !m.modification.shadowExpire
          );
          if (retryMods.length > 0) {
            await client.modify(userDn, retryMods);
          }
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
  });
}

/** Delete an LDAP user */
export async function deleteUser(serverId: string, uid: string): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  return withLdapClient(server, async (client) => {
    const searchResult = await client.search(server.baseDn, {
      scope: 'sub',
      filter: `(uid=${uid})`,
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
