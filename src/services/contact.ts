import { Linking } from "react-native";

export function digitsPhone(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("998") && digits.length >= 12) return digits.slice(0, 12);
  if (digits.length === 9) return `998${digits}`;
  return digits;
}

export function phoneCanDial(raw: string): boolean {
  if (!raw.trim() || raw.includes("*")) return false;
  return digitsPhone(raw).length >= 12;
}

export function callPhone(raw: string): Promise<void> {
  const digits = digitsPhone(raw);
  if (digits.length < 12) return Promise.resolve();
  return Linking.openURL(`tel:+${digits}`);
}

export function openPhoneTelegram(raw: string): Promise<void> {
  const digits = digitsPhone(raw);
  if (digits.length < 12) return Promise.resolve();
  return Linking.openURL(`https://t.me/+${digits}`);
}
