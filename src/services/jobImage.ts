import { Image } from "react-native";
import { createClient } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? "";
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
const bucket = "job-images";

function sizeOf(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

function bytesOf(base64: string): Uint8Array {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Qurilish rasmini siqib, ochiq `job-images` chelakka yuklaydi. Bazaga faqat https manzil yoziladi. */
export async function uploadJobImage(localUri: string): Promise<string> {
  if (!url || !key) throw new Error("Rasm saqlanmadi. Supabase sozlanmagan.");
  const ImageManipulator = await import("expo-image-manipulator");
  const size = await sizeOf(localUri).catch(() => null);
  const actions = size && size.width > 1024 ? [{ resize: { width: 1024 } }] : [];
  const image = await ImageManipulator.manipulateAsync(localUri, actions, {
    compress: 0.7,
    format: ImageManipulator.SaveFormat.JPEG,
    base64: true,
  });
  if (!image.base64) throw new Error("Rasm siqilmadi.");
  const supabase = createClient(url, key);
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  const { error } = await supabase.storage.from(bucket).upload(path, bytesOf(image.base64), {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
