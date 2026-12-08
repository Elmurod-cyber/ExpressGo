export const SMS_TEST_CODE = "1234";

/** Play Console App Access. Render’da EG_REVIEW_PHONE / EG_REVIEW_OTP bilan almashtirish mumkin. */
const DEFAULT_REVIEW_PHONE = "998900000000";
const DEFAULT_REVIEW_OTP = "77889";

const inbox = new Map<string, string>();

function digits(phone: string): string {
  return phone.replace(/\D/g, "");
}

function reviewPhoneDigits(): string {
  const raw = digits(process.env.EG_REVIEW_PHONE ?? "");
  return raw.length >= 9 ? raw : DEFAULT_REVIEW_PHONE;
}

function reviewOtpDigits(): string {
  const raw = digits(process.env.EG_REVIEW_OTP ?? "");
  return raw.length >= 4 ? raw : DEFAULT_REVIEW_OTP;
}

function samePhone(a: string, b: string): boolean {
  const x = digits(a);
  const y = digits(b);
  if (x.length < 9 || y.length < 9) return false;
  if (x === y) return true;
  const long = x.length >= y.length ? x : y;
  const short = x.length >= y.length ? y : x;
  return long.length === short.length + 3 && long.startsWith("998") && long.slice(3) === short;
}

export function isReviewPhone(phone: string): boolean {
  return samePhone(phone, reviewPhoneDigits());
}

/** Moderator raqami uchun doimiy kod. Javobga chiqarilmaydi. */
export function reviewLoginCode(phone: string): string | null {
  return isReviewPhone(phone) ? reviewOtpDigits() : null;
}

export type OtpPlan = {
  code: string;
  sendSms: boolean;
  exposeTestCode: boolean;
};

export function planOtp(phone: string, liveCode: () => string): OtpPlan {
  const review = reviewLoginCode(phone);
  if (review) return { code: review, sendSms: false, exposeTestCode: false };
  if (smsTestMode()) return { code: SMS_TEST_CODE, sendSms: false, exposeTestCode: false };
  return { code: liveCode(), sendSms: true, exposeTestCode: false };
}

const SMS_COOLDOWN_MS = 60_000;
const SMS_DAY_LIMIT = 2;
const TASHKENT_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

type SmsBudget = { last: number; day: number; count: number };
const smsBudget = new Map<string, SmsBudget>();

export function resetSmsBudget(): void {
  smsBudget.clear();
}

function tashkentDay(now: number): number {
  return Math.floor((now + TASHKENT_MS) / DAY_MS);
}

/** 60 soniya va sutkasiga 2 ta SMS. Moderator raqami cheklanmaydi. */
export function assertSmsBudget(phone: string, now = Date.now()): void {
  if (isReviewPhone(phone)) return;
  const key = digits(phone);
  const row = smsBudget.get(key);
  if (!row) return;
  if (now - row.last < SMS_COOLDOWN_MS) throw new Error("Kod 1 daqiqadan keyin qayta yuboriladi.");
  if (row.day === tashkentDay(now) && row.count >= SMS_DAY_LIMIT) {
    throw new Error("Bugun SMS limiti tugadi. Ertaga urinib ko'ring.");
  }
}

export function noteSmsSent(phone: string, now = Date.now()): void {
  if (isReviewPhone(phone)) return;
  const key = digits(phone);
  const day = tashkentDay(now);
  const row = smsBudget.get(key);
  smsBudget.set(key, { last: now, day, count: row && row.day === day ? row.count + 1 : 1 });
}

/** USMS_LIVE=1 yoki ESKIZ_LIVE=1 bo'lmaguncha SMS ketmaydi, kod 1234. */
export function smsTestMode(): boolean {
  if (process.env.EG_OTP_DEV === "1") return false;
  if (process.env.USMS_LIVE === "1") return false;
  return process.env.ESKIZ_LIVE !== "1";
}

/** Haqiqiy SMS uchun 5 xona. Sinov kodi alohida, 1234. Node kutubxonasiga tegmaydi. */
export function makeOtpCode(): string {
  const max = 100_000;
  const cryptoObj = globalThis.crypto;
  if (cryptoObj?.getRandomValues) {
    const buf = new Uint32Array(1);
    cryptoObj.getRandomValues(buf);
    return String(buf[0] % max).padStart(5, "0");
  }
  return String(Math.floor(Math.random() * max)).padStart(5, "0");
}

/** Faqat EG_OTP_DEV=1. Telefon paketi node:crypto ni yuklamasligi uchun shu yerda. */
export function rememberDevOtp(phone: string, code: string): void {
  inbox.set(digits(phone), code);
}

/** Faqat EG_OTP_DEV=1. HTTP javobiga chiqarilmaydi. */
export function readDevOtp(phone: string): string | null {
  if (process.env.EG_OTP_DEV !== "1") return null;
  return inbox.get(digits(phone)) ?? null;
}
