import * as ldapService from '../../../services/ldap.service';
import type { CreateLdapUserRequest, UpdateLdapUserRequest, ProcessedLdapUser } from '../../../models/ldap.model';

// ── Simple TTL Map cache for the user list ──────────────────────────────────
// LDAP user fetches are expensive (full directory scan). Cache for 5 minutes
// per server. All write operations call invalidateUserCache() to bust it.
const USER_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

const userCache = new Map<string, { data: ProcessedLdapUser[]; expiresAt: number }>();

/**
 * LDAP admin service — thin typed delegation layer over ldap.service.ts.
 * Abstract class with static methods: no HTTP coupling, preserves all original logic.
 *
 * getUsers() is wrapped with a TTL map cache to avoid hammering the directory
 * on every page load. All mutating operations invalidate the cache for their
 * serverId so the next read returns fresh data.
 */
export abstract class LdapAdminService {

  // ── Server management ──
  static getServers()                           { return ldapService.getServers(); }
  static getServerStatus(serverId: string)      { return ldapService.getServerStatus(serverId); }

  // ── User read operations (TTL map cache) ──

  static async getUsers(serverId: string): Promise<ProcessedLdapUser[]> {
    const hit = userCache.get(serverId);
    if (hit && Date.now() < hit.expiresAt) return hit.data;

    const data = await ldapService.getUsers(serverId);
    userCache.set(serverId, { data, expiresAt: Date.now() + USER_CACHE_TTL });
    return data;
  }

  /** Evict cache for one server — called after any write that changes the user list. */
  static invalidateUserCache(serverId: string) {
    userCache.delete(serverId);
  }

  static getUserByUid(serverId: string, uid: string) {
    return ldapService.getUserByUid(serverId, uid);
  }
  static getAccountStatus(serverId: string, uid: string) {
    return ldapService.getAccountStatus(serverId, uid);
  }

  // ── Account actions — invalidate cache so accountStatus reflects new state ──
  static async updateAccountStatus(
    serverId: string,
    uid: string,
    action: 'enable' | 'disable' | 'unlock'
  ) {
    const result = await ldapService.updateAccountStatus(serverId, uid, action);
    if (result.success) LdapAdminService.invalidateUserCache(serverId);
    return result;
  }

  // ── User write operations (all invalidate the user cache) ──

  static async createSingleUser(serverId: string, data: CreateLdapUserRequest) {
    const result = await ldapService.createSingleUser(serverId, data);
    LdapAdminService.invalidateUserCache(serverId);
    return result;
  }

  static async createMultipleUsers(
    serverId: string,
    users: CreateLdapUserRequest[],
    activityName: string,
    activityYearInstance: string,
    defaultExpireDate: string,
    generateMissingPasswords: boolean
  ) {
    const result = await ldapService.createMultipleUsers(
      serverId, users, activityName, activityYearInstance,
      defaultExpireDate, generateMissingPasswords
    );
    LdapAdminService.invalidateUserCache(serverId);
    return result;
  }

  static async updateUser(serverId: string, data: UpdateLdapUserRequest) {
    const result = await ldapService.updateUser(serverId, data);
    LdapAdminService.invalidateUserCache(serverId);
    return result;
  }

  static changeAdPassword(serverId: string, uid: string, newPassword: string) {
    // Password change doesn't add/remove users — no cache invalidation needed
    return ldapService.changeAdPassword(serverId, uid, newPassword);
  }

  static async deleteUser(serverId: string, uid: string) {
    const result = await ldapService.deleteUser(serverId, uid);
    LdapAdminService.invalidateUserCache(serverId);
    return result;
  }

