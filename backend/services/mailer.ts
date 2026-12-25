import nodemailer from 'nodemailer';

export interface EmailPreview {
  sentVia: 'smtp' | 'preview';
  messageId: string;
  to: string;
  subject: string;
  sentAt: string;
  summary: string;
}

function getTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: { user, pass },
  });
}

export async function sendBookingEmail(params: {
  to: string;
  subject: string;
  html: string;
  summary: string;
}): Promise<EmailPreview> {
  const transporter = getTransporter();
  const from = process.env.SMTP_FROM?.trim() || 'reservations@innreservaa.com';

  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: `"InnReservaa Reservations" <${from}>`,
        to: params.to,
        subject: params.subject,
        html: params.html,
      });
      return {
        sentVia: 'smtp',
        messageId: info.messageId,
        to: params.to,
        subject: params.subject,
        sentAt: new Date().toISOString(),
        summary: params.summary,
      };
    } catch (err) {
      console.warn('[InnReservaa Mailer] SMTP delivery failed, returning preview log:', err);
    }
  }

  return {
    sentVia: 'preview',
    messageId: `IR-MAIL-${Date.now().toString(36).toUpperCase()}`,
    to: params.to,
    subject: params.subject,
    sentAt: new Date().toISOString(),
    summary: params.summary,
  };
}
