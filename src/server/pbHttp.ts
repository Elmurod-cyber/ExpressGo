import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import { canonicalRole, type AppClient } from "./appClient";
import { makeOtpCode, reviewLoginCode, sendLoginCode, smsTestMode, SMS_TEST_CODE } from "./sms";
import { pbDelete, pbHash, pbId, pbList, pbPut, pbToken } from "./pbStore";
import { writeJson } from "./rpcHttp";

const OTP_MS = 10 * 60 * 1000;
const SMS_CODE_MS = 3 * 60 * 1000;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const DEMO_CODE = "0000";

type PbUser = {
  id: string;
  role: "retailer" | "wholesaler" | "staff";
  name: string;
  phone: string;
  businessName: string;
  region: string;
  district: string;
  sellerId: string;
  shopId: string;
};

function digits(phone: string) {
  let value = phone.replace(/\D/g, "");
  if (value.startsWith("998") && value.length > 9) value = value.slice(3);
  return value.slice(-9);
}

export function reviewPhones() {
  const extra = (process.env.PB_REVIEW_PHONES ?? "")
    .split(/[,;\s]+/)
    .map((item: string) => digits(item))
    .filter((item: string) => item.length === 9);
  return new Set(["712001010", "901112233", ...extra]);
}

function syncReads() {
  return process.env.PB_SYNC === "1";
}

function offline(res: ServerResponse) {
  writeJson(res, 503, { error: "offline" });
}

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {} as Record<string, unknown>;
  return JSON.parse(text) as Record<string, unknown>;
}

async function users() {
  const rows = await pbList("users");
  return rows.map((row) => row.body as unknown as PbUser);
}

async function actorFrom(req: IncomingMessage): Promise<PbUser | null> {
  const header = req.headers.authorization ?? "";
  const value = Array.isArray(header) ? header[0] : header;
  const match = /^Bearer\s+(\S+)/i.exec(value);
  if (!match) return null;
  const sessions = await pbList("sessions");
  const session = sessions.find((row) => row.body.tokenHash === pbHash(match[1]));
  if (!session || Number(session.body.expiresAt) < Date.now()) return null;
  return (await users()).find((user) => user.id === session.body.userId) ?? null;
}

async function issueSession(user: PbUser) {
  const token = pbToken();
  await pbPut("sessions", pbHash(token), { tokenHash: pbHash(token), userId: user.id, expiresAt: Date.now() + SESSION_MS });
  return { token, user };
}

function asRole(value: unknown, fallback: PbUser["role"]): PbUser["role"] {
  const role = canonicalRole(typeof value === "string" ? value : fallback);
  if (role === "wholesaler" || role === "staff" || role === "retailer") return role;
  return fallback;
}

export async function handlePb(req: IncomingMessage, res: ServerResponse, path: string) {
  const method = req.method ?? "GET";
  if (method === "POST" && path === "/catalog/stock") {
    const user = await actorFrom(req);
    if (!user) {
      writeJson(res, 401, { error: "Sessiya yo‘q." });
      return;
    }
    if (user.role !== "wholesaler" && user.role !== "staff") {
      writeJson(res, 403, { error: "Omborni faqat do‘kon o‘zgartiradi." });
      return;
    }
    const body = await readBody(req);
    const items = Array.isArray(body.items) ? body.items : [];
    const products = await pbList("products");
    for (const item of items) {
      const row = item as { productId?: string; qty?: number };
      const product = products.find((entry) => entry.id === row.productId);
      if (!product) continue;
      const owner = String(product.body.wholesalerId ?? "");
      if (owner !== user.sellerId && owner !== user.id) continue;
      const stock = Number(product.body.stock ?? 0);
      const qty = Number(row.qty ?? 0);
      const next = body.direction === "restore" ? stock + qty : Math.max(0, stock - qty);
      await pbPut("products", product.id, { ...product.body, stock: next });
    }
    if (!syncReads()) {
      offline(res);
      return;
    }
    const fresh = await pbList("products");
    writeJson(res, 200, { products: fresh.filter((row) => row.body.wholesalerId === user.sellerId || row.body.wholesalerId === user.id).map((row) => row.body) });
    return;
  }

  const keepsLocal =
    path.startsWith("/orders") ||
    path.startsWith("/chat") ||
    path.startsWith("/favorites") ||
    path.startsWith("/catalog") ||
    path.startsWith("/media");
  if (keepsLocal && !syncReads()) {
    offline(res);
    return;
  }

  if (!syncReads() && path !== "/health") {
    writeJson(res, 404, { error: "Topilmadi." });
    return;
  }
  if (path === "/health") {
    writeJson(res, 200, { ok: true, service: "probazar" });
    return;
  }
  writeJson(res, 404, { error: "Topilmadi." });
}

