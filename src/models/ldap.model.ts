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
}

// ── LDAP User (from directory) ──
export interface LdapUser {
  uid: string;
  cn: string;
  sn: string;
  givenName?: string;
  displayName?: string;
  mail?: string;
  dn: string;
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
}

// ── Create LDAP User Request ──
export interface CreateLdapUserRequest {
  uid: string;
  cn: string;
  sn?: string;
  givenName?: string;
  displayName?: string;
  mail: string;
  password: string;
  activityName: string;
  activityYearInstance?: string;
  expireDate: string;
}

// ── Update LDAP User Request ──
export interface UpdateLdapUserRequest {
  uid: string;
  cn?: string;
  sn?: string;
  displayName?: string;
  mail?: string;
  expireDate?: string;
  passwordResetType?: 'none' | 'manual' | 'random';
  newPassword?: string;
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
