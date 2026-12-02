import { randomInt } from "node:crypto";

const inbox = new Map<string, string>();

function digits(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function otpConfigured(): "dev" | "usms" | "eskiz" | "webhook" | "off" {
  if (process.env.EG_OTP_DEV === "1") return "dev";
  if (process.env.USMS_LIVE === "1") {
    if (process.env.USMS_LOGIN?.trim() && process.env.USMS_SECRET?.trim()) return "usms";
    return "off";
  }
  if (process.env.ESKIZ_EMAIL?.trim() && process.env.ESKIZ_SECRET?.trim()) return "eskiz";
  if (process.env.SMS_WEBHOOK_URL?.trim()) return "webhook";
  return "off";
}

export const SMS_TEST_CODE = "1234";

/** USMS_LIVE=1 yoki ESKIZ_LIVE=1 bo'lmaguncha SMS ketmaydi, kod 1234. */
export function smsTestMode(): boolean {
  if (process.env.EG_OTP_DEV === "1") return false;
  if (process.env.USMS_LIVE === "1") return false;
  return process.env.ESKIZ_LIVE !== "1";
}

/** Haqiqiy SMS uchun 5 xona. Sinov kodi alohida, 1234. */
export function makeOtpCode(): string {
  return String(randomInt(0, 100_000)).padStart(5, "0");
}

function maskPhone(phone: string): string {
  const value = digits(phone);
  if (value.length < 6) return "***";
  return `${value.slice(0, 3)}***${value.slice(-2)}`;
}

/** Haqiqiy SMS yo'q. Sinov rejimi alohida: EG_OTP_DEV=1. Kod javobga yozilmaydi. */
export async function sendLoginCode(phone: string, code: string): Promise<void> {
  const mode = otpConfigured();
  if (mode === "off") {
    throw new Error("SMS sozlanmagan. Kirish kodi yuborilmadi.");
  }
  if (mode === "dev") {
    inbox.set(digits(phone), code);
    console.log(`[Express Go][otp-dev] ${maskPhone(phone)} uchun sinov kodi saqlandi. Bu SMS emas.`);
    return;
  }
  if (mode === "usms") {
    await sendUsms(digits(phone), code);
    return;
  }
  if (mode === "eskiz") {
    await sendEskiz(digits(phone), code);
    return;
  }
  const url = process.env.SMS_WEBHOOK_URL?.trim() ?? "";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const secret = process.env.SMS_WEBHOOK_TOKEN?.trim();
  if (secret) headers.Authorization = `Bearer ${secret}`;
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ phone: digits(phone), code }),
  });
  if (!response.ok) {
    throw new Error("SMS yuborilmadi.");
  }
}

const USMS_SEND = "https://usms.uz/api/v1/send";

function usmsPhone(phone: string): string {
  const value = digits(phone);
  const local = value.startsWith("998") && value.length === 12 ? value.slice(3) : value;
  if (local.length !== 9) throw new Error("Telefon raqamini to'liq yozing.");
  return `998${local}`;
}

function usmsEnv(name: string): string {
  const value = process.env[name]?.trim() ?? "";
  if (!value) throw new Error("SMS sozlanmagan. Kirish kodi yuborilmadi.");
  return value;
}

async function sendUsms(phone: string, code: string): Promise<void> {
  if (!/^\d{5}$/.test(code)) throw new Error("Kod noto'g'ri.");
  const templateId = Number(usmsEnv("USMS_TEMPLATE_ID"));
  if (!Number.isInteger(templateId) || templateId <= 0) throw new Error("SMS sozlanmagan. Kirish kodi yuborilmadi.");
  const param = process.env.USMS_CODE_PARAM?.trim() || "code";
  const response = await fetch(USMS_SEND, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(60_000),
    headers: {
      Authorization: `Bearer ${usmsEnv("USMS_LOGIN")}:${usmsEnv("USMS_SECRET")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      phone: usmsPhone(phone),
      from: usmsEnv("USMS_FROM"),
      template_id: templateId,
      params: { [param]: code },
    }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error("SMS yuborilmadi.");
  let payload: { id?: number };
  try {
    payload = JSON.parse(text) as { id?: number };
  } catch {
    throw new Error("SMS yuborilmadi.");
  }
  if (!payload.id) throw new Error("SMS yuborilmadi.");
}

const ESKIZ_LOGIN = "https://notify.eskiz.uz/api/auth/login";
const ESKIZ_SEND = "https://notify.eskiz.uz/api/message/sms/send";

let eskizToken = "";
let eskizTokenUntil = 0;

async function eskizAccessToken(force: boolean): Promise<string> {
  if (!force && eskizToken && eskizTokenUntil > Date.now()) return eskizToken;
  const email = process.env.ESKIZ_EMAIL?.trim() ?? "";
  const secret = process.env.ESKIZ_SECRET?.trim() ?? "";
  const response = await fetch(ESKIZ_LOGIN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ email, password: secret }),
  });
  const payload = (await response.json().catch(() => null)) as { data?: { token?: string } } | null;
  const token = payload?.data?.token?.trim() ?? "";
  if (!response.ok || !token) throw new Error("SMS yuborilmadi.");
  eskizToken = token;
  eskizTokenUntil = Date.now() + 20 * 24 * 60 * 60 * 1000;
  return token;
}

async function sendEskiz(phone: string, code: string): Promise<void> {
  const from = process.env.ESKIZ_FROM?.trim() || "4546";
  const message = `Express Go kirish kodi: ${code}`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const token = await eskizAccessToken(attempt > 0);
    const response = await fetch(ESKIZ_SEND, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ mobile_phone: phone, message, from }),
    });
    if (response.status === 401 && attempt === 0) {
      eskizToken = "";
      eskizTokenUntil = 0;
      continue;
    }
    if (!response.ok) throw new Error("SMS yuborilmadi.");
    return;
  }
  throw new Error("SMS yuborilmadi.");
}

/** Faqat EG_OTP_DEV=1. HTTP javobiga chiqarilmaydi. */
export function readDevOtp(phone: string): string | null {
  if (process.env.EG_OTP_DEV !== "1") return null;
  return inbox.get(digits(phone)) ?? null;
}