export async function handlePbAuth(req: IncomingMessage, res: ServerResponse, path: string, app: AppClient) {
  if (app !== "probazar") {
    writeJson(res, 403, { error: "Bu yo‘l faqat ProBazar uchun." });
    return;
  }
  const method = req.method ?? "GET";
  if (method === "GET" && path === "/accounts") {
    const user = await actorFrom(req);
    if (!user) {
      writeJson(res, 401, { error: "Sessiya yo‘q." });
      return;
    }
    const list = (await users()).filter((item) => digits(item.phone) === digits(user.phone) || (item.shopId && item.shopId === user.shopId));
    writeJson(res, 200, { users: list });
    return;
  }
  if (method === "POST" && path === "/login-account") {
    const user = await actorFrom(req);
    if (!user) {
      writeJson(res, 401, { error: "Sessiya yo‘q." });
      return;
    }
    const body = await readBody(req);
    const target = (await users()).find((item) => item.id === body.userId);
    const sameShop = Boolean(target && user.shopId && target.shopId === user.shopId);
    const samePhone = Boolean(target && digits(target.phone) === digits(user.phone));
    if (!target || (!sameShop && !samePhone)) {
      writeJson(res, 403, { error: "Bu hisobga o‘tib bo‘lmaydi." });
      return;
    }
    writeJson(res, 200, await issueSession(target));
    return;
  }
  if (method === "POST" && path === "/complete-profile") {
    const user = await actorFrom(req);
    if (!user) {
      writeJson(res, 401, { error: "Sessiya yo‘q." });
      return;
    }
    if (String(user.businessName ?? "").trim()) {
      writeJson(res, 409, { error: "Profil allaqachon to‘ldirilgan." });
      return;
    }
    const body = await readBody(req);
    const name = String(body.name ?? "").trim();
    const businessName = String(body.businessName ?? "").trim();
    if (!name || !businessName) {
      writeJson(res, 400, { error: "Ism va do‘kon nomini yozing." });
      return;
    }
    user.name = name;
    user.businessName = businessName;
    user.role = asRole(body.role, user.role);
    user.sellerId = user.sellerId || user.id;
    await pbPut("users", user.id, { ...user });
    writeJson(res, 200, { user });
    return;
  }
  if (method === "POST" && path === "/send-code") {
    const body = await readBody(req);
    const phone = digits(String(body.phone ?? ""));
    if (phone.length !== 9) {
      writeJson(res, 400, { error: "Raqamni to‘liq yozing." });
      return;
    }
    const review = reviewLoginCode(phone);
    const code = review ?? makeOtpCode();
    if (!review) await sendLoginCode(phone, code, "probazar");
    await pbPut("otps", phone, { phone, codeHash: pbHash(code), altHash: "", expiresAt: Date.now() + SMS_CODE_MS });
    writeJson(res, 200, { ok: true });
    return;
  }
  if (method === "POST" && (path === "/login" || path === "/register")) {
    const body = await readBody(req);
    const phone = digits(String(body.phone ?? ""));
    const typed = String(body.code ?? "").replace(/\D/g, "");
    const rows = await pbList("otps");
    const otp = rows.find((row) => row.id === phone);
    const hash = pbHash(typed);
    const matches = Boolean(otp && otp.body.codeHash === hash && Number(otp.body.expiresAt) > Date.now());
    if (!matches) {
      writeJson(res, 400, { error: "Kod noto‘g‘ri yoki muddati o‘tgan." });
      return;
    }
    const role = asRole(body.role, "retailer");
    const existing = (await users()).find((item) => digits(item.phone) === phone && item.role === role);
    const profileOpen = path === "/login" && !String(existing?.businessName ?? "").trim();
    if (!profileOpen) await pbDelete("otps", phone);
    if (existing && path === "/register") {
      const name = String(body.name ?? "").trim();
      const businessName = String(body.businessName ?? "").trim();
      if (name && businessName && !String(existing.businessName ?? "").trim()) {
        existing.name = name;
        existing.businessName = businessName;
        const region = String(body.region ?? "").trim();
        const district = String(body.district ?? "").trim();
        if (region) existing.region = region;
        if (district) existing.district = district;
        await pbPut("users", existing.id, { ...existing });
      }
    }
    const user: PbUser = existing ?? {
      id: pbId(),
      role,
      name: String(body.name ?? "Mijoz"),
      phone,
      businessName: String(body.businessName ?? ""),
      region: String(body.region ?? "Toshkent"),
      district: String(body.district ?? "Chilonzor"),
      sellerId: "",
      shopId: "",
    };
    user.sellerId = user.sellerId || user.id;
    await pbPut("users", user.id, { ...user });
    writeJson(res, 200, await issueSession(user));
    return;
  }
  if (method === "POST" && path === "/telegram/start") {
    const body = await readBody(req);
    const phone = digits(String(body.phone ?? ""));
    const username = pbBotUsername();
    if (phone.length !== 9) {
      writeJson(res, 400, { error: "Raqamni to‘liq yozing." });
      return;
    }
    if (!username) {
      writeJson(res, 503, { error: "Telegram bot hali ulanmagan." });
      return;
    }
    const id = randomBytes(9).toString("hex");
    const row: PbLoginChallenge = { id, phone, chatId: null, confirmed: false, expiresAt: Date.now() + OTP_MS };
    await pbPut(PB_LOGIN, id, { ...row });
    writeJson(res, 200, { id, username });
    return;
  }
  if (method === "GET" && path === "/telegram/status") {
    const row = await readPbChallenge(requestId(req, {}));
    if (!row || Date.now() > row.expiresAt) {
      writeJson(res, 200, { state: "expired" });
      return;
    }
    writeJson(res, 200, { state: row.confirmed ? "confirmed" : "wait" });
    return;
  }
  if (method === "POST" && path === "/telegram/finish") {
    const body = await readBody(req);
    const row = await readPbChallenge(requestId(req, body));
    if (!row || Date.now() > row.expiresAt || !row.confirmed) {
      writeJson(res, 400, { error: "Avval Telegramda raqamni yuboring." });
      return;
    }
    const phone = digits(row.phone);
    const existing = (await users()).find((item) => digits(item.phone) === phone);
    if (existing) {
      writeJson(res, 200, await issueSession(existing));
      return;
    }
    const review = reviewPhones().has(phone);
    const allowDevOtp = process.env.NODE_ENV !== "production";
    const test = review || (smsTestMode() && allowDevOtp);
    const registerCode = test ? (review ? DEMO_CODE : SMS_TEST_CODE) : makeOtpCode();
    await pbPut("otps", phone, {
      phone,
      codeHash: pbHash(registerCode),
      altHash: review && allowDevOtp ? pbHash(SMS_TEST_CODE) : "",
      expiresAt: Date.now() + OTP_MS,
    });
    writeJson(res, 200, { needsRegister: true, phone });
    return;
  }
  writeJson(res, 404, { error: "Topilmadi." });
}

