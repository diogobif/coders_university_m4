import type { EmailContent } from "../../shared/email/email.service";

const replacements: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replaceAll(/[&<>"']/g, (character) => replacements[character] ?? character);
}

export function page(paragraphs: string[]): string {
  const body = paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join("\n");
  return `<!doctype html>
<html lang="en-US">
<body style="margin:0;padding:24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1f2a33">
${body}
</body>
</html>`;
}

interface LinkEmail {
  subject: string;
  firstName: string;
  /** Without a final period. */
  instruction: string;
  button: string;
  link: string;
  /** What to do when the email was not expected. */
  ignore: string;
}

/** An email with one link that works once. */
export function linkEmail(email: LinkEmail): EmailContent {
  const { subject, firstName, instruction, button, link, ignore } = email;
  const expiry = "The link works once and expires in 1 hour.";
  const href = escapeHtml(link);
  return {
    subject,
    html: page([
      `Hi ${escapeHtml(firstName)},`,
      `${instruction}.`,
      `<a href="${href}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#99c1de;color:#13222d;font-weight:bold;text-decoration:none">${button}</a>`,
      `If the button doesn’t work, open this link:<br><a href="${href}" style="color:#1f2a33">${href}</a>`,
      expiry,
      ignore,
    ]),
    text: [`Hi ${firstName},`, `${instruction}:`, link, expiry, ignore].join("\n\n"),
  };
}