  // ── Event management (events don't appear in user list cache) ──
  static getEvents(serverId: string)            { return ldapService.getEvents(serverId); }
  static createEvent(serverId: string, eventName: string, eventNumber?: string) {
    return ldapService.createEvent(serverId, eventName, eventNumber);
  }
  static renameEvent(serverId: string, oldName: string, newName: string) {
    return ldapService.renameEvent(serverId, oldName, newName);
  }
  static renameEventNumber(serverId: string, eventName: string, oldNumber: string, newNumber: string) {
    return ldapService.renameEventNumber(serverId, eventName, oldNumber, newNumber);
  }
  static deleteEvent(serverId: string, eventName: string) {
    return ldapService.deleteEvent(serverId, eventName);
  }
  static deleteEventNumber(serverId: string, eventName: string, eventNumber: string) {
    return ldapService.deleteEventNumber(serverId, eventName, eventNumber);
  }
  static createEventNumber(serverId: string, eventName: string, eventNumber: string) {
    return ldapService.createEventNumber(serverId, eventName, eventNumber);
  }

  // ── Group management ──
  static getGroups(serverId: string)            { return ldapService.getGroups(serverId); }
  static getGroupNames(serverId: string)        { return ldapService.getGroupNames(serverId); }
  static getUserGroups(serverId: string, uid: string) {
    return ldapService.getUserGroups(serverId, uid);
  }
  static addMembersToGroup(serverId: string, groupCn: string, memberDns: string[], groupDn?: string) {
    return ldapService.addMembersToGroup(serverId, groupCn, memberDns, groupDn);
  }
  static removeMembersFromGroup(serverId: string, groupCn: string, memberDns: string[], groupDn?: string) {
    return ldapService.removeMembersFromGroup(serverId, groupCn, memberDns, groupDn);
  }
  static deleteGroup(serverId: string, groupCn: string, groupDn?: string) {
    return ldapService.deleteGroup(serverId, groupCn, groupDn);
  }
  static createGroup(serverId: string, groupCn: string) {
    return ldapService.createGroup(serverId, groupCn);
  }
  static lockAccountTimed(serverId: string, uid: string, durationMinutes: number) {
    return ldapService.lockAccountTimed(serverId, uid, durationMinutes);
  }

  static testLogin(serverId: string, username: string, password: string) {
    return ldapService.testLogin(serverId, username, password);
  }

  // ── Explorer ──

  static browseTree(serverId: string) {
    return ldapService.browseTree(serverId);
  }

  static getEntryAttributes(serverId: string, dn: string) {
    return ldapService.getEntryAttributes(serverId, dn);
  }

  static listOuChildren(serverId: string, parentDn: string) {
    return ldapService.listOuChildren(serverId, parentDn);
  }

  static createOu(serverId: string, parentDn: string, ouName: string) {
    return ldapService.createOu(serverId, parentDn, ouName);
  }

  // ── Service Accounts ──

  static async createServiceAccount(serverId: string, name: string, description: string) {
    const result = await ldapService.createServiceAccount(serverId, name, description);
    return result;
  }

  static getServiceAccounts(serverId: string) {
    return ldapService.getServiceAccounts(serverId);
  }

  static deleteServiceAccount(serverId: string, sam: string) {
    return ldapService.deleteServiceAccount(serverId, sam);
  }

  /** Apply the same field changes to multiple users. Invalidates cache on completion. */
  static async bulkUpdateUsers(
    serverId: string,
    uids: string[],
    changes: { cn?: string; sn?: string; givenName?: string; displayName?: string; mail?: string }
  ): Promise<{ success: boolean; message: string; results: Array<{ uid: string; success: boolean; message: string }> }> {
    const results: Array<{ uid: string; success: boolean; message: string }> = [];

    for (const uid of uids) {
      try {
        const r = await ldapService.updateUser(serverId, { uid, ...changes });
        results.push({ uid, success: r.success, message: r.message });
      } catch (err: any) {
        results.push({ uid, success: false, message: String(err?.message ?? err) });
      }
    }

    LdapAdminService.invalidateUserCache(serverId);

    const succeeded = results.filter(r => r.success).length;
    const failed    = results.length - succeeded;

    return {
      success: failed === 0,
      message: failed === 0
        ? `อัปเดต ${uids.length} บัญชีสำเร็จ`
        : `อัปเดตสำเร็จ ${succeeded}/${uids.length} (ล้มเหลว ${failed})`,
      results
    };
  }
}
