import { getServerById, withLdapClient } from '../../../services/ldap.service';
import type { KmitlRegStudentsQuery, KmitlRegRegistrarQuery, KmitlRegGradeQuery } from './model';

const GRADE_POINTS: Record<string, number> = {
  'A': 4, 'B+': 3.5, 'B': 3, 'C+': 2.5, 'C': 2, 'D+': 1.5, 'D': 1, 'F': 0
};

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

  static computeGrades(raw: any): { gps: number | null; gpa: number | null } {
    if (!raw || typeof raw !== 'object') return { gps: null, gpa: null };
    const sems: any[] = Array.isArray(raw) ? raw : (Object.values(raw)[0] as any[] ?? []);
    let runWS = 0, runCr = 0, lastGPS: number | null = null;
    for (const sem of sems) {
      const graded = (sem.subject ?? []).filter((x: any) => x.grade in GRADE_POINTS);
      const ws = graded.reduce((s: number, x: any) => s + (parseInt(x.credit) || 0) * GRADE_POINTS[x.grade], 0);
      const cr = graded.reduce((s: number, x: any) => s + (parseInt(x.credit) || 0), 0);
      runWS += ws; runCr += cr;
      if (cr > 0) lastGPS = ws / cr;
    }
    return { gps: lastGPS, gpa: runCr > 0 ? runWS / runCr : null };
  }

  static streamAllGrades(params: KmitlRegRegistrarQuery): ReadableStream {
    const baseUri     = process.env.REG_KMITL_API_URI!;
    const apiKey      = process.env.REG_KMITL_API_KEY!;
    const concurrency = parseInt(process.env.GRADE_CONCURRENCY ?? '5');
    const delayMs     = parseInt(process.env.GRADE_DELAY_MS    ?? '50');
    const enc         = new TextEncoder();
    const sse         = (data: object) => enc.encode(`data: ${JSON.stringify(data)}\n\n`);
    const sleep       = (ms: number) => new Promise(r => setTimeout(r, ms));

    let cancelled = false;

    return new ReadableStream({
      async start(controller) {
        try {
          const listUrl = `${baseUri}information-technology/?function=get-student-info&level_id=${params.level_id}&admis_year=${params.admis_year}`;
          const listRes = await fetch(listUrl, { headers: { 'Api-Key': apiKey } });
          if (!listRes.ok) throw new Error(`KMITL API error ${listRes.status}`);
          const listData = await listRes.json();
          const students: any[] = Array.isArray(listData) ? listData : (listData.data ?? []);

          controller.enqueue(sse({ type: 'init', total: students.length }));

          let index = 0;
          async function worker() {
            while (index < students.length && !cancelled) {
              const s = students[index++];
              const gradeUrl = `${baseUri}information-technology/?function=get-student-regis-and-grade&level_id=${params.level_id}&student_id=${encodeURIComponent(s.student_id)}`;
              try {
                const gr = await fetch(gradeUrl, { headers: { 'Api-Key': apiKey } });
                if (gr.ok) {
                  const gradeData = await gr.json();
                  const computed  = KmitlRegService.computeGrades(gradeData);
                  controller.enqueue(sse({ type: 'grade', student_id: s.student_id, gps: computed.gps, gpa: computed.gpa, success: true }));
                } else {
                  controller.enqueue(sse({ type: 'grade', student_id: s.student_id, success: false }));
                }
              } catch {
                controller.enqueue(sse({ type: 'grade', student_id: s.student_id, success: false }));
              }
              if (delayMs > 0) await sleep(delayMs);
            }
          }

          await Promise.all(Array.from({ length: concurrency }, worker));
          if (!cancelled) controller.enqueue(sse({ type: 'done' }));
        } catch (err) {
          if (!cancelled) controller.enqueue(sse({ type: 'error', message: String(err) }));
        } finally {
          controller.close();
        }
      },
      cancel() {
        cancelled = true;
      }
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

  private static async fetchTeachTableForSemester(
    subject_id: string, year: string, semester: string
  ): Promise<any[] | null> {
    try {
      const isGenEd = subject_id.startsWith('90');
      const url = new URL('https://regis.reg.kmitl.ac.th/api/');
      url.searchParams.set('function',              'get-teach-table-show');
      url.searchParams.set('mode',                  'by_subject_id');
      url.searchParams.set('selected_year',         year);
      url.searchParams.set('selected_semester',     semester);
      url.searchParams.set('selected_faculty',      '07');
      url.searchParams.set('selected_department',   '01');
      url.searchParams.set('search_all_faculty',    'false');
      url.searchParams.set('search_all_department', isGenEd ? 'true' : 'false');
      url.searchParams.set('search_all_curriculum', 'true');
      url.searchParams.set('search_all_class_year', 'true');
      url.searchParams.set('selected_subject_id',   subject_id);
      const res = await fetch(url.toString());
      if (!res.ok) return null;
      const json = await res.json();
      const data: any[] = (json[0]?.teachtable ?? []).flatMap((t: any) => t.data ?? []);
      return data.length > 0 ? data : null;
    } catch {
      return null;
    }
  }

  private static async fetchOneTeachTable(
    subject_id: string, year: string, semester: string
  ): Promise<{ key: string; data: any[] | null }> {
    const key = `${subject_id}-${year}-${semester}`;
    if (semester === '0') {
      // Summer has no teach-table data — try semesters 1, 2, 3 in order
      for (const s of ['1', '2', '3']) {
        const data = await KmitlRegService.fetchTeachTableForSemester(subject_id, year, s);
        if (data) return { key, data };
      }
      return { key, data: null };
    }
    const data = await KmitlRegService.fetchTeachTableForSemester(subject_id, year, semester);
    return { key, data };
  }

  static async batchGetTeachTable(
    subjects: { subject_id: string; year: string; semester: string }[]
  ): Promise<Record<string, any[] | null>> {
    const results = await Promise.all(
      subjects.map(s => KmitlRegService.fetchOneTeachTable(s.subject_id, s.year, s.semester))
    );
    return Object.fromEntries(results.map(r => [r.key, r.data]));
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
