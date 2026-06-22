import { getServerById, withLdapClient } from '../../../services/ldap.service';
import type { KmitlRegStudentsQuery, KmitlRegRegistrarQuery, KmitlRegGradeQuery } from './model';

type Student = {
  studentId: string;
  name:      string;
  group:     string;
  status:    'active' | 'inactive';
};

type StudentDetail = Student & {
  givenName:   string;
  sn:          string;
  mail:        string;
  dn:          string;
  isLocked:    boolean;
  badPwdCount: number;
  lastLogon:   string;
  pwdLastSet:  string;
};

export abstract class KmitlRegService {
  static async getStudents(params: KmitlRegStudentsQuery) {
    const server = getServerById('itkmitl');
    if (!server) throw new Error('itkmitl server not configured');

    const page     = params.page     ?? 1;
    const pageSize = params.pageSize ?? 25;
    const search   = params.search   ?? '';
    const group    = params.group    ?? '';
    const status   = params.status   ?? '';

    return withLdapClient(server, async (client) => {
      // Search full tree — filter by DN containing 'Student' after results come back.
      // Mirrors auth.ts getRole() which uses dn.includes('Student').
      const result = await client.search(server.baseDn, {
        scope: 'sub',
        filter: '(&(objectClass=user)(objectCategory=person)(sAMAccountName=*))',
        attributes: ['sAMAccountName', 'displayName', 'cn', 'userAccountControl', 'dn'],
        paged: { pageSize: 2000 }
      });

      let students: Student[] = result.searchEntries
        .filter(e => (e.dn || '').toLowerCase().includes('student'))
        .map(e => {
          const uac = parseInt(String(e.userAccountControl || '512'));
          const isDisabled = !!(uac & 2);
          const dn = e.dn || '';
          const ouMatch = dn.match(/CN=[^,]+,OU=([^,]+)/i);
          return {
            studentId: String(e.sAMAccountName || ''),
            name:      String(e.displayName || e.cn || ''),
            group:     ouMatch ? ouMatch[1] : '',
            status:    isDisabled ? 'inactive' : 'active',
          };
        });

      if (search) {
        const q = search.toLowerCase();
        students = students.filter(s =>
          s.studentId.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
        );
      }
      if (group)  students = students.filter(s => s.group === group);
      if (status) students = students.filter(s => s.status === status);

      const total = students.length;
      const start = (page - 1) * pageSize;
      return {
        students: students.slice(start, start + pageSize),
        pagination: {
          currentPage: page,
          totalPages:  Math.max(1, Math.ceil(total / pageSize)),
          totalCount:  total,
          pageSize,
        }
      };
    });
  }

  static async getStudentGrades(params: KmitlRegGradeQuery) {
    const baseUri = process.env.REG_KMITL_API_URI!;
    const apiKey  = process.env.REG_KMITL_API_KEY!;
    const url = `${baseUri}information-technology/?function=get-student-regis-and-grade&level_id=${params.level_id}&student_id=${encodeURIComponent(params.student_id)}`;
    const res = await fetch(url, { headers: { 'Api-Key': apiKey } });
    if (!res.ok) throw new Error(`KMITL Registrar API error ${res.status}`);
    const data = await res.json();
    return { data };
  }

  static async getRegistrarStudents(params: KmitlRegRegistrarQuery) {
    const baseUri = process.env.REG_KMITL_API_URI!;
    const apiKey  = process.env.REG_KMITL_API_KEY!;
    const url = `${baseUri}information-technology/?function=get-student-info&level_id=${params.level_id}&admis_year=${params.admis_year}`;
    const res = await fetch(url, { headers: { 'Api-Key': apiKey } });
    if (!res.ok) throw new Error(`KMITL Registrar API error ${res.status}`);
    const data = await res.json();
    return { students: Array.isArray(data) ? data : (data.data ?? []) };
  }

  static async getStudent(studentId: string): Promise<StudentDetail | null> {
    const server = getServerById('itkmitl');
    if (!server) throw new Error('itkmitl server not configured');

    return withLdapClient(server, async (client) => {
      const safe = studentId.replace(/[*\(\)\\]/g, '');
      const result = await client.search(server.baseDn, {
        scope: 'sub',
        filter: `(&(objectClass=user)(objectCategory=person)(sAMAccountName=${safe}))`,
        attributes: [
          'sAMAccountName', 'displayName', 'cn', 'givenName', 'sn',
          'mail', 'userAccountControl', 'dn', 'lastLogon', 'pwdLastSet',
          'lockoutTime', 'accountExpires', 'badPwdCount'
        ],
      });

      const e = result.searchEntries.find(x =>
        (x.dn || '').toLowerCase().includes('student')
      );
      if (!e) return null;

      const uac = parseInt(String(e.userAccountControl || '512'));
      const dn = e.dn || '';
      const ouMatch = dn.match(/CN=[^,]+,OU=([^,]+)/i);

      return {
        studentId:   String(e.sAMAccountName || ''),
        name:        String(e.displayName || e.cn || ''),
        givenName:   String(e.givenName || ''),
        sn:          String(e.sn || ''),
        mail:        String(e.mail || ''),
        dn,
        group:       ouMatch ? ouMatch[1] : '',
        status:      !!(uac & 2) ? 'inactive' : 'active',
        isLocked:    String(e.lockoutTime || '0') !== '0',
        badPwdCount: parseInt(String(e.badPwdCount || '0')),
        lastLogon:   String(e.lastLogon || '0'),
        pwdLastSet:  String(e.pwdLastSet || '0'),
      };
    });
  }
}
