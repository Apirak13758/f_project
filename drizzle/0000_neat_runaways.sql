CREATE TYPE "public"."broadcast_level" AS ENUM('warning', 'danger');--> statement-breakpoint
CREATE TYPE "public"."broadcast_status" AS ENUM('draft', 'auto_draft', 'pending', 'processing', 'completed', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."email_batch_status" AS ENUM('pending', 'processing', 'completed', 'cancelled', 'failed');--> statement-breakpoint
CREATE TYPE "public"."email_log_level" AS ENUM('info', 'warning', 'error', 'debug');--> statement-breakpoint
CREATE TYPE "public"."email_send_status" AS ENUM('pending', 'sent', 'failed', 'bounced');--> statement-breakpoint
CREATE TYPE "public"."notification_status" AS ENUM('draft', 'pending', 'sent', 'failed');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('general', 'maintenance', 'urgent', 'system', 'network');--> statement-breakpoint
CREATE TYPE "public"."os_type" AS ENUM('Windows 10', 'Windows 11', 'Windows Server 2008', 'Windows Server 2012', 'Linux', 'Ubuntu');--> statement-breakpoint
CREATE TYPE "public"."queue_status" AS ENUM('waiting', 'processing', 'notified', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."request_status" AS ENUM('pending', 'approved', 'rejected', 'returned', 'overdue');--> statement-breakpoint
CREATE TYPE "public"."target_audience" AS ENUM('all_students', 'specific_group', 'individual');--> statement-breakpoint
CREATE TYPE "public"."topology_action_type" AS ENUM('device_add', 'device_remove', 'device_move', 'device_edit', 'connection_add', 'connection_remove', 'connection_edit', 'project_edit');--> statement-breakpoint
CREATE TYPE "public"."topology_category" AS ENUM('servers', 'storage', 'chassis', 'switches', 'routers', 'voice', 'accessories');--> statement-breakpoint
CREATE TYPE "public"."topology_permission" AS ENUM('view', 'edit', 'admin');--> statement-breakpoint
CREATE TYPE "public"."topology_wire_type" AS ENUM('lan', 'console', 'fiber_om1', 'fiber_om2', 'fiber_om3', 'fiber_om4', 'fiber_om5', 'fiber_sm');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('USER', 'LECTURER', 'DEVELOPER', 'SECURITY', 'STAFF', 'ITSUPPORT', 'ADMIN', 'SUPER_ADMIN');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('NORMAL', 'SUSPENDED', 'BANNED', 'NOLOGIN');--> statement-breakpoint
CREATE TABLE "borrow_queue" (
	"queue_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"borrow_request_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"status" "queue_status" DEFAULT 'waiting' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "borrow_requests" (
	"borrow_request_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"student_id" varchar(8) NOT NULL,
	"purpose" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"borrow_date" timestamp NOT NULL,
	"expected_return_date" timestamp NOT NULL,
	"actual_return_date" timestamp,
	"status" "request_status" DEFAULT 'pending' NOT NULL,
	"decision_date" timestamp,
	"decided_by" uuid,
	"admin_notes" text,
	"request_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "broadcast_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"title" varchar(255) NOT NULL,
	"information" text NOT NULL,
	"level" "broadcast_level" DEFAULT 'warning' NOT NULL,
	"created_by" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "domain_requests" (
	"domain_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"domain_name" varchar(32) NOT NULL,
	"purpose" text NOT NULL,
	"expected_return_date" timestamp NOT NULL,
	"document_path" text NOT NULL,
	"note" text NOT NULL,
	"status" "request_status" DEFAULT 'pending' NOT NULL,
	"request_date" timestamp DEFAULT now() NOT NULL,
	"decision_date" timestamp,
	"decided_by" uuid,
	"remarks" text
);
--> statement-breakpoint
CREATE TABLE "email_broadcast_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"broadcast_id" integer NOT NULL,
	"batch_id" varchar(50),
	"recipient_email" varchar(255),
	"recipient_name" varchar(255),
	"status" "email_send_status" DEFAULT 'pending',
	"error_message" text,
	"sent_at" timestamp,
	"retry_count" integer DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE "email_broadcasts" (
	"id" serial PRIMARY KEY NOT NULL,
	"subject" varchar(500) NOT NULL,
	"content_html" text,
	"content_plain" text,
	"recipients" jsonb,
	"recipient_count" integer DEFAULT 0,
	"email_type" varchar(10) DEFAULT 'html',
	"status" "broadcast_status" DEFAULT 'draft',
	"batch_id" varchar(50),
	"created_by" varchar(100),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	"started_at" timestamp,
	"completed_at" timestamp,
	"sent_count" integer DEFAULT 0,
	"failed_count" integer DEFAULT 0,
	"error_message" text,
	CONSTRAINT "email_broadcasts_batch_id_unique" UNIQUE("batch_id")
);
--> statement-breakpoint
CREATE TABLE "email_credential_batches" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_name" varchar(255) NOT NULL,
	"created_by" varchar(100) NOT NULL,
	"total_emails" integer DEFAULT 0 NOT NULL,
	"successful_emails" integer DEFAULT 0 NOT NULL,
	"failed_emails" integer DEFAULT 0 NOT NULL,
	"status" "email_batch_status" DEFAULT 'pending',
	"started_at" timestamp,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "email_credential_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" integer,
	"send_id" integer,
	"level" "email_log_level" DEFAULT 'info',
	"message" text NOT NULL,
	"context" jsonb,
	"ip_address" varchar(45),
	"user_agent" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "email_credential_sends" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" integer NOT NULL,
	"recipient_email" varchar(255) NOT NULL,
	"username" varchar(100) NOT NULL,
	"first_name" varchar(100),
	"last_name" varchar(100),
	"status" "email_send_status" DEFAULT 'pending',
	"error_message" text,
	"sent_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "email_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"subject" varchar(255) NOT NULL,
	"template_path" varchar(255) NOT NULL,
	"description" text,
	"variables" jsonb,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "email_templates_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "items" (
	"item_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_name" text NOT NULL,
	"description" text NOT NULL,
	"total_qty" bigint NOT NULL,
	"available_qty" bigint NOT NULL,
	"image_url" varchar(255) NOT NULL,
	"is_available" boolean NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_recipients" (
	"id" serial PRIMARY KEY NOT NULL,
	"notification_id" integer NOT NULL,
	"recipient_email" varchar(255) NOT NULL,
	"student_id" varchar(50),
	"student_name" varchar(200),
	"status" "email_send_status" DEFAULT 'pending',
	"sent_at" timestamp,
	"error_message" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "registry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_broadcasts" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"information" text NOT NULL,
	"level" "broadcast_level" DEFAULT 'warning' NOT NULL,
	"display_mode" varchar(20) DEFAULT 'banner_only' NOT NULL,
	"due_date" timestamp with time zone,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"message" text NOT NULL,
	"notification_type" "notification_type" DEFAULT 'general',
	"target_audience" "target_audience" DEFAULT 'all_students',
	"recipient_email" varchar(255),
	"recipient_group" varchar(100),
	"template_name" varchar(100) DEFAULT 'general-notification' NOT NULL,
	"status" "notification_status" DEFAULT 'draft',
	"variables" jsonb,
	"scheduled_at" timestamp,
	"sent_at" timestamp,
	"total_recipients" integer DEFAULT 0,
	"successful_sends" integer DEFAULT 0,
	"failed_sends" integer DEFAULT 0,
	"error_message" text,
	"created_by" varchar(100) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "topology_activity_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"action_type" "topology_action_type" NOT NULL,
	"action_data" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "topology_collaboration_sessions" (
	"session_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"cursor_x" numeric(10, 2),
	"cursor_y" numeric(10, 2),
	"active_tool" varchar(50),
	"last_activity" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "unique_tcs_project_user_session" UNIQUE("project_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "topology_connections" (
	"connection_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"source_device_id" uuid NOT NULL,
	"source_port" varchar(100) NOT NULL,
	"target_device_id" uuid NOT NULL,
	"target_port" varchar(100) NOT NULL,
	"wire_type" "topology_wire_type" NOT NULL,
	"wire_color" varchar(20),
	"label" varchar(255),
	"path_points" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "unique_tc_port_connection" UNIQUE("source_device_id","source_port")
);
--> statement-breakpoint
CREATE TABLE "topology_device_templates" (
	"template_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" "topology_category" NOT NULL,
	"name" varchar(255) NOT NULL,
	"model" varchar(255) NOT NULL,
	"manufacturer" varchar(100) NOT NULL,
	"default_icon" varchar(255),
	"ports_config" jsonb,
	"is_chassis" boolean DEFAULT false NOT NULL,
	"chassis_slots" integer,
	"compatible_modules" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "topology_devices" (
	"device_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"template_id" uuid NOT NULL,
	"device_name" varchar(255) NOT NULL,
	"hostname" varchar(255),
	"position_x" numeric(10, 2) NOT NULL,
	"position_y" numeric(10, 2) NOT NULL,
	"custom_icon" varchar(255),
	"custom_ports" jsonb,
	"chassis_modules" jsonb,
	"properties" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "topology_project_collaborators" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"permission" "topology_permission" DEFAULT 'view' NOT NULL,
	"invited_by" uuid NOT NULL,
	"invited_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "unique_tp_project_user" UNIQUE("project_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "topology_projects" (
	"project_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_name" varchar(255) NOT NULL,
	"description" text,
	"created_by" uuid NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"canvas_data" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"action" varchar(50) NOT NULL,
	"details" jsonb,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "users" (
	"uid" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" varchar(32) NOT NULL,
	"password" varchar(255) NOT NULL,
	"hash" varchar(255) NOT NULL,
	"firstname" text NOT NULL,
	"lastname" text NOT NULL,
	"role" "user_role" NOT NULL,
	"status" "user_status" DEFAULT 'NORMAL' NOT NULL,
	"lastseen" timestamp NOT NULL,
	"lastip" varchar(36),
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "users_sessions" (
	"session_id" varchar(255) PRIMARY KEY NOT NULL,
	"session_u_id" uuid NOT NULL,
	"session_created" timestamp NOT NULL,
	"session_last_connect" timestamp,
	"session_last_ip" varchar(45) NOT NULL,
	"session_expires" timestamp NOT NULL,
	"session_os" varchar(50) NOT NULL,
	"session_browser" varchar(50) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vm_offerings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"cpu_cores" integer NOT NULL,
	"ram_gb" integer NOT NULL,
	"disk_gb" integer NOT NULL,
	"total_instances" integer DEFAULT 0 NOT NULL,
	"available_instances" integer DEFAULT 20 NOT NULL,
	"updated_by" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vm_space_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"vm_offering_id" uuid NOT NULL,
	"os_type" "os_type" DEFAULT 'Ubuntu' NOT NULL,
	"purpose" text NOT NULL,
	"expected_return_date" timestamp NOT NULL,
	"status" "request_status" DEFAULT 'pending' NOT NULL,
	"request_date" timestamp DEFAULT now() NOT NULL,
	"decision_date" timestamp,
	"decided_by" uuid,
	"remarks" text
);
--> statement-breakpoint
ALTER TABLE "borrow_queue" ADD CONSTRAINT "borrow_queue_borrow_request_id_borrow_requests_borrow_request_id_fk" FOREIGN KEY ("borrow_request_id") REFERENCES "public"."borrow_requests"("borrow_request_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrow_queue" ADD CONSTRAINT "borrow_queue_user_id_users_uid_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("uid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrow_queue" ADD CONSTRAINT "borrow_queue_item_id_items_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("item_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrow_requests" ADD CONSTRAINT "borrow_requests_user_id_users_uid_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "borrow_requests" ADD CONSTRAINT "borrow_requests_item_id_items_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("item_id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "borrow_requests" ADD CONSTRAINT "borrow_requests_decided_by_users_uid_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("uid") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "domain_requests" ADD CONSTRAINT "domain_requests_user_id_users_uid_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "domain_requests" ADD CONSTRAINT "domain_requests_decided_by_users_uid_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("uid") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "email_broadcast_logs" ADD CONSTRAINT "email_broadcast_logs_broadcast_id_email_broadcasts_id_fk" FOREIGN KEY ("broadcast_id") REFERENCES "public"."email_broadcasts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_credential_logs" ADD CONSTRAINT "email_credential_logs_batch_id_email_credential_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."email_credential_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_credential_logs" ADD CONSTRAINT "email_credential_logs_send_id_email_credential_sends_id_fk" FOREIGN KEY ("send_id") REFERENCES "public"."email_credential_sends"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_credential_sends" ADD CONSTRAINT "email_credential_sends_batch_id_email_credential_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."email_credential_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_notification_id_student_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."student_notifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_activity_log" ADD CONSTRAINT "topology_activity_log_project_id_topology_projects_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."topology_projects"("project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_activity_log" ADD CONSTRAINT "topology_activity_log_user_id_users_uid_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_collaboration_sessions" ADD CONSTRAINT "topology_collaboration_sessions_project_id_topology_projects_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."topology_projects"("project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_collaboration_sessions" ADD CONSTRAINT "topology_collaboration_sessions_user_id_users_uid_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_connections" ADD CONSTRAINT "topology_connections_project_id_topology_projects_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."topology_projects"("project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_connections" ADD CONSTRAINT "topology_connections_source_device_id_topology_devices_device_id_fk" FOREIGN KEY ("source_device_id") REFERENCES "public"."topology_devices"("device_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_connections" ADD CONSTRAINT "topology_connections_target_device_id_topology_devices_device_id_fk" FOREIGN KEY ("target_device_id") REFERENCES "public"."topology_devices"("device_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_devices" ADD CONSTRAINT "topology_devices_project_id_topology_projects_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."topology_projects"("project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_devices" ADD CONSTRAINT "topology_devices_template_id_topology_device_templates_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."topology_device_templates"("template_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_project_collaborators" ADD CONSTRAINT "topology_project_collaborators_project_id_topology_projects_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."topology_projects"("project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_project_collaborators" ADD CONSTRAINT "topology_project_collaborators_user_id_users_uid_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_project_collaborators" ADD CONSTRAINT "topology_project_collaborators_invited_by_users_uid_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topology_projects" ADD CONSTRAINT "topology_projects_created_by_users_uid_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "user_logs" ADD CONSTRAINT "user_logs_user_id_users_uid_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("uid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users_sessions" ADD CONSTRAINT "users_sessions_session_u_id_users_uid_fk" FOREIGN KEY ("session_u_id") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "vm_offerings" ADD CONSTRAINT "vm_offerings_updated_by_users_uid_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("uid") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "vm_space_requests" ADD CONSTRAINT "vm_space_requests_user_id_users_uid_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "vm_space_requests" ADD CONSTRAINT "vm_space_requests_vm_offering_id_vm_offerings_id_fk" FOREIGN KEY ("vm_offering_id") REFERENCES "public"."vm_offerings"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "vm_space_requests" ADD CONSTRAINT "vm_space_requests_decided_by_users_uid_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("uid") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "idx_borrow_user_id" ON "borrow_requests" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_borrow_item_id" ON "borrow_requests" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "idx_borrow_decided_by" ON "borrow_requests" USING btree ("decided_by");--> statement-breakpoint
CREATE INDEX "idx_bt_name" ON "broadcast_templates" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_domain_user_id" ON "domain_requests" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_domain_decided_by" ON "domain_requests" USING btree ("decided_by");--> statement-breakpoint
CREATE INDEX "idx_ebl_broadcast_id" ON "email_broadcast_logs" USING btree ("broadcast_id");--> statement-breakpoint
CREATE INDEX "idx_ebl_batch_id" ON "email_broadcast_logs" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "idx_ebl_status" ON "email_broadcast_logs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_eb_status" ON "email_broadcasts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_eb_created_by" ON "email_broadcasts" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "idx_eb_created_at" ON "email_broadcasts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_eb_batch_id" ON "email_broadcasts" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "idx_ecb_created_by" ON "email_credential_batches" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "idx_ecb_status" ON "email_credential_batches" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_ecb_created_at" ON "email_credential_batches" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_ecl_batch_id" ON "email_credential_logs" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "idx_ecl_level" ON "email_credential_logs" USING btree ("level");--> statement-breakpoint
CREATE INDEX "idx_ecl_created_at" ON "email_credential_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_ecs_batch_id" ON "email_credential_sends" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "idx_ecs_recipient_email" ON "email_credential_sends" USING btree ("recipient_email");--> statement-breakpoint
CREATE INDEX "idx_ecs_username" ON "email_credential_sends" USING btree ("username");--> statement-breakpoint
CREATE INDEX "idx_ecs_status" ON "email_credential_sends" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_ecs_sent_at" ON "email_credential_sends" USING btree ("sent_at");--> statement-breakpoint
CREATE INDEX "idx_email_templates_name" ON "email_templates" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_email_templates_is_active" ON "email_templates" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_nr_notification_id" ON "notification_recipients" USING btree ("notification_id");--> statement-breakpoint
CREATE INDEX "idx_nr_recipient_email" ON "notification_recipients" USING btree ("recipient_email");--> statement-breakpoint
CREATE INDEX "idx_nr_status" ON "notification_recipients" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_sb_active" ON "site_broadcasts" USING btree ("active");--> statement-breakpoint
CREATE INDEX "idx_sb_due_date" ON "site_broadcasts" USING btree ("due_date");--> statement-breakpoint
CREATE INDEX "idx_sn_notification_type" ON "student_notifications" USING btree ("notification_type");--> statement-breakpoint
CREATE INDEX "idx_sn_target_audience" ON "student_notifications" USING btree ("target_audience");--> statement-breakpoint
CREATE INDEX "idx_sn_recipient_email" ON "student_notifications" USING btree ("recipient_email");--> statement-breakpoint
CREATE INDEX "idx_sn_status" ON "student_notifications" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_sn_scheduled_at" ON "student_notifications" USING btree ("scheduled_at");--> statement-breakpoint
CREATE INDEX "idx_sn_created_at" ON "student_notifications" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_tal_project_id" ON "topology_activity_log" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_tal_user_id" ON "topology_activity_log" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_tal_action_type" ON "topology_activity_log" USING btree ("action_type");--> statement-breakpoint
CREATE INDEX "idx_tal_created_at" ON "topology_activity_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_tcs_project_id" ON "topology_collaboration_sessions" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_tcs_user_id" ON "topology_collaboration_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_tcs_last_activity" ON "topology_collaboration_sessions" USING btree ("last_activity");--> statement-breakpoint
CREATE INDEX "idx_tc_project_id" ON "topology_connections" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_tc_source_device" ON "topology_connections" USING btree ("source_device_id");--> statement-breakpoint
CREATE INDEX "idx_tc_target_device" ON "topology_connections" USING btree ("target_device_id");--> statement-breakpoint
CREATE INDEX "idx_tdt_category" ON "topology_device_templates" USING btree ("category");--> statement-breakpoint
CREATE INDEX "idx_tdt_manufacturer" ON "topology_device_templates" USING btree ("manufacturer");--> statement-breakpoint
CREATE INDEX "idx_td_project_id" ON "topology_devices" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_td_template_id" ON "topology_devices" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "idx_tpc_project_id" ON "topology_project_collaborators" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_tpc_user_id" ON "topology_project_collaborators" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_tp_created_by" ON "topology_projects" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "idx_tp_is_public" ON "topology_projects" USING btree ("is_public");--> statement-breakpoint
CREATE INDEX "idx_user_logs_user_id" ON "user_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_user_logs_action" ON "user_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "idx_user_logs_created_at" ON "user_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_users_username" ON "users" USING btree ("username");--> statement-breakpoint
CREATE INDEX "idx_sessions_user_id" ON "users_sessions" USING btree ("session_u_id");--> statement-breakpoint
CREATE INDEX "idx_vmo_updated_by" ON "vm_offerings" USING btree ("updated_by");--> statement-breakpoint
CREATE INDEX "idx_vmsr_user_id" ON "vm_space_requests" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_vmsr_vm_offering_id" ON "vm_space_requests" USING btree ("vm_offering_id");--> statement-breakpoint
CREATE INDEX "idx_vmsr_decided_by" ON "vm_space_requests" USING btree ("decided_by");--> statement-breakpoint
CREATE INDEX "idx_vmsr_status" ON "vm_space_requests" USING btree ("status");