import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'localhost',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: process.env.SMTP_SECURE === 'true',
  auth: process.env.SMTP_USER ? {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS || '',
  } : undefined,
});

const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@kmitl.ac.th';
const FROM_NAME = process.env.FROM_NAME || 'IT Support Hub';

export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  text?: string
): Promise<{ success: boolean; message?: string }> {
  try {
    await transporter.sendMail({
      from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]+>/g, ''),
    });
    return { success: true };
  } catch (err: unknown) {
    const msg = String((err as any)?.message ?? err ?? 'Unknown error');
    return { success: false, message: msg };
  }
}

export async function verifyConnection(): Promise<{ success: boolean; message?: string }> {
  try {
    await transporter.verify();
    return { success: true };
  } catch (err: unknown) {
    const msg = String((err as any)?.message ?? err ?? 'Unknown error');
    return { success: false, message: msg };
  }
}

export async function sendPlainEmail(
  to: string,
  subject: string,
  text: string
): Promise<{ success: boolean; message?: string }> {
  try {
    await transporter.sendMail({
      from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
      to,
      subject,
      text,
    });
    return { success: true };
  } catch (err: unknown) {
    const msg = String((err as any)?.message ?? err ?? 'Unknown error');
    return { success: false, message: msg };
  }
}
