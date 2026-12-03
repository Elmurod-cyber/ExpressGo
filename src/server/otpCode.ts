export const SMS_TEST_CODE = "1234";

const inbox = new Map<string, string>();

function digits(phone: string): string {
  return phone.replace(/\D/g, "");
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
