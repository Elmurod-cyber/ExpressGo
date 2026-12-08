import { createClient } from "@supabase/supabase-js";
import { compressImage } from "./compressImage";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? "";
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
const bucket = "job-images";

/** Qurilish rasmini siqib, ochiq `job-images` chelakka yuklaydi. Bazaga faqat https manzil yoziladi. */
export async function uploadJobImage(localUri: string): Promise<string> {
  if (!url || !key) throw new Error("Rasm saqlanmadi. Supabase sozlanmagan.");
  const image = await compressImage(localUri);
  const supabase = createClient(url, key);
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${image.ext}`;
  const binary = globalThis.atob(image.base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType: image.mime,
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
