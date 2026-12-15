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

function resolvePublicEmailAssetOrigin(appBaseUrl: string): string {
  const configuredPublicOrigin = sanitizeHttpUrl(
    process.env.PUBLIC_ASSET_URL || process.env.APP_URL || '',
    ''
  );
  const safeBaseUrl = sanitizeHttpUrl(appBaseUrl);
  try {
    const parsed = new URL(safeBaseUrl);
    const host = parsed.hostname.toLowerCase();
    const isEphemeralOrProtectedPreview =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.startsWith('ais-dev-') ||
      host.startsWith('ais-pre-');
    if (isEphemeralOrProtectedPreview) {
      if (configuredPublicOrigin) {
        try {
          const pubHost = new URL(configuredPublicOrigin).hostname.toLowerCase();
          if (!pubHost.startsWith('ais-dev-') && !pubHost.startsWith('ais-pre-')) {
            return new URL(configuredPublicOrigin).origin;
          }
        } catch {
          // Fall through
        }
      }
      return 'https://arefinmart.vercel.app';
    }
    return parsed.origin;
  } catch {
    return 'https://arefinmart.vercel.app';
  }
}

export const EMAIL_LOGO_CID = 'arefin-mart-logo@arefinmart';

function renderBrandedEmailDocument(params: {
  preheader: string;
  badgeText: string;
  title: string;
  appBaseUrl: string;
  bodyHtml: string;
  supportEmail: string;
  useCidLogo?: boolean;
}): string {
  const safeBaseUrl = sanitizeHttpUrl(params.appBaseUrl);
  const assetOrigin = resolvePublicEmailAssetOrigin(safeBaseUrl);
  const logoSrc = params.useCidLogo
    ? `cid:${EMAIL_LOGO_CID}`
    : escapeEmailHtml(
        `${assetOrigin.replace(/\/+$/, '')}/assets/aistudio/Red_Pen_Nib_and_Cube_Emblem.png`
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
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${safeTitle} — Arefin Mart</title>
  <style type="text/css">
    @media only screen and (max-width: 600px) {
      .email-outer-pad {
        padding: 16px 10px 24px 10px !important;
      }
      .email-body-pad {
        padding: 28px 20px 26px 20px !important;
      }
      .email-title {
        font-size: 22px !important;
      }
      .email-otp-digits {
        font-size: 32px !important;
        letter-spacing: 8px !important;
        padding-left: 8px !important;
      }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#f3f4f6;color:#111827;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
    ${safePreheader}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f3f4f6" style="width:100%;background-color:#f3f4f6;">
    <tr>
      <td align="center" class="email-outer-pad" style="padding:36px 16px 40px 16px;">
        <!-- Centered Email Container -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;width:100%;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;box-shadow:0 12px 32px rgba(0,0,0,0.09);">
          <!-- Pure Black Header with Centered Metallic Red Arefin Mart Logo -->
          <tr>
            <td align="center" bgcolor="#000000" style="background-color:#000000;padding:28px 24px 22px 24px;border-bottom:3px solid #dc2626;">
              <a href="${safeHomeHref}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:inline-block;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
                  <tr>
                    <td align="center" style="padding:0 0 10px 0;">
                      <img src="${logoSrc}" alt="Arefin Mart" width="96" height="84" style="display:block;width:96px;height:auto;max-width:100%;margin:0 auto;border:0;outline:none;text-decoration:none;color:#ff2d3b;font-size:16px;font-weight:800;" />
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="font-size:22px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;line-height:1.15;">
                      Arefin <span style="color:#ff2d3b;">Mart</span>
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding-top:5px;font-size:10px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#9ca3af;">
                      ${safeBadge}
                    </td>
                  </tr>
                </table>
              </a>
            </td>
          </tr>

          <!-- White Content Section -->
          <tr>
            <td bgcolor="#ffffff" class="email-body-pad" style="background-color:#ffffff;padding:38px 34px 34px 34px;">
              ${params.bodyHtml}
            </td>
          </tr>

          <!-- Black Footer with Copyright & Arefin Mart Branding -->
          <tr>
            <td align="center" bgcolor="#000000" style="background-color:#000000;padding:24px 24px 26px 24px;">
              <div style="font-size:15px;font-weight:800;letter-spacing:-0.01em;color:#ffffff;margin-bottom:6px;">
                Arefin <span style="color:#ff2d3b;">Mart</span>
              </div>
              <div style="font-size:12px;line-height:1.6;color:#9ca3af;margin-bottom:10px;">
                Support: <a href="mailto:${safeSupportEmail}" style="color:#f87171;text-decoration:none;">${safeSupportEmail}</a>
                &nbsp;&middot;&nbsp;
                <a href="${safeHomeHref}" target="_blank" rel="noopener noreferrer" style="color:#f87171;text-decoration:none;">Visit Store</a>
              </div>
              <div style="font-size:11px;line-height:1.5;color:#6b7280;">
                &copy; ${year} Arefin Mart. All rights reserved.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildPasswordResetTemplate(params: {
  recipientName?: string;
  recipientEmail: string;
  resetUrl: string;
  appBaseUrl: string;
  expiresInMinutes?: number;
  supportEmail?: string;
  useCidLogo?: boolean;
}): { subject: string; text: string; html: string } {
  const emailLocalFallback = params.recipientEmail.split('@')[0]?.trim() || 'Valued Customer';
  const name = params.recipientName?.trim() || emailLocalFallback;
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
    <h1 class="email-title" style="margin:0 0 20px 0;font-size:26px;font-weight:800;line-height:1.25;color:#111827;letter-spacing:-0.02em;text-align:center;">
      Reset Your Password
    </h1>
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#1f2937;">
      Hello <strong style="color:#111827;">${safeName}</strong>,
    </p>
    <p style="margin:0 0 24px 0;font-size:15px;line-height:1.65;color:#374151;">
      We received a request to reset the password for your <strong style="color:#111827;">Arefin Mart</strong> account associated with <strong style="color:#111827;">${safeEmail}</strong>. Click the button below to choose a new password:
    </p>

    <!-- Primary Red Reset Button -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;">
      <tr>
        <td align="center">
          <a href="${escapedResetUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#dc2626;background-image:linear-gradient(135deg,#ef4444 0%,#b91c1c 100%);color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;padding:15px 38px;border-radius:10px;border:1px solid #b91c1c;box-shadow:0 8px 20px rgba(220,38,38,0.28);">
            Reset Password
          </a>
        </td>
      </tr>
    </table>

    <!-- Link Expiration Notice -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px 0;">
      <tr>
        <td bgcolor="#f3f4f6" style="background-color:#f3f4f6;border:1px solid #e5e7eb;border-radius:10px;padding:15px 16px;">
          <div style="font-size:12px;font-weight:700;color:#dc2626;margin-bottom:4px;">
            Link Expiration &middot; ${expiresMinutes}-Minute Limit
          </div>
          <div style="font-size:13px;line-height:1.6;color:#374151;">
            For your protection, this reset link expires in <strong style="color:#111827;">${expiresMinutes} minutes</strong> and becomes invalid immediately once you update your password.
          </div>
        </td>
      </tr>
    </table>

    <!-- Fallback Copyable Reset Link -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;">
      <tr>
        <td bgcolor="#f9fafb" style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:14px 16px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;margin-bottom:6px;">
            Secure Password Reset Link
          </div>
          <div style="font-size:12px;line-height:1.5;word-break:break-all;">
            <a href="${escapedResetUrl}" target="_blank" rel="noopener noreferrer" style="color:#dc2626;text-decoration:underline;">${escapedResetUrl}</a>
          </div>
        </td>
      </tr>
    </table>

    <!-- Security Warning -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td bgcolor="#f9fafb" style="background-color:#f9fafb;border:1px solid #e5e7eb;border-left:4px solid #dc2626;border-radius:8px;padding:14px 16px;">
          <div style="font-size:12px;font-weight:700;color:#111827;margin-bottom:4px;">
            Security Warning
          </div>
          <div style="font-size:12px;line-height:1.6;color:#4b5563;">
            If you did not request a password reset, you can safely ignore this email&mdash;your current password will remain unchanged. Never share this reset link with anyone.
          </div>
        </td>
      </tr>
    </table>
  `;

  const html = renderBrandedEmailDocument({
    preheader: `Reset your Arefin Mart password — link expires in ${expiresMinutes} minutes.`,
    badgeText: 'Password Reset',
    title: 'Reset Your Password',
    appBaseUrl: safeBaseUrl,
    bodyHtml,
    supportEmail,
    useCidLogo: params.useCidLogo,
  });

  return { subject, text, html };
}

export function buildEmailVerificationOtpTemplate(params: {
  recipientName?: string;
  recipientEmail: string;
  otpCode: string;
  appBaseUrl: string;
  expiresInMinutes?: number;
  supportEmail?: string;
  useCidLogo?: boolean;
}): { subject: string; text: string; html: string } {
  const emailLocalFallback = params.recipientEmail.split('@')[0]?.trim() || 'Customer';
  const name = params.recipientName?.trim() || emailLocalFallback;
  const safeName = escapeEmailHtml(name);
  const safeEmail = escapeEmailHtml(params.recipientEmail);
  const safeOtp = escapeEmailHtml(params.otpCode.trim());
  const expiresMinutes = params.expiresInMinutes ?? 5;
  const safeBaseUrl = sanitizeHttpUrl(params.appBaseUrl);
  const supportEmail = params.supportEmail || 'arefinmart1@gmail.com';
  const year = new Date().getFullYear();

  const subject = `${safeOtp} is your Arefin Mart verification code`;

  const text = [
    `Hello ${name},`,
    '',
    `Thank you for choosing Arefin Mart (${params.recipientEmail}).`,
    'Please enter the 6-digit verification code below to confirm your email address and activate your account:',
    '',
    `Verification Code: ${params.otpCode}`,
    '',
    `Expiration Notice: This verification code will expire in ${expiresMinutes} minutes and can only be used once.`,
    '',
    'Security Notice: Never share this code with anyone. Arefin Mart staff will never ask you for your verification code. If you did not create an account or request this code, you can safely ignore this email.',
    '',
    `© ${year} Arefin Mart · ${supportEmail}`,
  ].join('\n');

  const bodyHtml = `
    <!-- Large Bold Title -->
    <h1 class="email-title" style="margin:0 0 20px 0;font-size:26px;font-weight:800;line-height:1.25;color:#111827;letter-spacing:-0.02em;text-align:center;">
      Verify Your Email Address
    </h1>

    <!-- Personalized Greeting -->
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#1f2937;">
      Hello <strong style="color:#111827;">${safeName}</strong>,
    </p>

    <!-- Clear Verification Instructions -->
    <p style="margin:0 0 24px 0;font-size:15px;line-height:1.65;color:#374151;">
      Thank you for registering with <strong style="color:#111827;">Arefin Mart</strong>. To confirm <strong style="color:#111827;">${safeEmail}</strong> and activate your account, please enter the 6-digit verification code below on the verification screen:
    </p>

    <!-- Large Red 6-Digit OTP Inside a Light-Grey Box -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;">
      <tr>
        <td align="center" bgcolor="#f3f4f6" style="background-color:#f3f4f6;border:1px solid #e5e7eb;border-radius:10px;padding:24px 16px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#6b7280;margin-bottom:10px;">
            Your Verification Code
          </div>
          <div class="email-otp-digits" style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,Courier,monospace;font-size:40px;font-weight:800;letter-spacing:10px;padding-left:10px;color:#dc2626;line-height:1.15;">
            ${safeOtp}
          </div>
        </td>
      </tr>
    </table>

    <!-- OTP Expiration Notice -->
    <p style="margin:0 0 22px 0;font-size:13px;line-height:1.6;color:#4b5563;text-align:center;">
      This verification code expires in <strong style="color:#111827;">${expiresMinutes} minutes</strong> and can only be used once.
    </p>

    <!-- Helpful Security Message -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td bgcolor="#f9fafb" style="background-color:#f9fafb;border:1px solid #e5e7eb;border-left:4px solid #dc2626;border-radius:8px;padding:14px 16px;">
          <div style="font-size:12px;font-weight:700;color:#111827;margin-bottom:4px;">
            Security Notice
          </div>
          <div style="font-size:12px;line-height:1.6;color:#4b5563;">
            Never share this verification code with anyone&mdash;Arefin Mart staff will never ask you for your OTP. If you did not create an account or request this verification email, you can safely ignore it.
          </div>
        </td>
      </tr>
    </table>
  `;

  const html = renderBrandedEmailDocument({
    preheader: `Your Arefin Mart verification code is ${safeOtp}. It expires in ${expiresMinutes} minutes.`,
    badgeText: 'Email Verification',
    title: 'Verify Your Email Address',
    appBaseUrl: safeBaseUrl,
    bodyHtml,
    supportEmail,
    useCidLogo: params.useCidLogo,
  });

  return { subject, text, html };
}

