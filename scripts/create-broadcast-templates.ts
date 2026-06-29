// One-off: create the broadcast_templates table (safe IF NOT EXISTS).
// Run with: bun run scripts/create-broadcast-templates.ts
import postgres from 'postgres';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');

const sql = postgres(url);

await sql.unsafe(`
  CREATE TABLE IF NOT EXISTS broadcast_templates (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    subject VARCHAR(500) NOT NULL,
    content_html TEXT,
    content_plain TEXT,
    email_type VARCHAR(10) DEFAULT 'html',
    variables JSONB,
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  );
`);
await sql.unsafe(`CREATE INDEX IF NOT EXISTS idx_bt_name ON broadcast_templates (name);`);
await sql.unsafe(`CREATE INDEX IF NOT EXISTS idx_bt_created_by ON broadcast_templates (created_by);`);

const [{ count }] = await sql`SELECT COUNT(*)::int AS count FROM broadcast_templates`;
console.log(`broadcast_templates ready (rows: ${count})`);
await sql.end();
