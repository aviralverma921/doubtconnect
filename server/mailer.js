const { Resend } = require('resend');

let mailTestHandler = null;

function setMailTestHandler(fn) {
  mailTestHandler = typeof fn === 'function' ? fn : null;
}

function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && String(process.env.RESEND_API_KEY).trim());
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildOtpEmailHtml({
  title,
  subtitle,
  code,
  actionUrl,
  actionLabel = 'Continue to DoubtConnect',
  expiresMinutes = 5,
}) {
  const safeTitle = escapeHtml(title);
  const safeSubtitle = escapeHtml(subtitle);
  const safeCode = escapeHtml(code);
  const safeUrl = actionUrl ? escapeHtml(actionUrl) : '';
  const safeLabel = escapeHtml(actionLabel);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background:linear-gradient(135deg,#4f46e5,#4338ca);padding:24px 28px;color:#ffffff;">
                <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em;">DoubtConnect</div>
                <div style="font-size:13px;opacity:0.9;margin-top:4px;">Student Peer-Learning Platform</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 8px;font-size:20px;line-height:1.3;color:#0f172a;">${safeTitle}</h1>
                <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">${safeSubtitle}</p>

                <div style="background-color:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;padding:18px;text-align:center;margin:0 0 20px;">
                  <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;color:#64748b;margin-bottom:6px;">
                    One-Time Verification Code
                  </div>
                  <div style="font-size:32px;font-weight:800;letter-spacing:0.22em;color:#312e81;font-family:'Courier New',Courier,monospace;">
                    ${safeCode}
                  </div>
                </div>

                <p style="margin:0 0 20px;font-size:13px;line-height:1.5;color:#475569;">
                  This code is single-use and expires in <strong>${Number(expiresMinutes)} minutes</strong>.
                  Do not share this code with anyone.
                </p>

                ${
                  safeUrl
                    ? `<div style="text-align:center;margin:24px 0;">
                  <a href="${safeUrl}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:10px;">
                    ${safeLabel}
                  </a>
                </div>`
                    : ''
                }

                <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 16px;" />
                <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                  If you did not request this email, you can safely ignore it. Your DoubtConnect account remains secure.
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

async function sendMail({ to, subject, text, html }) {
  const from = process.env.EMAIL_FROM || process.env.RESEND_FROM || 'DoubtConnect <onboarding@resend.dev>';

  if (mailTestHandler) {
    try {
      const mocked = await mailTestHandler({ from, to, subject, text, html });
      if (mocked && mocked.error) {
        return {
          sent: false,
          configured: true,
          errorName: mocked.error.name || 'resend_error',
          statusCode: mocked.error.statusCode || null,
          reason: String(mocked.error.message || mocked.error || 'Resend email delivery failed.'),
        };
      }
      return {
        sent: true,
        configured: true,
        id: mocked?.id || mocked?.data?.id || 'mock_email_id',
      };
    } catch (err) {
      return {
        sent: false,
        configured: true,
        reason: err?.message || 'Email delivery failed.',
      };
    }
  }

  if (!isEmailConfigured()) {
    console.error('[mailer] Email not sent: RESEND_API_KEY is not configured.');
    return {
      sent: false,
      configured: false,
      reason: 'Email service is not configured. Set RESEND_API_KEY and EMAIL_FROM in .env.',
    };
  }

  const fromMatch = String(from).match(/@([a-zA-Z0-9.-]+)/);
  const fromDomain = fromMatch ? fromMatch[1] : 'unknown';

  try {
    const resend = new Resend(String(process.env.RESEND_API_KEY).trim());
    const { data, error } = await resend.emails.send({
      from,
      to: Array.isArray(to) ? to : [to],
      subject,
      text,
      html,
    });

    if (error) {
      console.error('[mailer] Resend API error:', {
        name: error.name || 'resend_error',
        statusCode: error.statusCode || null,
        fromDomain,
        message: error.message || 'Resend API rejected the email request.',
      });
      return {
        sent: false,
        configured: true,
        errorName: error.name || 'resend_error',
        statusCode: error.statusCode || null,
        reason: error.message || 'Resend API rejected the email request.',
      };
    }

    return {
      sent: true,
      configured: true,
      id: data?.id || null,
    };
  } catch (err) {
    console.error('[mailer] Resend request failed:', {
      fromDomain,
      message: err?.message || 'Unable to reach Resend email service.',
    });
    return {
      sent: false,
      configured: true,
      reason: err?.message || 'Unable to reach Resend email service.',
    };
  }
}

module.exports = {
  isEmailConfigured,
  isSmtpConfigured: isEmailConfigured,
  buildOtpEmailHtml,
  sendMail,
  setMailTestHandler,
};
