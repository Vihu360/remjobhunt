import { AccountError, SITE_URL } from "./accounts.ts";

/** Emails, sent with MSG91. The words are in its template, which takes `otp` and `company_name`. */

const SITE_NAME = "RemjobHunt";
const URL = "https://control.msg91.com/api/v5/email/send";
const NOT_SENT = "We couldn’t send your code. Try again in a moment.";

async function sendWithMsg91(email: string, code: string) {
  const { MSG91_AUTH_KEY: key, MSG91_EMAIL_DOMAIN: domain, MSG91_OTP_TEMPLATE_ID: template } = process.env;
  if (!key || !domain || !template) {
    // Locally the code is printed instead, so signing up works without an MSG91 account.
    if (SITE_URL.startsWith("https:")) {
      console.error("MSG91 isn't set up: see \"Email codes\" in README.md.");
      throw new AccountError(503, NOT_SENT);
    }
    console.log(`Email code for ${email}: ${code}`);
    return;
  }
  let problem: string;
  try {
    const response = await fetch(URL, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", authkey: key },
      body: JSON.stringify({
        recipients: [{ to: [{ email, name: email }], variables: { otp: code, company_name: SITE_NAME } }],
        from: { email: `no-reply@${domain}`, name: SITE_NAME }, domain, template_id: template,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const text = await response.text();
    if (response.ok && !/"(hasError"\s*:\s*true|status"\s*:\s*"(fail|error))/.test(text)) return;
    problem = `${response.status} ${text.slice(0, 300)}`;
  } catch (error) {
    problem = String(error);
  }
  // Never the request itself: the code is in it.
  console.error("MSG91 didn't take a code email:", problem);
  throw new AccountError(502, NOT_SENT);
}

/** Tests put their own function here, so they email nobody. */
export const mail = { sendCode: sendWithMsg91 };
