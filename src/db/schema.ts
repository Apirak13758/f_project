import { 
  pgTable, 
  pgEnum, 
  serial, 
  text, 
  varchar, 
  integer, 
  bigint, 
  decimal, 
  boolean, 
  timestamp, 
  jsonb, 
  uuid,
  unique,
  index,
  foreignKey
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// --- ENUMS DEFINITIONS ---

export const userRoleEnum = pgEnum('user_role', ['USER', 'LECTURER', 'DEVELOPER', 'SECURITY', 'STAFF', 'ITSUPPORT', 'ADMIN', 'SUPER_ADMIN']);
export const userStatusEnum = pgEnum('user_status', ['NORMAL', 'SUSPENDED', 'BANNED', 'NOLOGIN']);

export const requestStatusEnum = pgEnum('request_status', ['pending', 'approved', 'rejected', 'returned', 'overdue']);
export const queueStatusEnum = pgEnum('queue_status', ['waiting', 'processing', 'notified', 'cancelled']);

export const emailBatchStatusEnum = pgEnum('email_batch_status', ['pending', 'processing', 'completed', 'cancelled', 'failed']);
export const emailLogLevelEnum = pgEnum('email_log_level', ['info', 'warning', 'error', 'debug']);
export const emailSendStatusEnum = pgEnum('email_send_status', ['pending', 'sent', 'failed', 'bounced']);

export const notificationTypeEnum = pgEnum('notification_type', ['general', 'maintenance', 'urgent', 'system', 'network']);
export const targetAudienceEnum = pgEnum('target_audience', ['all_students', 'specific_group', 'individual']);
export const notificationStatusEnum = pgEnum('notification_status', ['draft', 'pending', 'sent', 'failed']);

export const osTypeEnum = pgEnum('os_type', ['Windows 10', 'Windows 11', 'Windows Server 2008', 'Windows Server 2012', 'Linux', 'Ubuntu']);

export const topologyPermissionEnum = pgEnum('topology_permission', ['view', 'edit', 'admin']);
export const topologyCategoryEnum = pgEnum('topology_category', ['servers', 'storage', 'chassis', 'switches', 'routers', 'voice', 'accessories']);
export const topologyWireTypeEnum = pgEnum('topology_wire_type', ['lan', 'console', 'fiber_om1', 'fiber_om2', 'fiber_om3', 'fiber_om4', 'fiber_om5', 'fiber_sm']);
export const topologyActionTypeEnum = pgEnum('topology_action_type', ['device_add', 'device_remove', 'device_move', 'device_edit', 'connection_add', 'connection_remove', 'connection_edit', 'project_edit']);

export const broadcastStatusEnum = pgEnum('broadcast_status', ['draft', 'auto_draft', 'pending', 'processing', 'completed', 'failed', 'cancelled']);

// Website broadcast banner severity (warning = yellow, danger = red)
export const broadcastLevelEnum = pgEnum('broadcast_level', ['warning', 'danger']);

// --- TABLES DEFINITIONS ---

// 1. Core System & Users
export const users = pgTable('users', {
  uid: uuid('uid').primaryKey().defaultRandom(),
  username: varchar('username', { length: 32 }).notNull().unique(),
  password: varchar('password', { length: 255 }).notNull(),
  hash: varchar('hash', { length: 255 }).notNull(),
  firstname: text('firstname').notNull(),
  lastname: text('lastname').notNull(),
  role: userRoleEnum('role').notNull(),
  status: userStatusEnum('status').notNull().default('NORMAL'),
  lastSeen: timestamp('lastseen').notNull(),
  lastIp: varchar('lastip', { length: 36 }),
  createdAt: timestamp('createdAt').defaultNow().notNull(),
  updatedAt: timestamp('updatedAt').defaultNow().notNull(),
}, (table) => ({
  usernameIdx: index('idx_users_username').on(table.username),
}));

export const usersSessions = pgTable('users_sessions', {
  sessionId: varchar('session_id', { length: 255 }).primaryKey(),
  sessionUId: uuid('session_u_id').notNull().references(() => users.uid, { onDelete: 'cascade', onUpdate: 'cascade' }),
  sessionCreated: timestamp('session_created').notNull(),
  sessionLastConnect: timestamp('session_last_connect'),
  sessionLastIp: varchar('session_last_ip', { length: 45 }).notNull(),
  sessionExpires: timestamp('session_expires').notNull(),
  sessionOs: varchar('session_os', { length: 50 }).notNull(),
  sessionBrowser: varchar('session_browser', { length: 50 }).notNull(),
}, (table) => ({
  userIdIdx: index('idx_sessions_user_id').on(table.sessionUId),
}));

export const registry = pgTable('registry', {
  id: uuid('id').primaryKey().defaultRandom(),
  value: text('value').notNull(),
});

export const userLogs = pgTable('user_logs', {
  id: serial('id').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.uid),
  action: varchar('action', { length: 50 }).notNull(),
  details: jsonb('details'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  userIdIdx: index('idx_user_logs_user_id').on(table.userId),
  actionIdx: index('idx_user_logs_action').on(table.action),
  createdAtIdx: index('idx_user_logs_created_at').on(table.createdAt),
}));

