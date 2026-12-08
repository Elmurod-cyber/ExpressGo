import type { IncomingMessage, ServerResponse } from "node:http";
import { PRIVACY_RU, PRIVACY_UZ } from "../content/legal";
import { PRIVACY_RU as PB_PRIVACY_RU, PRIVACY_UZ as PB_PRIVACY_UZ } from "../content/legalProbazar";

const APPS = {
  expressgo: { uz: "Express Go", ru: "Express Go" },
  partner: { uz: "Express Go Partner", ru: "Express Go Partner" },
  probazar: { uz: "ProBazar", ru: "ProBazar" },
} as const;

type PrivacyApp = keyof typeof APPS;

function pathname(req: IncomingMessage) {
  return (req.url ?? "/").split("?")[0] || "/";
}

function queryLang(req: IncomingMessage): "uz" | "ru" {
  const search = (req.url ?? "").split("?")[1] ?? "";
  const lang = new URLSearchParams(search).get("lang");
  return lang === "ru" ? "ru" : "uz";
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function branded(text: string, name: string) {
  return text.replaceAll("Express Go", name);
}

function listHtml(lines: string[]) {
  return `<ul>${lines.map((line) => `<li>${escapeHtml(line.replace(/^•\s*/, ""))}</li>`).join("")}</ul>`;
}

function paragraphHtml(lines: string[]) {
  if (lines.length === 0) return "";
  if (lines.every((line) => line.startsWith("• "))) return listHtml(lines);
  return `<p>${lines.map((line) => escapeHtml(line)).join("<br />")}</p>`;
}

function formatBody(raw: string): string {
  const blocks = raw.trim().split(/\n{2,}/);
  return blocks
    .map((block, index) => {
      const lines = block.split("\n").map((line) => line.trimEnd()).filter((line) => line.length > 0);
      const first = lines[0] ?? "";
      const rest = lines.slice(1);
      if (index === 0) {
        const title = `<h1>${escapeHtml(first)}</h1>`;
        const date = rest[0] && (rest[0].startsWith("Yangilangan sana") || rest[0].startsWith("Дата обновления"))
          ? `<p class="meta">${escapeHtml(rest[0])}</p>`
          : paragraphHtml(rest);
        return `${title}${date}`;
      }
      if (/^\d+\.\s/.test(first) || first === "Qisqacha" || first === "Кратко") {
        return `<h2>${escapeHtml(first)}</h2>${paragraphHtml(rest)}`;
      }
      if (first.startsWith("Yangilangan sana") || first.startsWith("Дата обновления")) {
        return `<p class="meta">${escapeHtml(first)}</p>${paragraphHtml(rest)}`;
      }
      return paragraphHtml(lines);
    })
    .join("");
}

function privacySource(app: PrivacyApp, lang: "uz" | "ru"): string {
  if (app === "probazar") return lang === "ru" ? PB_PRIVACY_RU : PB_PRIVACY_UZ;
  const name = APPS[app][lang];
  return branded(lang === "ru" ? PRIVACY_RU : PRIVACY_UZ, name);
}

export function privacyPage(app: PrivacyApp, lang: "uz" | "ru"): string {
  const name = APPS[app][lang];
  const body = formatBody(privacySource(app, lang));
  const title = lang === "ru" ? `Политика конфиденциальности (${name})` : `Maxfiylik siyosati (${name})`;
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root { color-scheme: light; }
    body { margin: 0; background: #f4f6fb; color: #101828; font-family: system-ui, sans-serif; line-height: 1.55; }
    main { max-width: 720px; margin: 0 auto; padding: 28px 20px 64px; }
    h1 { font-size: 28px; line-height: 1.25; margin: 0 0 8px; }
    h2 { font-size: 18px; margin: 28px 0 8px; }
    p, ul { margin: 0 0 14px; }
    .meta { color: #667085; font-size: 14px; }
    ul { padding-left: 1.2em; }
    li { margin: 0 0 6px; }
  </style>
</head>
<body>
  <main>${body}</main>
</body>
</html>`;
}

export function handlePrivacy(req: IncomingMessage, res: ServerResponse): boolean {
  const path = pathname(req).replace(/\/+$/, "") || "/";
  const match = /^\/privacy\/(expressgo|partner|probazar)$/.exec(path);
  if (!match) return false;
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
    });
    res.end();
    return true;
  }
  if (req.method !== "GET") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8", Allow: "GET" });
    res.end("Method not allowed.");
    return true;
  }
  const lang = queryLang(req);
  const html = privacyPage(match[1] as PrivacyApp, lang);
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "public, max-age=300",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(html);
  return true;
}
