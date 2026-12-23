import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { env } from './env.js';

let cachedTransporter = null;

export function isSmtpConfigured() {
  const { host, user, pass, from } = env.smtp;
  return Boolean(host && user && pass && from);
}

export function getEmailStatus() {
  return {
    configured: isSmtpConfigured(),
    host: env.smtp.host || null,
    port: env.smtp.port,
    from: env.smtp.from || null,
    fromName: env.smtp.fromName,
    notifyEmail: env.contactNotifyEmail || null,
  };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (cachedTransporter) return cachedTransporter;

  cachedTransporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
    tls: {
      minVersion: 'TLSv1.2',
    },
  });
  return cachedTransporter;
}

function buildOtpHtml({ code, recipientName, purposeLabel, expiresMinutes }) {
  const safeName = recipientName ? String(recipientName).replace(/[<>&"]/g, '') : 'Member';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>HomieArena Verification Code</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f2ed;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111318;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f2ed;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border-radius:14px;border:1px solid #e5e2db;overflow:hidden;">
          <tr>
            <td style="background-color:#0a0b0d;padding:22px 28px;">
              <span style="font-size:20px;font-weight:800;letter-spacing:1px;color:#ffffff;text-transform:uppercase;">Homie<span style="color:#ff4d1c;">Arena</span></span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px;">
              <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#0a0b0d;">Your verification code</h1>
              <p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:#414651;">
                Hello ${safeName}, use the one-time passcode below to complete your ${purposeLabel} on HomieArena.
              </p>
              <div style="margin:24px 0;padding:18px 20px;background-color:#f9f8f5;border:1px solid #e5e2db;border-radius:10px;text-align:center;">
                <span style="font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#0a0b0d;">${code}</span>
              </div>
              <p style="margin:0 0 12px;font-size:13px;line-height:1.55;color:#5c6473;">
                This code expires in <strong>${expiresMinutes} minutes</strong> and can only be used once. Do not share this code with anyone.
              </p>
              <p style="margin:0;font-size:13px;line-height:1.55;color:#5c6473;">
                If you did not request this verification code, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f9f8f5;padding:16px 28px;border-top:1px solid #ece9e2;font-size:12px;color:#6f7682;">
              HomieArena Performance Club · Automated Security Message
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildOtpText({ code, recipientName, purposeLabel, expiresMinutes }) {
  const safeName = recipientName || 'Member';
  return [
    `Hello ${safeName},`,
    '',
    `Your HomieArena verification code for ${purposeLabel} is: ${code}`,
    '',
    `This code expires in ${expiresMinutes} minutes and can only be used once.`,
    'Do not share this code with anyone.',
    '',
    'If you did not request this code, you can safely ignore this email.',
    '',
    '— HomieArena Security Team',
  ].join('\n');
}

export async function sendOtpEmail({ to, code, recipientName, purpose = 'login', expiresMinutes = 5 }) {
  const purposeLabel =
    purpose === 'admin'
      ? 'admin dashboard sign-in'
      : purpose === 'signup'
      ? 'account registration'
      : 'account sign-in';

  if (!isSmtpConfigured()) {
    console.warn(
      `[OTP][DEV-FALLBACK] SMTP not configured in backend/.env. Generated OTP for ${to} (${purpose}): ${code}`
    );
    return {
      sent: false,
      deliveryMode: 'smtp-not-configured',
      previewCode: env.isProd ? undefined : code,
    };
  }

  const transporter = getTransporter();
  const domainPart = env.smtp.from.includes('@') ? env.smtp.from.split('@')[1] : 'homiearena.com';
  const info = await transporter.sendMail({
    from: `"${env.smtp.fromName}" <${env.smtp.from}>`,
    to,
    replyTo: env.smtp.replyTo || env.smtp.from,
    subject: `Your HomieArena verification code: ${code}`,
    text: buildOtpText({ code, recipientName, purposeLabel, expiresMinutes }),
    html: buildOtpHtml({ code, recipientName, purposeLabel, expiresMinutes }),
    messageId: `<otp-${crypto.randomUUID()}@${domainPart}>`,
    headers: {
      'X-Entity-Ref-ID': crypto.randomUUID(),
      'Auto-Submitted': 'auto-generated',
    },
  });

  return {
    sent: true,
    deliveryMode: 'smtp',
    messageId: info.messageId,
  };
}

export async function sendTestEmail(to) {
  if (!isSmtpConfigured()) {
    const err = new Error(
      'SMTP credentials are not configured yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM to backend/.env and restart the server.'
    );
    err.statusCode = 400;
    throw err;
  }

  const transporter = getTransporter();
  await transporter.verify();

  const domainPart = env.smtp.from.includes('@') ? env.smtp.from.split('@')[1] : 'homiearena.com';
  const info = await transporter.sendMail({
    from: `"${env.smtp.fromName}" <${env.smtp.from}>`,
    to,
    replyTo: env.smtp.replyTo || env.smtp.from,
    subject: 'HomieArena SMTP Connection Verified',
    text: 'Your HomieArena email service is configured and ready to deliver one-time verification codes.',
    html: `<div style="font-family:sans-serif;max-width:480px;padding:24px;border:1px solid #e5e2db;border-radius:12px;">
      <h2 style="margin:0 0 10px;color:#0a0b0d;">SMTP Connected</h2>
      <p style="margin:0;color:#414651;line-height:1.5;">Your HomieArena email service is configured and ready to deliver login and admin verification codes.</p>
    </div>`,
    messageId: `<test-${crypto.randomUUID()}@${domainPart}>`,
  });

  return { messageId: info.messageId, to };
}

function buildContactHtml(contact) {
  const safeName = escapeHtml(contact.name);
  const safeEmail = escapeHtml(contact.email);
  const safePhone = escapeHtml(contact.phone || 'Not provided');
  const safeSubject = escapeHtml(contact.subject);
  const safeMessage = escapeHtml(contact.message).replace(/\r?\n/g, '<br />');
  const submittedAt = escapeHtml(new Date(contact.createdAt || Date.now()).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }));

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>New Website Inquiry - HomieArena</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f2ed;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111318;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f2ed;padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:14px;border:1px solid #e5e2db;overflow:hidden;">
          <tr>
            <td style="background-color:#0a0b0d;padding:20px 26px;">
              <span style="font-size:19px;font-weight:800;letter-spacing:1px;color:#ffffff;text-transform:uppercase;">Homie<span style="color:#ff5420;">Arena</span></span>
              <span style="float:right;font-size:12px;color:#c8cfd9;padding-top:4px;">New Inquiry</span>
            </td>
          </tr>
          <tr>
            <td style="padding:26px;">
              <h1 style="margin:0 0 16px;font-size:20px;font-weight:700;color:#0a0b0d;">${safeSubject}</h1>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="6" style="background-color:#f9f8f5;border:1px solid #ece9e2;border-radius:10px;font-size:14px;margin-bottom:18px;">
                <tr><td style="color:#6f7682;width:110px;"><strong>Purpose:</strong></td><td style="color:#111318;"><strong>${safeSubject}</strong></td></tr>
                <tr><td style="color:#6f7682;"><strong>Name:</strong></td><td style="color:#111318;">${safeName}</td></tr>
                <tr><td style="color:#6f7682;"><strong>Email:</strong></td><td style="color:#111318;">${safeEmail}</td></tr>
                <tr><td style="color:#6f7682;"><strong>Phone:</strong></td><td style="color:#111318;">${safePhone}</td></tr>
                <tr><td style="color:#6f7682;"><strong>Time:</strong></td><td style="color:#111318;">${submittedAt} IST</td></tr>
              </table>
              <p style="margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#6f7682;">Message</p>
              <div style="padding:14px 16px;background-color:#ffffff;border:1px solid #e5e2db;border-radius:10px;font-size:14px;line-height:1.6;color:#22262f;">
                ${safeMessage}
              </div>
              <p style="margin:18px 0 0;font-size:12px;color:#6f7682;">
                Hit <strong>Reply</strong> to respond directly to ${safeName} (${safeEmail}).
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildContactText(contact) {
  return [
    'New website inquiry on HomieArena',
    '',
    `Purpose / Subject: ${contact.subject}`,
    `Name: ${contact.name}`,
    `Email: ${contact.email}`,
    `Phone: ${contact.phone || 'Not provided'}`,
    '',
    'Message:',
    contact.message,
  ].join('\n');
}

export async function sendContactNotificationEmail(contact) {
  const recipient = env.contactNotifyEmail;
  if (!recipient || !isSmtpConfigured()) {
    console.warn(
      `[CONTACT][EMAIL-SKIPPED] SMTP not fully configured (need SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM). Inquiry from ${contact.email} was saved to DB only.`
    );
    return {
      sent: false,
      deliveryMode: 'smtp-not-configured',
    };
  }

  const transporter = getTransporter();
  const domainPart = env.smtp.from.includes('@') ? env.smtp.from.split('@')[1] : 'homiearena.com';
  const info = await transporter.sendMail({
    from: `"${env.smtp.fromName}" <${env.smtp.from}>`,
    to: recipient,
    replyTo: contact.email,
    subject: `[HomieArena Inquiry] ${String(contact.subject || 'New message').replace(/[\r\n]+/g, ' ').slice(0, 120)}`,
    text: buildContactText(contact),
    html: buildContactHtml(contact),
    messageId: `<contact-${crypto.randomUUID()}@${domainPart}>`,
  });

  return {
    sent: true,
    deliveryMode: 'smtp',
    messageId: info.messageId,
  };
}