// 2. Request Services & Items
export const items = pgTable('items', {
  itemId: uuid('item_id').primaryKey().defaultRandom(),
  itemName: text('item_name').notNull(),
  description: text('description').notNull(),
  totalQty: bigint('total_qty', { mode: 'bigint' }).notNull(),
  availableQty: bigint('available_qty', { mode: 'bigint' }).notNull(),
  imageUrl: varchar('image_url', { length: 255 }).notNull(),
  isAvailable: boolean('is_available').notNull(),
  createdAt: timestamp('createdAt').defaultNow().notNull(),
  updatedAt: timestamp('updatedAt').defaultNow().notNull(),
});

export const borrowRequests = pgTable('borrow_requests', {
  borrowRequestId: uuid('borrow_request_id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.uid, { onDelete: 'cascade', onUpdate: 'cascade' }),
  itemId: uuid('item_id').notNull().references(() => items.itemId, { onDelete: 'restrict', onUpdate: 'cascade' }),
  studentId: varchar('student_id', { length: 8 }).notNull(),
  purpose: text('purpose').notNull(),
  quantity: integer('quantity').notNull().default(1),
  borrowDate: timestamp('borrow_date').notNull(),
  expectedReturnDate: timestamp('expected_return_date').notNull(),
  actualReturnDate: timestamp('actual_return_date'),
  status: requestStatusEnum('status').notNull().default('pending'),
  decisionDate: timestamp('decision_date'),
  decidedBy: uuid('decided_by').references(() => users.uid, { onDelete: 'set null', onUpdate: 'cascade' }),
  adminNotes: text('admin_notes'),
  requestAt: timestamp('request_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  userIdIdx: index('idx_borrow_user_id').on(table.userId),
  itemIdIdx: index('idx_borrow_item_id').on(table.itemId),
  decidedByIdx: index('idx_borrow_decided_by').on(table.decidedBy),
}));

export const borrowQueue = pgTable('borrow_queue', {
  queueId: uuid('queue_id').primaryKey().defaultRandom(),
  borrowRequestId: uuid('borrow_request_id').notNull().references(() => borrowRequests.borrowRequestId),
  userId: uuid('user_id').notNull().references(() => users.uid),
  itemId: uuid('item_id').notNull().references(() => items.itemId),
  quantity: integer('quantity').notNull(),
  priority: integer('priority').notNull().default(0),
  status: queueStatusEnum('status').notNull().default('waiting'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const domainRequests = pgTable('domain_requests', {
  domainId: uuid('domain_id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.uid, { onDelete: 'cascade', onUpdate: 'cascade' }),
  domainName: varchar('domain_name', { length: 32 }).notNull(),
  purpose: text('purpose').notNull(),
  expectedReturnDate: timestamp('expected_return_date').notNull(),
  documentPath: text('document_path').notNull(),
  note: text('note').notNull(),
  status: requestStatusEnum('status').notNull().default('pending'),
  requestDate: timestamp('request_date').defaultNow().notNull(),
  decisionDate: timestamp('decision_date'),
  decidedBy: uuid('decided_by').references(() => users.uid, { onDelete: 'set null', onUpdate: 'cascade' }),
  remarks: text('remarks'),
}, (table) => ({
  userIdIdx: index('idx_domain_user_id').on(table.userId),
  decidedByIdx: index('idx_domain_decided_by').on(table.decidedBy),
}));

export const vmOfferings = pgTable('vm_offerings', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  cpuCores: integer('cpu_cores').notNull(),
  ramGb: integer('ram_gb').notNull(),
  diskGb: integer('disk_gb').notNull(),
  totalInstances: integer('total_instances').notNull().default(0),
  availableInstances: integer('available_instances').notNull().default(20),
  updatedBy: uuid('updated_by').notNull().references(() => users.uid, { onDelete: 'restrict', onUpdate: 'cascade' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  updatedByIdx: index('idx_vmo_updated_by').on(table.updatedBy),
}));

export const vmSpaceRequests = pgTable('vm_space_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.uid, { onDelete: 'cascade', onUpdate: 'cascade' }),
  vmOfferingId: uuid('vm_offering_id').notNull().references(() => vmOfferings.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
  osType: osTypeEnum('os_type').notNull().default('Ubuntu'),
  purpose: text('purpose').notNull(),
  expectedReturnDate: timestamp('expected_return_date').notNull(),
  status: requestStatusEnum('status').notNull().default('pending'),
  requestDate: timestamp('request_date').defaultNow().notNull(),
  decisionDate: timestamp('decision_date'),
  decidedBy: uuid('decided_by').references(() => users.uid, { onDelete: 'set null', onUpdate: 'cascade' }),
  remarks: text('remarks'),
}, (table) => ({
  userIdIdx: index('idx_vmsr_user_id').on(table.userId),
  vmOfferingIdx: index('idx_vmsr_vm_offering_id').on(table.vmOfferingId),
  decidedByIdx: index('idx_vmsr_decided_by').on(table.decidedBy),
  statusIdx: index('idx_vmsr_status').on(table.status),
}));

// 3. Notifications & Bulk Email
export const emailTemplates = pgTable('email_templates', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  subject: varchar('subject', { length: 255 }).notNull(),
  templatePath: varchar('template_path', { length: 255 }).notNull(),
  description: text('description'),
  variables: jsonb('variables'),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
  nameIdx: index('idx_email_templates_name').on(table.name),
  isActiveIdx: index('idx_email_templates_is_active').on(table.isActive),
}));

export const emailCredentialBatches = pgTable('email_credential_batches', {
  id: serial('id').primaryKey(),
  batchName: varchar('batch_name', { length: 255 }).notNull(),
  createdBy: varchar('created_by', { length: 100 }).notNull(),
  totalEmails: integer('total_emails').notNull().default(0),
  successfulEmails: integer('successful_emails').notNull().default(0),
  failedEmails: integer('failed_emails').notNull().default(0),
  status: emailBatchStatusEnum('status').default('pending'),
  startedAt: timestamp('started_at'),
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
  createdByIdx: index('idx_ecb_created_by').on(table.createdBy),
  statusIdx: index('idx_ecb_status').on(table.status),
  createdAtIdx: index('idx_ecb_created_at').on(table.createdAt),
}));

export const emailCredentialSends = pgTable('email_credential_sends', {
  id: serial('id').primaryKey(),
  batchId: integer('batch_id').notNull().references(() => emailCredentialBatches.id, { onDelete: 'cascade' }),
  recipientEmail: varchar('recipient_email', { length: 255 }).notNull(),
  username: varchar('username', { length: 100 }).notNull(),
  firstName: varchar('first_name', { length: 100 }),
  lastName: varchar('last_name', { length: 100 }),
  status: emailSendStatusEnum('status').default('pending'),
  errorMessage: text('error_message'),
  sentAt: timestamp('sent_at'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
  batchIdIdx: index('idx_ecs_batch_id').on(table.batchId),
  recipientEmailIdx: index('idx_ecs_recipient_email').on(table.recipientEmail),
  usernameIdx: index('idx_ecs_username').on(table.username),
  statusIdx: index('idx_ecs_status').on(table.status),
  sentAtIdx: index('idx_ecs_sent_at').on(table.sentAt),
}));

export const emailCredentialLogs = pgTable('email_credential_logs', {
  id: serial('id').primaryKey(),
  batchId: integer('batch_id').references(() => emailCredentialBatches.id, { onDelete: 'cascade' }),
  sendId: integer('send_id').references(() => emailCredentialSends.id, { onDelete: 'cascade' }),
  level: emailLogLevelEnum('level').default('info'),
  message: text('message').notNull(),
  context: jsonb('context'),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').defaultNow(),
}, (table) => ({
  batchIdIdx: index('idx_ecl_batch_id').on(table.batchId),
  levelIdx: index('idx_ecl_level').on(table.level),
  createdAtIdx: index('idx_ecl_created_at').on(table.createdAt),
}));

export const studentNotifications = pgTable('student_notifications', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  message: text('message').notNull(),
  notificationType: notificationTypeEnum('notification_type').default('general'),
  targetAudience: targetAudienceEnum('target_audience').default('all_students'),
  recipientEmail: varchar('recipient_email', { length: 255 }),
  recipientGroup: varchar('recipient_group', { length: 100 }),
  templateName: varchar('template_name', { length: 100 }).notNull().default('general-notification'),
  status: notificationStatusEnum('status').default('draft'),
  variables: jsonb('variables'),
  scheduledAt: timestamp('scheduled_at'),
  sentAt: timestamp('sent_at'),
  totalRecipients: integer('total_recipients').default(0),
  successfulSends: integer('successful_sends').default(0),
  failedSends: integer('failed_sends').default(0),
  errorMessage: text('error_message'),
  createdBy: varchar('created_by', { length: 100 }).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
  typeIdx: index('idx_sn_notification_type').on(table.notificationType),
  audienceIdx: index('idx_sn_target_audience').on(table.targetAudience),
  emailIdx: index('idx_sn_recipient_email').on(table.recipientEmail),
  statusIdx: index('idx_sn_status').on(table.status),
  scheduledIdx: index('idx_sn_scheduled_at').on(table.scheduledAt),
  createdAtIdx: index('idx_sn_created_at').on(table.createdAt),
}));