const PB_LOGIN = "login_challenges";

type PbLoginChallenge = {
  id: string;
  phone: string;
  chatId: number | null;
  confirmed: boolean;
  expiresAt: number;
};

function pbBotUsername() {
  const username = (process.env.PB_TELEGRAM_BOT_USERNAME ?? process.env.TELEGRAM_LOGIN_BOT_USERNAME ?? "")
    .trim()
    .replace(/^@/, "");
  return /^[A-Za-z0-9_]{5,32}$/.test(username) ? username : "";
}

function requestId(req: IncomingMessage, body: Record<string, unknown>) {
  const raw = req.url ?? "";
  const query = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : "";
  return String(body.id ?? new URLSearchParams(query).get("id") ?? "").trim();
}

async function readPbChallenge(id: string): Promise<PbLoginChallenge | null> {
  if (!id) return null;
  const rows = await pbList(PB_LOGIN);
  const row = rows.find((item) => item.id === id);
  return row ? (row.body as unknown as PbLoginChallenge) : null;
}

export async function attachPbLoginChat(id: string, chatId: number) {
  const row = await readPbChallenge(id.trim());
  if (!row || Date.now() > row.expiresAt || row.confirmed) return false;
  row.chatId = chatId;
  await pbPut(PB_LOGIN, row.id, { ...row });
  return true;
}

export async function confirmPbLoginContact(chatId: number, phone: string, own: boolean): Promise<"ok" | "mismatch" | "missing"> {
  if (!own) return "mismatch";
  const rows = await pbList(PB_LOGIN);
  const row = rows
    .map((item) => item.body as unknown as PbLoginChallenge)
    .find((item) => item.chatId === chatId && !item.confirmed && Date.now() <= item.expiresAt);
  if (!row) return "missing";
  if (digits(row.phone) !== digits(phone)) return "mismatch";
  row.confirmed = true;
  await pbPut(PB_LOGIN, row.id, { ...row });
  return "ok";
}
