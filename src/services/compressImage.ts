import { Image } from "react-native";

export type CompressedImage = {
  uri: string;
  base64: string;
  mime: "image/webp" | "image/jpeg";
  ext: "webp" | "jpg";
};

function sizeOf(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

/** Rasmni 1024px gacha kichraytirib WebP (yoki JPEG) ga siqadi. */
export async function compressImage(localUri: string, maxWidth = 1024): Promise<CompressedImage> {
  const ImageManipulator = await import("expo-image-manipulator");
  const size = await sizeOf(localUri).catch(() => null);
  const actions = size && size.width > maxWidth ? [{ resize: { width: maxWidth } }] : [];
  async function save(format: "webp" | "jpeg") {
    return ImageManipulator.manipulateAsync(localUri, actions, {
      compress: 0.7,
      format: format === "webp" ? ImageManipulator.SaveFormat.WEBP : ImageManipulator.SaveFormat.JPEG,
      base64: true,
    });
  }
  try {
    const webp = await save("webp");
    if (webp.base64) return { uri: webp.uri, base64: webp.base64, mime: "image/webp", ext: "webp" };
  } catch {
    // Ayrim qurilmalar WebP saqlamaydi.
  }
  const jpeg = await save("jpeg");
  if (!jpeg.base64) throw new Error("Rasm siqilmadi.");
  return { uri: jpeg.uri, base64: jpeg.base64, mime: "image/jpeg", ext: "jpg" };
}