export const notificationRecipients = pgTable('notification_recipients', {
  id: serial('id').primaryKey(),
  notificationId: integer('notification_id').notNull().references(() => studentNotifications.id, { onDelete: 'cascade' }),
  recipientEmail: varchar('recipient_email', { length: 255 }).notNull(),
  studentId: varchar('student_id', { length: 50 }),
  studentName: varchar('student_name', { length: 200 }),
  status: emailSendStatusEnum('status').default('pending'),
  sentAt: timestamp('sent_at'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow(),
}, (table) => ({
  notificationIdIdx: index('idx_nr_notification_id').on(table.notificationId),
  emailIdx: index('idx_nr_recipient_email').on(table.recipientEmail),
  statusIdx: index('idx_nr_status').on(table.status),
}));

// 4. Network Topology Mapper
export const topologyProjects = pgTable('topology_projects', {
  projectId: uuid('project_id').primaryKey().defaultRandom(),
  projectName: varchar('project_name', { length: 255 }).notNull(),
  description: text('description'),
  createdBy: uuid('created_by').notNull().references(() => users.uid, { onDelete: 'cascade', onUpdate: 'cascade' }),
  isPublic: boolean('is_public').notNull().default(false),
  canvasData: jsonb('canvas_data'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  createdByIdx: index('idx_tp_created_by').on(table.createdBy),
  isPublicIdx: index('idx_tp_is_public').on(table.isPublic),
}));

export const topologyProjectCollaborators = pgTable('topology_project_collaborators', {
  id: serial('id').primaryKey(),
  projectId: uuid('project_id').notNull().references(() => topologyProjects.projectId, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.uid, { onDelete: 'cascade' }),
  permission: topologyPermissionEnum('permission').notNull().default('view'),
  invitedBy: uuid('invited_by').notNull().references(() => users.uid, { onDelete: 'cascade' }),
  invitedAt: timestamp('invited_at').defaultNow().notNull(),
}, (table) => ({
  uniqueProjectUser: unique('unique_tp_project_user').on(table.projectId, table.userId),
  projectIdIdx: index('idx_tpc_project_id').on(table.projectId),
  userIdIdx: index('idx_tpc_user_id').on(table.userId),
}));

export const topologyDeviceTemplates = pgTable('topology_device_templates', {
  templateId: uuid('template_id').primaryKey().defaultRandom(),
  category: topologyCategoryEnum('category').notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  model: varchar('model', { length: 255 }).notNull(),
  manufacturer: varchar('manufacturer', { length: 100 }).notNull(),
  defaultIcon: varchar('default_icon', { length: 255 }),
  portsConfig: jsonb('ports_config'),
  isChassis: boolean('is_chassis').notNull().default(false),
  chassisSlots: integer('chassis_slots'),
  compatibleModules: jsonb('compatible_modules'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  categoryIdx: index('idx_tdt_category').on(table.category),
  manufacturerIdx: index('idx_tdt_manufacturer').on(table.manufacturer),
}));

export const topologyDevices = pgTable('topology_devices', {
  deviceId: uuid('device_id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => topologyProjects.projectId, { onDelete: 'cascade' }),
  templateId: uuid('template_id').notNull().references(() => topologyDeviceTemplates.templateId, { onDelete: 'restrict' }),
  deviceName: varchar('device_name', { length: 255 }).notNull(),
  hostname: varchar('hostname', { length: 255 }),
  positionX: decimal('position_x', { precision: 10, scale: 2 }).notNull(),
  positionY: decimal('position_y', { precision: 10, scale: 2 }).notNull(),
  customIcon: varchar('custom_icon', { length: 255 }),
  customPorts: jsonb('custom_ports'),
  chassisModules: jsonb('chassis_modules'),
  properties: jsonb('properties'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  projectIdIdx: index('idx_td_project_id').on(table.projectId),
  templateIdIdx: index('idx_td_template_id').on(table.templateId),
}));

export const topologyConnections = pgTable('topology_connections', {
  connectionId: uuid('connection_id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => topologyProjects.projectId, { onDelete: 'cascade' }),
  sourceDeviceId: uuid('source_device_id').notNull().references(() => topologyDevices.deviceId, { onDelete: 'cascade' }),
  sourcePort: varchar('source_port', { length: 100 }).notNull(),
  targetDeviceId: uuid('target_device_id').notNull().references(() => topologyDevices.deviceId, { onDelete: 'cascade' }),
  targetPort: varchar('target_port', { length: 100 }).notNull(),
  wireType: topologyWireTypeEnum('wire_type').notNull(),
  wireColor: varchar('wire_color', { length: 20 }),
  label: varchar('label', { length: 255 }),
  pathPoints: jsonb('path_points'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  projectIdIdx: index('idx_tc_project_id').on(table.projectId),
  sourceDeviceIdx: index('idx_tc_source_device').on(table.sourceDeviceId),
  targetDeviceIdx: index('idx_tc_target_device').on(table.targetDeviceId),
  uniquePortConnection: unique('unique_tc_port_connection').on(table.sourceDeviceId, table.sourcePort),
}));

export const topologyCollaborationSessions = pgTable('topology_collaboration_sessions', {
  sessionId: uuid('session_id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => topologyProjects.projectId, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.uid, { onDelete: 'cascade' }),
  cursorX: decimal('cursor_x', { precision: 10, scale: 2 }),
  cursorY: decimal('cursor_y', { precision: 10, scale: 2 }),
  activeTool: varchar('active_tool', { length: 50 }),
  lastActivity: timestamp('last_activity').defaultNow().notNull(),
}, (table) => ({
  uniqueProjectUserSession: unique('unique_tcs_project_user_session').on(table.projectId, table.userId),
  projectIdIdx: index('idx_tcs_project_id').on(table.projectId),
  userIdIdx: index('idx_tcs_user_id').on(table.userId),
  lastActivityIdx: index('idx_tcs_last_activity').on(table.lastActivity),
}));

export const topologyActivityLog = pgTable('topology_activity_log', {
  id: serial('id').primaryKey(),
  projectId: uuid('project_id').notNull().references(() => topologyProjects.projectId, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.uid, { onDelete: 'cascade' }),
  actionType: topologyActionTypeEnum('action_type').notNull(),
  actionData: jsonb('action_data'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  projectIdIdx: index('idx_tal_project_id').on(table.projectId),
  userIdIdx: index('idx_tal_user_id').on(table.userId),
  actionTypeIdx: index('idx_tal_action_type').on(table.actionType),
  createdAtIdx: index('idx_tal_created_at').on(table.createdAt),
}));

// 5. Email Broadcast System
export const emailBroadcasts = pgTable('email_broadcasts', {
  id: serial('id').primaryKey(),
  subject: varchar('subject', { length: 500 }).notNull(),
  contentHtml: text('content_html'),
  contentPlain: text('content_plain'),
  recipients: jsonb('recipients'),
  recipientCount: integer('recipient_count').default(0),
  emailType: varchar('email_type', { length: 10 }).default('html'),
  status: broadcastStatusEnum('status').default('draft'),
  batchId: varchar('batch_id', { length: 50 }).unique(),
  createdBy: varchar('created_by', { length: 100 }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
  startedAt: timestamp('started_at'),
  completedAt: timestamp('completed_at'),
  sentCount: integer('sent_count').default(0),
  failedCount: integer('failed_count').default(0),
  errorMessage: text('error_message'),
}, (table) => ({
  statusIdx: index('idx_eb_status').on(table.status),
  createdByIdx: index('idx_eb_created_by').on(table.createdBy),
  createdAtIdx: index('idx_eb_created_at').on(table.createdAt),
  batchIdIdx: index('idx_eb_batch_id').on(table.batchId),
}));

export const emailBroadcastLogs = pgTable('email_broadcast_logs', {
  id: serial('id').primaryKey(),
  broadcastId: integer('broadcast_id').notNull().references(() => emailBroadcasts.id, { onDelete: 'cascade' }),
  batchId: varchar('batch_id', { length: 50 }),
  recipientEmail: varchar('recipient_email', { length: 255 }),
  recipientName: varchar('recipient_name', { length: 255 }),
  status: emailSendStatusEnum('status').default('pending'),
  errorMessage: text('error_message'),
  sentAt: timestamp('sent_at'),
  retryCount: integer('retry_count').default(0),
}, (table) => ({
  broadcastIdIdx: index('idx_ebl_broadcast_id').on(table.broadcastId),
  batchIdIdx: index('idx_ebl_batch_id').on(table.batchId),
  statusIdx: index('idx_ebl_status').on(table.status),
}));

// 6. Website Broadcast Banner (landing-page announcements)
export const siteBroadcasts = pgTable('site_broadcasts', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  information: text('information').notNull(),
  level: broadcastLevelEnum('level').notNull().default('warning'),
  // 'banner_only' = scrolling ticker only; 'auto_popup' = auto-open detail popup on page load
  displayMode: varchar('display_mode', { length: 20 }).notNull().default('banner_only'),
  dueDate: timestamp('due_date', { withTimezone: true }),
  active: boolean('active').notNull().default(true),
  createdBy: varchar('created_by', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  activeIdx: index('idx_sb_active').on(table.active),
  dueDateIdx: index('idx_sb_due_date').on(table.dueDate),
}));

export const broadcastTemplates = pgTable('broadcast_templates', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 150 }).notNull(),
  subject: varchar('subject', { length: 500 }).notNull(),
  contentHtml: text('content_html'),
  contentPlain: text('content_plain'),
  emailType: varchar('email_type', { length: 10 }).default('html'),
  variables: jsonb('variables'),
  createdBy: varchar('created_by', { length: 100 }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
  nameIdx: index('idx_bt_name').on(table.name),
  createdByIdx: index('idx_bt_created_by').on(table.createdBy),
}));
