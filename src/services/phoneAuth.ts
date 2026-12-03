import type { ConfirmationResult } from "@react-native-firebase/auth";

type AuthModule = typeof import("@react-native-firebase/auth");

export class PhoneAuthError extends Error {
  constructor(
    readonly key: string,
    readonly detail = "",
  ) {
    super(key);
  }
}

export function toE164(masked: string): string {
  return `+${masked.replace(/\D/g, "")}`;
}

function loadAuth(): AuthModule {
  try {
    return require("@react-native-firebase/auth") as AuthModule;
  } catch {
    throw new PhoneAuthError("auth.sms_native");
  }
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error ?? "");
}

function asCode(error: unknown): string {
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string" && error.code && error.code !== "auth/unknown") {
    return error.code;
  }
  const embedded = errorText(error).match(/\[(auth\/[a-z0-9-]+)\]/i);
  if (embedded?.[1]) return embedded[1];
  if (/RNFB|native module|not found/i.test(errorText(error))) return "auth/native-missing";
  return "";
}

function errorDetail(error: unknown, code: string): string {
  const record = error && typeof error === "object" ? (error as Record<string, unknown>) : null;
  const message = errorText(error).replace(/\s+/g, " ").trim();
  const native = record && typeof record.nativeErrorMessage === "string" ? record.nativeErrorMessage.replace(/\s+/g, " ").trim() : "";
  const lines = [code, message, native && native !== message ? native : ""].filter(Boolean);
  return lines.join("\n").slice(0, 400);
}

function mapError(error: unknown, fallback: string): PhoneAuthError {
  if (error instanceof PhoneAuthError) return error;
  const code = asCode(error);
  const detail = errorDetail(error, code);
  if (code === "auth/native-missing") return new PhoneAuthError("auth.sms_native", detail);
  if (code === "auth/invalid-phone-number") return new PhoneAuthError("auth.bad_phone", detail);
  if (code === "auth/invalid-verification-code" || code === "auth/invalid-verification-id" || code === "auth/session-expired" || code === "auth/code-expired") {
    return new PhoneAuthError("auth.bad_code", detail);
  }
  if (code === "auth/too-many-requests" || code === "auth/quota-exceeded") return new PhoneAuthError("auth.sms_quota", detail);
  if (code === "auth/missing-client-identifier" || code === "auth/app-not-authorized") return new PhoneAuthError("auth.sms_sha", detail);
  return new PhoneAuthError(fallback, detail);
}

export async function sendLoginCode(masked: string): Promise<ConfirmationResult> {
  try {
    const authModule = loadAuth();
    const auth = authModule.getAuth();
    if (auth.currentUser) await authModule.signOut(auth);
    return await authModule.signInWithPhoneNumber(auth, toE164(masked));
  } catch (error) {
    throw mapError(error, "auth.sms_fail");
  }
}

export function watchVerifiedPhone(masked: string, onVerified: () => void): () => void {
  try {
    const authModule = loadAuth();
    const expected = masked.replace(/\D/g, "");
    return authModule.onAuthStateChanged(authModule.getAuth(), (user) => {
      const verified = user?.phoneNumber?.replace(/\D/g, "") ?? "";
      if (verified && verified === expected) onVerified();
    });
  } catch {
    return () => undefined;
  }
}

export async function confirmLoginCode(confirmation: ConfirmationResult, code: string): Promise<void> {
  try {
    await confirmation.confirm(code);
  } catch (error) {
    throw mapError(error, "auth.bad_code");
  }
}
