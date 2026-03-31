import { Client } from 'ldapts';
import { db } from '../db/index';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';

// Environment logic
const LDAP_URL = process.env.LDAP_URL!;
const LDAP_BASE_DN = process.env.LDAP_BASE_DN!;
const LDAP_BIND_DN = process.env.LDAP_BIND_DN!;
const LDAP_BIND_PASSWORD = process.env.LDAP_BIND_PASSWORD!;

// ── ROLE HELPER ──
export const getRole = (dn: string) => {
    if (dn.includes('Staff')) {
        return 'Staff';
    } else if (dn.includes('Lecturer')) {
        return 'Lecturer';
    } else if (dn.includes('Student')) {
        return 'Student';
    } else {
        return 'Role Not Found';
    }
};

// ── MAIN AUTHENTICATION LOGIC ──
export const authenticateUser = async (username: string, password: string, ipAddress: string) => {
    let client: Client | undefined;
    
    try {
        client = new Client({ url: LDAP_URL });
        await client.bind(LDAP_BIND_DN, LDAP_BIND_PASSWORD);
        
        // Find user by SAMAccountName
        const searchResult = await client.search(LDAP_BASE_DN, {
            filter: `(sAMAccountName=${username})`,
            scope: 'sub',
            attributes: ['displayName', 'sAMAccountName', 'dn']
        });
        
        await client.unbind();
        client = undefined;
        
        if (searchResult.searchEntries.length === 0) {
            throw new Error('USER_NOT_FOUND');
        }
        
        const userData = searchResult.searchEntries[0];
        const userDN = userData.dn;
        const displayName = String(userData.displayName || '');
        const roleStr = getRole(userDN);

        // Bind with real credentials to verify password
        client = new Client({ url: LDAP_URL });
        await client.bind(userDN, password);
        await client.unbind();
        client = undefined;
        
        // UPSERT INTO POSTGRESQL (users table)
        let dbRole: 'USER' | 'STAFF' | 'ADMIN' = 'USER';
        if (roleStr === 'Staff' || roleStr === 'Lecturer') dbRole = 'STAFF';
        
        let firstname = displayName;
        let lastname = '';
        if (displayName.includes(' ')) {
            const parts = displayName.trim().split(/\s+/);
            firstname = parts[0];
            lastname = parts.slice(1).join(' ');
        }

        const dbUserList = await db.select().from(users).where(eq(users.username, username)).limit(1);
        let userResult;

        if (dbUserList.length > 0) {
            // Update existing
            const updateResult = await db.update(users)
                .set({
                    firstname,
                    lastname,
                    lastSeen: new Date(),
                    lastIp: ipAddress
                })
                .where(eq(users.username, username))
                .returning();
            userResult = updateResult[0];
        } else {
            // Insert new
            const insertResult = await db.insert(users)
                .values({
                    username,
                    password: 'LDAP_USER',
                    hash: 'LDAP_USER',
                    firstname,
                    lastname,
                    role: dbRole,
                    status: 'NORMAL',
                    lastSeen: new Date(),
                    lastIp: ipAddress
                }).returning();
            userResult = insertResult[0];
        }

        return {
            id: username,
            name: displayName,
            uid: userResult.uid,
            role: roleStr,
            dbRole: userResult.role,
            isAllowed: userResult.status === 'NORMAL'
        };
        
    } catch (e: any) {
        if (client) try { await client.unbind(); } catch {}
        if (e.message === 'USER_NOT_FOUND' || (e.name && e.name.includes('InvalidCredentials'))) {
            throw new Error('Invalid Username or Password');
        }
        throw e;
    }
};

// ── LDAP SEARCH LOGIC ──
export const searchADUsers = async (query: string): Promise<Array<{username: string, name: string}>> => {
    let client: Client | undefined;
    const results: Array<{username: string, name: string}> = [];
    if (!query || query.length < 2) return results;

    try {
        client = new Client({ url: LDAP_URL });
        await client.bind(LDAP_BIND_DN, LDAP_BIND_PASSWORD);
        
        // Escape special chars to prevent basic injection
        const safeQuery = query.replace(/[*\(\)\\]/g, ''); 
        
        const searchResult = await client.search(LDAP_BASE_DN, {
            filter: `(|(sAMAccountName=*${safeQuery}*)(displayName=*${safeQuery}*)(cn=*${safeQuery}*))`,
            scope: 'sub',
            attributes: ['sAMAccountName', 'displayName'],
            sizeLimit: 5
        });
        
        await client.unbind();
        
        for (const entry of searchResult.searchEntries) {
            if (entry.sAMAccountName) {
                results.push({
                    username: String(entry.sAMAccountName),
                    name: String(entry.displayName || '')
                });
            }
        }
    } catch (e) {
        if (client) try { await client.unbind(); } catch {}
        console.error(`AD Search Error for query '${query}':`, e);
    }
    return results;
};

export const getADUserDisplayName = async (username: string): Promise<string | null> => {
    let client: Client | undefined;
    try {
        client = new Client({ url: LDAP_URL });
        await client.bind(LDAP_BIND_DN, LDAP_BIND_PASSWORD);
        const searchResult = await client.search(LDAP_BASE_DN, {
            filter: `(sAMAccountName=${username})`,
            scope: 'sub',
            attributes: ['displayName']
        });
        await client.unbind();
        if (searchResult.searchEntries.length > 0) {
            return String(searchResult.searchEntries[0].displayName || '');
        }
    } catch (e) {
        if (client) try { await client.unbind(); } catch {}
        console.error(`AD Sync Error for ${username}:`, e);
    }
    return null;
};
