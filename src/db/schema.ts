import { pgTable, serial, text, jsonb, boolean, timestamp } from 'drizzle-orm/pg-core';

export const allowedUsers = pgTable('allowed_users', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(), // Usernames that are allowed to access creation page
  name: text('name'), // User's display name
  role: text('role').notNull().default('admin'), // e.g. 'admin'
});

export const templates = pgTable('templates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // e.g., 'E:judge', 'Google Classroom'
  displayName: text('display_name'), // Formal name to show in the dropdown
  description: text('description'),
  entries: jsonb('entries').notNull().$type<any[]>(), // Stores the array of URL filter entries
  autoInject: jsonb('auto_inject').$type<string[]>().default([]), // List of template names this template depends on automatically
  isHidden: boolean('is_hidden').default(false), // True if it shouldn't be listed directly in dropdowns
  signature: text('signature'), // The URL signature used to auto-detect the template
  mode: text('mode').notNull().default('pass'), // e.g. 'pass' or 'block'
});

// Helper: Get current Bangkok time (UTC+7)
const bangkokNow = () => new Date(Date.now() + 7 * 60 * 60 * 1000);

// Tracks who owns each policy (set on creation)
export const policyOwners = pgTable('policy_owners', {
  id: serial('id').primaryKey(),
  policyName: text('policy_name').notNull().unique(),
  ownerUsername: text('owner_username').notNull(),
  ownerName: text('owner_name'), // User's display name
  createdAt: timestamp('created_at').$defaultFn(bangkokNow),
});

// Logs every action performed on a policy
export const policyAuditLogs = pgTable('policy_audit_logs', {
  id: serial('id').primaryKey(),
  policyName: text('policy_name').notNull(),
  action: text('action').notNull(),       // 'create' | 'edit' | 'delete' | 'auto-delete'
  actorUsername: text('actor_username').notNull(),    // who did it
  actorName: text('actor_name'),             // display name of who did it
  details: text('details'),               // JSON or text describing what changed
  createdAt: timestamp('created_at').$defaultFn(bangkokNow),
});
