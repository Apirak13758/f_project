import { Client } from 'ldapts';
import type {
  LdapServerConfig,
  LdapUser,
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
    id: 'nitrogen',
    name: 'Nitrogen (Internal)',
    description: 'เซิร์ฟเวอร์ LDAP ภายใน สำหรับบุคลากร นักศึกษา และเจ้าหน้าที่',
    url: process.env.LDAP_URL || 'ldap://nitrogen.it.kmitl.ac.th',
    baseDn: process.env.LDAP_BASE_DN || 'DC=it,DC=kmitl,DC=ac,DC=th',
    bindDn: process.env.LDAP_BIND_DN || '',
    bindPassword: process.env.LDAP_BIND_PASSWORD || '',
    type: 'internal',
    // Nitrogen is Active Directory — uses sAMAccountName, objectClass=user
    directoryType: 'ad'
  },
  {
    id: 'identitium',
    name: 'Identitium (External)',
    description: 'เซิร์ฟเวอร์ LDAP สำหรับกิจกรรม (Events) และผู้ใช้ภายนอก',
    url: process.env.LDAP_EXTERNAL_URL || 'identitium.it.kmitl.ac.th',
    baseDn: process.env.LDAP_EXTERNAL_BASE_DN || 'DC=it,DC=kmitl,DC=ac,DC=th',
    // Identitium uses same credentials as Nitrogen (internal) by default
    bindDn: process.env.LDAP_EXTERNAL_BIND_DN || process.env.LDAP_BIND_DN || '',
    bindPassword: process.env.LDAP_EXTERNAL_BIND_PASSWORD || process.env.LDAP_BIND_PASSWORD || '',
    type: 'external',
    usersOuBase: 'ou=Events',
    // Identitium is OpenLDAP — uses uid, objectClass=inetOrgPerson
    directoryType: 'openldap'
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
  const client = new Client({ url: server.url, connectTimeout: 10000 });
  try {
    await client.bind(server.bindDn, server.bindPassword);
    const result = await fn(client);
    return result;
  } finally {
    try { await client.unbind(); } catch {}
  }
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
      // ── Active Directory (Nitrogen) ──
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

      return result.searchEntries.map(entry => {
        const dn = entry.dn || '';
        const role = parseRoleFromDN(dn);
        const department = parseDepartmentFromDN(dn);
        const displayName = String(entry.displayName || '');
        const cn = String(entry.cn || displayName);
        const sn = String(entry.sn || '');
        const samAccountName = String(entry.sAMAccountName || '');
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
          activity: role,
          round: department,
          serverId,
          accountStatus
        };
      });

    } else {
      // ── OpenLDAP (Identitium) ──
      const searchDn = server.usersOuBase
        ? `${server.usersOuBase},${server.baseDn}`
        : server.baseDn;

      const result = await client.search(searchDn, {
        scope: 'sub',
        filter: '(objectClass=inetOrgPerson)',
        attributes: ['uid', 'cn', 'sn', 'givenName', 'displayName', 'mail', 'dn', 'shadowExpire']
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
      : ['dn', 'shadowExpire'];

    const result = await client.search(server.baseDn, { scope: 'sub', filter, attributes: attrs });
    if (result.searchEntries.length === 0) throw new Error(`ไม่พบผู้ใช้: ${uid}`);

    const entry = result.searchEntries[0];
    const userDn = entry.dn;

    if (server.directoryType === 'ad') {
      const DISABLE_BIT = 2;
      const uac = parseInt(String(entry.userAccountControl || '512'));
      const modifications: any[] = [];

      if (action === 'enable') {
        modifications.push({ operation: 'replace', modification: { userAccountControl: String(uac & ~DISABLE_BIT) } });
      } else if (action === 'disable') {
        modifications.push({ operation: 'replace', modification: { userAccountControl: String(uac | DISABLE_BIT) } });
      } else if (action === 'unlock') {
        modifications.push({ operation: 'replace', modification: { lockoutTime: '0' } });
      }

      await client.modify(userDn, modifications);
    } else {
      // OpenLDAP: use shadowExpire
      if (action === 'disable') {
        await client.modify(userDn, [{ operation: 'replace', modification: { shadowExpire: '-1' } }]);
      } else if (action === 'enable') {
        // Set to far future (no effective expiry)
        const farFuture = Math.floor(new Date('2099-12-31').getTime() / (1000 * 60 * 60 * 24));
        await client.modify(userDn, [{ operation: 'replace', modification: { shadowExpire: String(farFuture) } }]);
      } else if (action === 'unlock') {
        // Basic OpenLDAP without ppolicy: re-enable via shadowExpire reset
        const farFuture = Math.floor(new Date('2099-12-31').getTime() / (1000 * 60 * 60 * 24));
        await client.modify(userDn, [{ operation: 'replace', modification: { shadowExpire: String(farFuture) } }]);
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

/** Create a single LDAP user (OpenLDAP only) */
export async function createSingleUser(
  serverId: string,
  data: CreateLdapUserRequest
): Promise<LdapOperationResult> {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);

  if (server.directoryType === 'ad') {
    throw new Error('ไม่สามารถสร้างผู้ใช้ใน Active Directory ผ่านทาง API นี้ได้');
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

  if (server.directoryType === 'ad') {
    throw new Error('ไม่สามารถแก้ไขผู้ใช้ Active Directory ผ่านทาง API นี้ได้');
  }

  return withLdapClient(server, async (client) => {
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

  if (server.directoryType === 'ad') {
    throw new Error('ไม่สามารถลบผู้ใช้ Active Directory ผ่านทาง API นี้ได้');
  }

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
