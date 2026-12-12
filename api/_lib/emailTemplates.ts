export function escapeEmailHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHttpUrl(rawUrl: string, fallback = 'https://arefinmart.vercel.app'): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fall through to safe fallback
  }
  return fallback;
}

function renderEmailShell(params: {
  preheader: string;
  badgeText: string;
  title: string;
  appBaseUrl: string;
  bodyHtml: string;
  supportEmail: string;
}): string {
  const safeBaseUrl = sanitizeHttpUrl(params.appBaseUrl);
  const logoUrl = escapeEmailHtml(
    `${safeBaseUrl.replace(/\/+$/, '')}/assets/aistudio/Golden_Pen_Nib_and_Cube_Emblem_9335b381.png`
  );
  const safeHomeHref = escapeEmailHtml(safeBaseUrl);
  const safePreheader = escapeEmailHtml(params.preheader);
  const safeBadge = escapeEmailHtml(params.badgeText);
  const safeTitle = escapeEmailHtml(params.title);
  const safeSupportEmail = escapeEmailHtml(params.supportEmail);
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <meta name="supported-color-schemes" content="dark" />
  <title>${safeTitle} — Arefin Mart</title>
</head>
<body style="margin:0;padding:0;background-color:#050505;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
    ${safePreheader}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#050505;background-image:radial-gradient(640px circle at 50% 0%, rgba(255,20,40,0.16), transparent 70%);">
    <tr>
      <td align="center" style="padding:32px 16px 40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;">
          <!-- Top Brand Header -->
          <tr>
            <td align="center" style="padding:0 0 22px 0;">
              <a href="${safeHomeHref}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:inline-block;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
                  <tr>
                    <td align="center" style="padding:0 0 10px 0;">
                      <div style="width:52px;height:52px;border-radius:14px;background-color:#0b0405;border:1px solid #ff3547;overflow:hidden;display:inline-block;box-shadow:0 0 24px rgba(255,20,40,0.35);">
                        <img src="${logoUrl}" alt="Arefin Mart" width="52" height="52" style="display:block;width:52px;height:52px;object-fit:cover;border:0;outline:none;color:#ffffff;font-size:15px;font-weight:800;line-height:52px;text-align:center;" />
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="font-size:22px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;line-height:1.2;">
                      Arefin <span style="color:#ff3547;">Mart</span>
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding-top:5px;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#a1a1aa;">
                      ${safeBadge}
                    </td>
                  </tr>
                </table>
              </a>
            </td>
          </tr>

          <!-- Main Card -->
          <tr>
            <td style="background-color:#0e0607;border:1px solid #4d1018;border-radius:20px;overflow:hidden;box-shadow:0 24px 64px rgba(255,20,40,0.18);">
              <!-- Crimson Top Accent Line -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="height:3px;background-color:#ff1428;background-image:linear-gradient(90deg,#650008 0%,#ff1428 35%,#ff3547 50%,#ff1428 65%,#650008 100%);font-size:0;line-height:0;">&nbsp;</td>
                </tr>
              </table>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="padding:30px 26px 28px 26px;">
                    ${params.bodyHtml}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Professional Footer -->
          <tr>
            <td align="center" style="padding:24px 16px 0 16px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" style="font-size:13px;font-weight:700;color:#e4e4e7;padding-bottom:4px;">
                    Arefin <span style="color:#ff3547;">Mart</span>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="font-size:12px;line-height:1.55;color:#71717a;padding-bottom:8px;">
                    Premium Pens, Stationery &amp; Curated Everyday Essentials<br />
                    Support: <a href="mailto:${safeSupportEmail}" style="color:#ff6b78;text-decoration:none;">${safeSupportEmail}</a>
                    &nbsp;&middot;&nbsp;
                    <a href="${safeHomeHref}" target="_blank" rel="noopener noreferrer" style="color:#ff6b78;text-decoration:none;">Visit Store</a>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="font-size:11px;line-height:1.5;color:#52525b;">
                    This is an automated security email from Arefin Mart. Please do not share codes or reset links with anyone.<br />
                    &copy; ${year} Arefin Mart. All rights reserved.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildEmailVerificationTemplate(params: {
  recipientName?: string;
  recipientEmail: string;
  otpCode: string;
  verificationUrl?: string;
  appBaseUrl: string;
  expiresInMinutes?: number;
  supportEmail?: string;
}): { subject: string; text: string; html: string } {
  const name = params.recipientName?.trim() || 'Valued Customer';
  const safeName = escapeEmailHtml(name);
  const safeEmail = escapeEmailHtml(params.recipientEmail);
  const safeCode = escapeEmailHtml(params.otpCode);
  const expiresMinutes = params.expiresInMinutes ?? 5;
  const safeBaseUrl = sanitizeHttpUrl(params.appBaseUrl);
  const hasDirectVerifyLink = Boolean(params.verificationUrl);
  const ctaUrl = sanitizeHttpUrl(params.verificationUrl || safeBaseUrl, safeBaseUrl);
  const safeCtaUrl = escapeEmailHtml(ctaUrl);
  const ctaLabel = hasDirectVerifyLink ? 'Verify Email Address' : 'Open Verification Screen';
  const supportEmail = params.supportEmail || 'arefinmart1@gmail.com';

  const subject = `${params.otpCode} is your Arefin Mart verification code`;

  const text = [
    `Hello ${name},`,
    '',
    `Welcome to Arefin Mart! Use the 6-digit verification code below to verify your email address (${params.recipientEmail}):`,
    '',
    `    ${params.otpCode}`,
    '',
    `This code expires in ${expiresMinutes} minutes and can only be used once.`,
    hasDirectVerifyLink
      ? `You can also verify immediately using this secure link (valid for ${expiresMinutes} minutes):\n${ctaUrl}`
      : `Return to ${safeBaseUrl} and enter this 6-digit code on the verification screen.`,
    '',
    'Security Warning: Never share this verification code or link with anyone. Arefin Mart will never call or message you asking for this code. If you did not create an account, you can safely ignore this email.',
    '',
    `Arefin Mart · ${supportEmail}`,
  ].join('\n');

  const bodyHtml = `
    <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:800;line-height:1.25;color:#ffffff;letter-spacing:-0.01em;">
      Verify Your Email Address
    </h1>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.65;color:#d4d4d8;">
      Hello <strong style="color:#ffffff;">${safeName}</strong>,
    </p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#d4d4d8;">
      Thank you for joining <strong style="color:#ffffff;">Arefin Mart</strong>. Enter the 6-digit verification code below on our verification page${hasDirectVerifyLink ? ', or click the red verification button' : ''} to confirm <strong style="color:#ffffff;">${safeEmail}</strong>:
    </p>

    <!-- 6-Digit OTP Box -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;">
      <tr>
        <td align="center" style="background-color:#070304;border:1px solid #881322;border-radius:16px;padding:22px 16px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#ff6b78;margin-bottom:10px;">
            Verification Code
          </div>
          <div style="font-family:'Courier New',Courier,monospace;font-size:36px;font-weight:800;letter-spacing:0.26em;color:#ffffff;line-height:1.15;padding-left:0.26em;">
            ${safeCode}
          </div>
          <div style="margin-top:12px;font-size:12px;font-weight:600;color:#fca5a5;">
            Expires in ${expiresMinutes} minutes &middot; Single-use only
          </div>
        </td>
      </tr>
    </table>

    <!-- Primary Red CTA Button -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;">
      <tr>
        <td align="center">
          <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#ff1428;background-image:linear-gradient(135deg,#ff1428 0%,#c80014 100%);color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;padding:14px 32px;border-radius:12px;border:1px solid #ff4757;box-shadow:0 8px 24px rgba(255,20,40,0.45);">
            ${ctaLabel}
          </a>
        </td>
      </tr>
    </table>

    <!-- Clear OTP Instructions -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;">
      <tr>
        <td style="background-color:#13080a;border:1px solid #351117;border-radius:12px;padding:14px 16px;">
          <div style="font-size:12px;font-weight:700;color:#ffffff;margin-bottom:6px;">
            How to verify in seconds:
          </div>
          <div style="font-size:12px;line-height:1.6;color:#a1a1aa;">
            1. Copy the <strong style="color:#ffffff;">6-digit code</strong> above.<br />
            2. Paste it into the Arefin Mart verification box within <strong style="color:#ffffff;">${expiresMinutes} minutes</strong>${hasDirectVerifyLink ? ', or click the red button above to confirm directly' : ''}.
          </div>
          ${
            hasDirectVerifyLink
              ? `<div style="margin-top:10px;padding-top:10px;border-top:1px solid #2b1116;font-size:11px;line-height:1.5;color:#71717a;word-break:break-all;">
                   Or copy this link:<br />
                   <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" style="color:#ff6b78;text-decoration:underline;">${safeCtaUrl}</a>
                 </div>`
              : ''
          }
        </td>
      </tr>
    </table>

    <!-- Security Warning -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="background-color:#16080a;border-left:3px solid #ff1428;border-radius:8px;padding:12px 14px;">
          <div style="font-size:12px;font-weight:700;color:#ff6b78;margin-bottom:4px;">
            Security Warning
          </div>
          <div style="font-size:12px;line-height:1.55;color:#a1a1aa;">
            Never share this 6-digit code or verification link with anyone. Arefin Mart team members will never ask you for your code. If you did not register an account, please ignore this email.
          </div>
        </td>
      </tr>
    </table>
  `;

  const html = renderEmailShell({
    preheader: `${params.otpCode} is your Arefin Mart verification code (expires in ${expiresMinutes} minutes).`,
    badgeText: 'Account Security · Email Verification',
    title: 'Verify Your Email Address',
    appBaseUrl: safeBaseUrl,
    bodyHtml,
    supportEmail,
  });

  return { subject, text, html };
}

export function buildPasswordResetTemplate(params: {
  recipientName?: string;
  recipientEmail: string;
  resetUrl: string;
  appBaseUrl: string;
  expiresInMinutes?: number;
  supportEmail?: string;
}): { subject: string; text: string; html: string } {
  const name = params.recipientName?.trim() || 'Valued Customer';
  const safeName = escapeEmailHtml(name);
  const safeEmail = escapeEmailHtml(params.recipientEmail);
  const expiresMinutes = params.expiresInMinutes ?? 5;
  const safeBaseUrl = sanitizeHttpUrl(params.appBaseUrl);
  const safeResetUrl = sanitizeHttpUrl(params.resetUrl, safeBaseUrl);
  const escapedResetUrl = escapeEmailHtml(safeResetUrl);
  const supportEmail = params.supportEmail || 'arefinmart1@gmail.com';

  const subject = 'Reset your Arefin Mart password';

  const text = [
    `Hello ${name},`,
    '',
    `We received a request to reset the password for your Arefin Mart account (${params.recipientEmail}).`,
    '',
    `Reset your password here (valid for ${expiresMinutes} minutes, single-use):`,
    safeResetUrl,
    '',
    `Link Expiration: This password reset link automatically expires in ${expiresMinutes} minutes and becomes invalid immediately after you change your password.`,
    '',
    'Security Warning: If you did not request a password reset, please ignore this email—your current password will remain safe and unchanged. Never forward or share this link with anyone.',
    '',
    `Arefin Mart · ${supportEmail}`,
  ].join('\n');

  const bodyHtml = `
    <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:800;line-height:1.25;color:#ffffff;letter-spacing:-0.01em;">
      Reset Your Password
    </h1>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.65;color:#d4d4d8;">
      Hello <strong style="color:#ffffff;">${safeName}</strong>,
    </p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#d4d4d8;">
      We received a request to reset the password for your <strong style="color:#ffffff;">Arefin Mart</strong> account associated with <strong style="color:#ffffff;">${safeEmail}</strong>. Click the button below to choose a new password:
    </p>

    <!-- Primary Red Reset Button -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;">
      <tr>
        <td align="center">
          <a href="${escapedResetUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#ff1428;background-image:linear-gradient(135deg,#ff1428 0%,#c80014 100%);color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;padding:15px 36px;border-radius:12px;border:1px solid #ff4757;box-shadow:0 8px 26px rgba(255,20,40,0.48);">
            Reset Password
          </a>
        </td>
      </tr>
    </table>

    <!-- Link Expiration Notice -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px 0;">
      <tr>
        <td style="background-color:#070304;border:1px solid #881322;border-radius:14px;padding:15px 16px;">
          <div style="font-size:12px;font-weight:700;color:#ff6b78;margin-bottom:4px;">
            Link Expiration &middot; ${expiresMinutes}-Minute Limit
          </div>
          <div style="font-size:12px;line-height:1.6;color:#d4d4d8;">
            For your protection, this reset link expires in <strong style="color:#ffffff;">${expiresMinutes} minutes</strong> and becomes invalid immediately once you update your password.
          </div>
        </td>
      </tr>
    </table>

    <!-- Fallback Copyable Reset Link -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;">
      <tr>
        <td style="background-color:#13080a;border:1px solid #351117;border-radius:12px;padding:14px 16px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#a1a1aa;margin-bottom:6px;">
            Secure Password Reset Link
          </div>
          <div style="font-size:12px;line-height:1.5;word-break:break-all;">
            <a href="${escapedResetUrl}" target="_blank" rel="noopener noreferrer" style="color:#ff6b78;text-decoration:underline;">${escapedResetUrl}</a>
          </div>
        </td>
      </tr>
    </table>

    <!-- Security Warning -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="background-color:#16080a;border-left:3px solid #ff1428;border-radius:8px;padding:12px 14px;">
          <div style="font-size:12px;font-weight:700;color:#ff6b78;margin-bottom:4px;">
            Security Warning
          </div>
          <div style="font-size:12px;line-height:1.55;color:#a1a1aa;">
            If you did not request a password reset, you can safely ignore this email—your current password will remain unchanged. Never share this reset link with anyone.
          </div>
        </td>
      </tr>
    </table>
  `;

  const html = renderEmailShell({
    preheader: `Reset your Arefin Mart password — link expires in ${expiresMinutes} minutes.`,
    badgeText: 'Account Security · Password Reset',
    title: 'Reset Your Password',
    appBaseUrl: safeBaseUrl,
    bodyHtml,
    supportEmail,
  });

  return { subject, text, html };
}
