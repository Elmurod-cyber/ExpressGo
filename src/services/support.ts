import { Linking } from "react-native";

/** Hamkor ilovasidagi yagona dispetcher aloqasi. To'lov rekviziti emas. */
export const SUPPORT_TG = "https://t.me/mobil_texnik_uz";
export const SUPPORT_TG_LABEL = "@mobil_texnik_uz";
export const SUPPORT_PHONE = "+998902081155";
export const SUPPORT_PHONE_LABEL = "+998 (90) 208-11-55";

export function openSupportTelegram(): Promise<void> {
  return Linking.openURL(SUPPORT_TG);
}

export function callSupport(): Promise<void> {
  return Linking.openURL(`tel:${SUPPORT_PHONE}`);
}
