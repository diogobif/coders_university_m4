import type { EmailContent } from "../../shared/email/email.service";

const replacements: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replaceAll(/[&<>"']/g, (character) => replacements[character] ?? character);
}

function page(paragraphs: string[]): string {
  const body = paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join("\n");
  return `<!doctype html>
<html lang="en-US">
<body style="margin:0;padding:24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1f2a33">
${body}
</body>
</html>`;
}

export function confirmationEmail(firstName: string, link: string): EmailContent {
  const expiry = "The link works once and expires in 1 hour.";
  const ignore = "If you didn’t sign up, ignore this email.";
  const href = escapeHtml(link);
  return {
    subject: "Confirm your account",
    html: page([
      `Hi ${escapeHtml(firstName)},`,
      "Confirm your email address to finish creating your account.",
      `<a href="${href}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#99c1de;color:#13222d;font-weight:bold;text-decoration:none">Confirm account</a>`,
      `If the button doesn’t work, open this link:<br><a href="${href}" style="color:#1f2a33">${href}</a>`,
      expiry,
      ignore,
    ]),
    text: [
      `Hi ${firstName},`,
      "Confirm your email address to finish creating your account:",
      link,
      expiry,
      ignore,
    ].join("\n\n"),
  };
}

export function accountExistsEmail(firstName: string): EmailContent {
  const lines = [
    "Someone tried to sign up with this email address, but you already have an account.",
    "Nothing in your account has changed. If it was you, sign in with your existing password.",
    "If it wasn’t you, ignore this email.",
  ];
  return {
    subject: "You already have an account",
    html: page([`Hi ${escapeHtml(firstName)},`, ...lines]),
    text: [`Hi ${firstName},`, ...lines].join("\n\n"),
  };
}
