import assert from "node:assert/strict";
import test from "node:test";
import { createRpcServer } from "./rpcHttp";
import { privacyPage } from "./privacyHttp";

function listen(server: ReturnType<typeof createRpcServer>) {
  return new Promise<number>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve(typeof address === "object" && address ? address.port : 0);
    });
  });
}

test("privacy HTML matnni ilova siyosatidan yig'adi", () => {
  const html = privacyPage("expressgo", "uz");
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /<h1>Maxfiylik siyosati \(Express Go\)<\/h1>/);
  assert.match(html, /<li>Faqat xizmat ishlashi uchun zarur ma'lumotlar to'planadi\.<\/li>/);
  assert.match(html, /<h2>1\. Ma'lumot operatori va aloqa<\/h2>/);
  assert.match(html, /Render/);
  assert.match(html, /Supabase/);
  assert.match(html, /Expo push/);
  assert.match(html, /Firebase Cloud Messaging/);
  assert.match(html, /USMS/);
  assert.match(html, /service provider/);
  assert.match(html, /Google Play Data safety/);
  assert.doesNotMatch(html, /email manzili yig'iladi/i);
  assert.equal(html.includes("<script"), false);
});

test("ProBazar privacy sahifasida Expo push va Firebase yo'q", () => {
  const uz = privacyPage("probazar", "uz");
  assert.match(uz, /<h1>Maxfiylik siyosati \(ProBazar\)<\/h1>/);
  assert.match(uz, /Render/);
  assert.match(uz, /Supabase/);
  assert.match(uz, /USMS/);
  assert.match(uz, /Eskiz/);
  assert.match(uz, /Telegram/);
  assert.match(uz, /mahalliy/);
  assert.doesNotMatch(uz, /Expo push/);
  assert.doesNotMatch(uz, /Firebase/);
  const ru = privacyPage("probazar", "ru");
  assert.match(ru, /Политика конфиденциальности \(ProBazar\)/);
  assert.doesNotMatch(ru, /Expo push/);
  assert.doesNotMatch(ru, /Firebase/);
});

test("privacy route'lari HTML qaytaradi", async () => {
  const server = createRpcServer();
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;
  try {
    const pages = [
      ["/privacy/expressgo", "Express Go"],
      ["/privacy/partner", "Express Go Partner"],
      ["/privacy/probazar", "ProBazar"],
    ] as const;
    for (const [path, name] of pages) {
      const res = await fetch(`${base}${path}`);
      assert.equal(res.status, 200);
      assert.match(res.headers.get("content-type") ?? "", /text\/html/);
      const html = await res.text();
      assert.match(html, new RegExp(`Maxfiylik siyosati \\(${name}\\)`));
      assert.match(html, /Elmurod Abdurakhmonov/);
    }
    const ru = await fetch(`${base}/privacy/probazar?lang=ru`);
    assert.equal(ru.status, 200);
    assert.match(await ru.text(), /Политика конфиденциальности \(ProBazar\)/);

    const missing = await fetch(`${base}/privacy/unknown`);
    assert.equal(missing.status, 404);
  } finally {
    server.close();
  }
});
