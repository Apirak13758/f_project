// Branded HTML email for delivering student login credentials.
// Ported from the legacy PHP template (student-credentials.html).

export interface CredentialEmailVars {
  fullName: string;
  studentId: string;
  password: string;
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const TEMPLATE = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ข้อมูลการเข้าสู่ระบบ IT@KMITL</title>
  <style>
    body, table, td, p, a, li, blockquote { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; }
    body { margin: 0 !important; padding: 0 !important; background-color: #f0f4f8; font-family: 'Noto Sans Thai', Arial, sans-serif; }
    .email-container { max-width: 600px; margin: 0 auto; background-color: #ffffff; }
    .header-bg { background: linear-gradient(135deg, #005daa 0%, #004c8c 100%); background-color: #005daa; }
    .content-padding { padding: 30px; }
    .text-center { text-align: center; }
    .kmitl-blue { color: #005daa; }
    .gray-text { color: #374151; }
    .small-text { font-size: 12px; color: #4b5563; }
    .credential-box { background-color: #f9fafb; border: 2px solid #e5e7eb; border-radius: 8px; padding: 20px; margin: 16px 0; }
    .credential-item { background-color: #ffffff; border: 1px solid #e5e7eb; border-left: 4px solid #005daa; border-radius: 6px; padding: 16px; margin: 12px 0; }
    .credential-label { font-size: 12px; font-weight: 600; color: #005daa; text-transform: uppercase; margin-bottom: 8px; }
    .credential-value { font-family: 'Courier New', Consolas, monospace; font-size: 16px; font-weight: 600; background-color: #f3f4f6; padding: 10px 12px; border: 1px solid #e5e7eb; border-radius: 4px; word-break: break-all; }
    .alert-box { background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); background-color: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; padding: 24px; margin: 32px 0; border-left: 4px solid #f59e0b; }
    .alert-title { font-weight: 700; color: #92400e; margin-bottom: 16px; font-size: 16px; }
    .alert-text { color: #92400e; font-size: 14px; line-height: 1.6; margin-bottom: 0; }
    .service-card { background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 6px; padding: 16px; margin: 12px 0; }
    .service-title { font-weight: 600; color: #005daa; font-size: 16px; margin-bottom: 8px; }
    .service-description { color: #374151; font-size: 14px; line-height: 1.5; }
    .action-box { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); background-color: #eff6ff; border: 1px solid #3b82f6; border-radius: 8px; padding: 20px; margin: 20px 0; }
    .btn-primary { display: inline-block; background-color: #005daa; color: #ffffff !important; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 16px; }
    .support-box { background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%); background-color: #f0fdf4; border: 1px solid #10b981; border-radius: 8px; padding: 24px; margin: 32px 0; border-left: 4px solid #10b981; }
    .support-title { font-weight: 700; color: #15803d; margin-bottom: 16px; font-size: 16px; }
    .support-text { color: #15803d; font-size: 14px; line-height: 1.6; margin-bottom: 0; }
    .footer-bg { background-color: #f9fafb; border-top: 1px solid #e5e7eb; }
    @media only screen and (max-width: 480px) {
      .content-padding { padding: 20px !important; }
      .email-container { width: 100% !important; }
    }
  </style>
</head>
<body>
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
    <tr>
      <td style="padding: 20px 0; background-color: #f0f4f8;">
        <table class="email-container" role="presentation" cellspacing="0" cellpadding="0" border="0"
          style="margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.1);">
          <tr>
            <td class="header-bg" style="padding: 40px 30px; text-align: center; color: #ffffff;">
              <img src="https://ihost.it.kmitl.ac.th/~it65070159/resource/itlogo.png" alt="IT@KMITL Logo"
                style="width: 160px; height: auto; margin-bottom: 16px;" onerror="this.style.display='none';">
              <h1 style="margin: 0 0 8px 0; font-size: 26px; font-weight: 600;">ข้อมูลการเข้าสู่ระบบ</h1>
              <p style="margin: 0; font-size: 16px; opacity: 0.9;">IT@KMITL Student Account Credentials</p>
            </td>
          </tr>
          <tr>
            <td class="content-padding">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                <tr><td class="text-center" style="padding-bottom: 20px;">
                  <h2 class="kmitl-blue" style="margin: 0; font-size: 22px; font-weight: 600;">{{GREETING}}</h2>
                </td></tr>
              </table>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                <tr><td class="text-center gray-text" style="padding-bottom: 24px; font-size: 16px; line-height: 1.6;">
                  ยินดีต้อนรับสู่ระบบสารสนเทศของคณะเทคโนโลยีสารสนเทศ<br>
                  กรุณาเก็บรักษาข้อมูลการเข้าสู่ระบบนี้ไว้อย่างปลอดภัย
                </td></tr>
              </table>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                <tr><td class="credential-box">
                  <h3 class="text-center kmitl-blue" style="margin: 0 0 20px 0; font-size: 18px; font-weight: 600;">ข้อมูลการเข้าสู่ระบบ</h3>
                  <div class="credential-item">
                    <div class="credential-label">รหัสนักศึกษา (Username)</div>
                    <div class="credential-value">{{STUDENT_ID}}</div>
                  </div>
                  <div class="credential-item">
                    <div class="credential-label">รหัสผ่าน (Password)</div>
                    <div class="credential-value">{{PASSWORD}}</div>
                  </div>
                </td></tr>
              </table>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin-top: 24px;">
                <tr><td class="alert-box">
                  <div class="alert-title">⚠️ ข้อปฏิบัติด้านความปลอดภัย</div>
                  <div class="alert-text">
                    กรุณาเก็บรักษาข้อมูลนี้เป็นความลับและไม่เปิดเผยแก่บุคคลอื่น<br><br>
                    ขอแนะนำให้เปลี่ยนรหัสผ่านหลังจากเข้าสู่ระบบครั้งแรก เพื่อความปลอดภัยของบัญชีผู้ใช้
                  </div>
                </td></tr>
              </table>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                <tr><td>
                  <h3 class="kmitl-blue" style="margin: 24px 0 16px 0; font-size: 18px; font-weight: 600;">บริการที่สามารถใช้งานได้</h3>
                  <div class="service-card"><div class="service-title">📚 Onlearn</div><div class="service-description">ระบบการเรียนการสอนออนไลน์ สำหรับการเรียน การส่งงาน</div></div>
                  <div class="service-card"><div class="service-title">💻 eJudge / iJudge</div><div class="service-description">ระบบตรวจสอบและประเมินผลโค้ดโปรแกรม สำหรับการส่งงานเขียนโปรแกรม</div></div>
                  <div class="service-card"><div class="service-title">🖨️ บริการพิมพ์</div><div class="service-description">บริการพิมพ์เอกสาร จำนวน 100 แผ่นต่อภาคการศึกษา ผ่านเครื่องพิมพ์ในคณะ</div></div>
                  <div class="service-card"><div class="service-title">🌐 เครือข่ายและอินเทอร์เน็ต</div><div class="service-description">บริการเครือข่ายไร้สาย สำหรับนักศึกษา (SSID: ITFORGE_UFO)</div></div>
                </td></tr>
              </table>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                <tr><td class="action-box text-center">
                  <h3 class="kmitl-blue" style="margin: 0 0 12px 0; font-size: 18px; font-weight: 600;">การเปลี่ยนรหัสผ่าน</h3>
                  <p class="gray-text" style="margin: 0 0 16px 0; line-height: 1.6;">
                    เพื่อความปลอดภัยของบัญชีผู้ใช้ ขอแนะนำให้เปลี่ยนรหัสผ่านเป็นรหัสส่วนตัว<br>
                    ที่มีความซับซ้อนและความปลอดภัยสูง
                  </p>
                  <a href="https://identity.it.kmitl.ac.th/" class="btn-primary" target="_blank">เข้าสู่ระบบจัดการบัญชีผู้ใช้</a>
                </td></tr>
              </table>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin-top: 24px;">
                <tr><td class="support-box">
                  <div class="support-title">❓ ติดต่อขอความช่วยเหลือ</div>
                  <div class="support-text">
                    หากพบปัญหาในการใช้งานระบบ กรุณาติดต่อศูนย์ช่วยเหลือด้านเทคโนโลยีสารสนเทศ<br><br>
                    <strong>📍 สถานที่:</strong> อาคารเทคโนโลยีสารสนเทศ ชั้น 3<br>
                    <strong>📞 โทรศัพท์:</strong> +66 (0) 2723 4900 หรือ +66 (0) 2723 4910<br>
                    <strong>📧 อีเมล:</strong> supporthub@it.kmitl.ac.th<br><br>
                    ทีมงานพร้อมให้บริการในวันและเวลาราชการ
                  </div>
                </td></tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="footer-bg text-center" style="padding: 24px;">
              <div style="font-size: 18px; font-weight: 600; color: #005daa; margin-bottom: 8px;">IT@KMITL</div>
              <div class="kmitl-blue" style="font-weight: 600; margin-bottom: 4px;">คณะเทคโนโลยีสารสนเทศ</div>
              <div class="small-text" style="margin-bottom: 8px;">สถาบันเทคโนโลยีพระจอมเกล้าเจ้าคุณทหารลาดกระบัง</div>
              <div class="small-text" style="line-height: 1.4;">
                นี่เป็นข้อความอัตโนมัติจากระบบ IT@KMITL<br>
                กรุณาอย่าตอบกลับอีเมลนี้ • สร้างเมื่อ {{TIMESTAMP}}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

export function renderCredentialsEmail({ fullName, studentId, password }: CredentialEmailVars): string {
  const greeting = fullName.trim() ? `สวัสดี ${fullName.trim()}` : 'สวัสดี';
  const timestamp = new Date().toLocaleString('th-TH', { dateStyle: 'long', timeStyle: 'short' });
  return TEMPLATE
    .replaceAll('{{GREETING}}', escapeHtml(greeting))
    .replaceAll('{{STUDENT_ID}}', escapeHtml(studentId))
    .replaceAll('{{PASSWORD}}', escapeHtml(password))
    .replaceAll('{{TIMESTAMP}}', escapeHtml(timestamp));
}
