// ── LDAP Server Configuration ──
export interface LdapServerConfig {
  id: string;
  name: string;
  description: string;
  url: string;
  baseDn: string;
  bindDn: string;
  bindPassword: string;
  type: 'external' | 'internal';
  /** OU path template for external (events) users */
  usersOuBase?: string;
  /** Directory type: 'ad' for Active Directory, 'openldap' for OpenLDAP */
  directoryType?: 'ad' | 'openldap';
  /** LDAPS URL for secure operations (e.g. AD unicodePwd). Auto-derived from url if omitted. */
  ldapsUrl?: string;
}

// ── LDAP OU Node (for OU browser) ──
export interface LdapOuNode {
  dn: string;
  name: string;
  hasChildren: boolean;
}

// ── Account Status ──
// AD (internal) has full computed fields; OpenLDAP (external) has basic fields only
export interface AccountStatus {
  // Core status
  isDisabled: boolean;
  isLocked: boolean;
  isExpired: boolean;

  // Password info
  passwordExpired: boolean;
  passwordNeverExpires: boolean;
  canChangePassword: boolean;

  // Dates (ISO 8601 string or null if N/A)
  expireDate: string | null;
  lastLogon: string | null;
  pwdLastSet: string | null;

  // AD extras
  badPwdCount?: number;
  userAccountControl?: number;
  lockoutTime?: string;
}

// ── Server Connection Status ──
export interface ServerStatus {
  serverId: string;
  connected: boolean;
  userCount: number;
  error?: string;
}

// ── LDAP User (from directory) ──
export interface LdapUser {
  uid: string;
  sAMAccountName?: string;
  userPrincipalName?: string;
  cn: string;
  sn: string;
  givenName?: string;
  displayName?: string;
  mail?: string;
  dn: string;
  // AD raw attributes (exact types matching AD wire format)
  userAccountControl?: number;  // integer UAC value
  lockoutTime?: string;         // Windows FILETIME string (raw)
  accountExpires?: string;      // Windows FILETIME string (raw)
  badPwdCount?: number;         // integer
  lastLogon?: string;           // Windows FILETIME string (raw)
  pwdLastSet?: string;          // Windows FILETIME string (raw)
  // AD computed status fields (flat, same level as raw attributes)
  isDisabled?: boolean;
  isLocked?: boolean;
  isExpired?: boolean;
  passwordExpired?: boolean;
  passwordNeverExpires?: boolean;
  canChangePassword?: boolean;
  // OpenLDAP attributes
  uidNumber?: string;
  gidNumber?: string;
  homeDirectory?: string;
  objectClass?: string[];
  shadowExpire?: string;
}

// ── Processed LDAP User (with parsed metadata) ──
export interface ProcessedLdapUser extends LdapUser {
  fullName: string;
  activity: string;
  round: string;
  serverId: string;
  accountStatus: AccountStatus;
}

// ── Create LDAP User Request ──
export interface CreateLdapUserRequest {
  uid: string;
  cn: string;
  sn?: string;
  givenName?: string;
  initials?: string;
  title?: string;
  displayName?: string;
  mail: string;
  password: string;
  activityName: string;
  activityYearInstance?: string;
  expireDate: string;
  /** Target OU DN for AD user creation (e.g. OU=Students,DC=it,DC=kmitl,DC=ac,DC=th) */
  targetOuDn?: string;
}

// ── Update LDAP User Request ──
export interface UpdateLdapUserRequest {
  uid: string;
  cn?: string;
  sn?: string;
  givenName?: string;
  displayName?: string;
  mail?: string;
  expireDate?: string;
  passwordResetType?: 'none' | 'manual' | 'random';
  newPassword?: string;
}

// ── Account Action Request ──
export interface AccountActionRequest {
  serverId: string;
  uid: string;
  action: 'enable' | 'disable' | 'unlock';
}

// ── CSV Create Request ──
export interface CsvCreateRequest {
  activityName: string;
  activityYearInstance?: string;
  defaultExpireDate: string;
  generateMissingPasswords: boolean;
  users: CreateLdapUserRequest[];
}

// ── LDAP Operation Result ──
export interface LdapOperationResult {
  success: boolean;
  message: string;
  createdCount?: number;
  errors?: string[];
  createdUsers?: Array<{
    uid: string;
    cn: string;
    mail: string;
    password: string;
    activity: string;
  }>;
  generatedPassword?: string;
}
