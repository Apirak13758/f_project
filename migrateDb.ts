import mysql from 'mysql2/promise';
import postgres from 'postgres';

const MYSQL_URL = 'mysql://itsupprothub:!@%23ItSupportHub4826@localhost:3306/itsupprothub';
const PG_URL = 'postgresql://postgres:postgres@localhost:5432/itsupporthub_new';

function mapType(mysqlType: string) {
    const type = mysqlType.toLowerCase();
    if (type.includes('int')) return 'INTEGER';
    if (type.includes('varchar') || type.includes('text') || type.includes('char')) return 'TEXT';
    if (type.includes('datetime') || type.includes('timestamp')) return 'TIMESTAMP';
    if (type.includes('date')) return 'DATE';
    if (type.includes('boolean') || type.includes('tinyint(1)')) return 'BOOLEAN';
    if (type.includes('decimal') || type.includes('float') || type.includes('double')) return 'NUMERIC';
    if (type.includes('longblob') || type.includes('blob')) return 'BYTEA';
    if (type.includes('enum')) return 'TEXT';
    return 'TEXT';
}

async function run() {
    console.log('Connecting to MySQL...');
    const my = await mysql.createConnection({
        host: 'localhost',
        port: 3306,
        user: 'itsupprothub',
        password: '!@#ItSupportHub4826',
        database: 'itsupprothub'
    });

    console.log('Connecting to Postgres...');
    const pg = postgres(PG_URL);

    // Get tables
    const [tablesRow] = await my.query('SHOW TABLES');
    const tables = (tablesRow as any[]).map(t => Object.values(t)[0] as string);

    for (const table of tables) {
        console.log(`\nMigrating table: ${table}`);
        
        // 1. Get Columns
        const [columnsRow] = await my.query(`SHOW COLUMNS FROM \`${table}\``);
        const columns = columnsRow as any[];
        
        // 2. Build CREATE TABLE statement
        let createSql = `CREATE TABLE IF NOT EXISTS "${table}" (\n`;
        const colDefs = columns.map(c => {
            const isPk = c.Key === 'PRI';
            const isAutoIncrement = c.Extra.includes('auto_increment');
            let pgType = mapType(c.Type);
            if (isAutoIncrement) pgType = 'SERIAL';
            
            return `  "${c.Field}" ${pgType} ${isPk ? 'PRIMARY KEY' : ''}`;
        });
        createSql += colDefs.join(',\n') + '\n);';
        
        console.log('  -> Creating table structure...');
        try {
            await pg.unsafe(createSql);
        } catch(e: any) {
            console.error('Error creating table:', e.message);
            continue;
        }

        // 3. Migrate Data
        console.log('  -> Fetching data...');
        const [data] = await my.query(`SELECT * FROM \`${table}\``);
        const rows = data as any[];
        
        if (rows.length > 0) {
            console.log(`  -> Inserting ${rows.length} rows...`);
            // Format for Postgres insert
            for (const row of rows) {
                const keys = Object.keys(row).map(k => `"${k}"`);
                const values = Object.values(row);
                
                try {
                    await pg`INSERT INTO ${pg(table)} ${pg(row)} ON CONFLICT DO NOTHING`;
                } catch (e: any) {
                    // Try alternate insert if ON CONFLICT fails due to no PK
                    try {
                        await pg`INSERT INTO ${pg(table)} ${pg(row)}`;
                    } catch (err: any) {
                        console.error('     Insert error:', err.message);
                    }
                }
            }
        } else {
            console.log('  -> Table is empty, skipping insert.');
        }
    }

    console.log('\nMigration complete.');
    await my.end();
    await pg.end();
}

run().catch(console.error);
