import { Alert, Linking } from "react-native";
import { t } from "../i18n";
import type { MapPoint } from "./distance";

function coord(point: MapPoint) {
  return `${point.lat.toFixed(6)},${point.lng.toFixed(6)}`;
}

async function openFirst(urls: string[]): Promise<void> {
  for (const url of urls) {
    try {
      if (await Linking.canOpenURL(url)) {
        await Linking.openURL(url);
        return;
      }
    } catch {
      // Keyingi variant.
    }
  }
  const fallback = urls[urls.length - 1];
  if (fallback) await Linking.openURL(fallback);
}

export async function openGoogleMaps(to: MapPoint, from?: MapPoint | null, address?: string): Promise<void> {
  const dest = coord(to);
  const query = address?.trim() ? encodeURIComponent(address.trim()) : dest;
  const dir = from
    ? `https://www.google.com/maps/dir/?api=1&origin=${coord(from)}&destination=${dest}&travelmode=driving`
    : `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`;
  await openFirst([
    `google.navigation:q=${dest}`,
    `comgooglemaps://?daddr=${dest}&directionsmode=driving`,
    dir,
    `https://www.google.com/maps/search/?api=1&query=${query}`,
  ]);
}

export async function openYandexMaps(to: MapPoint, from?: MapPoint | null): Promise<void> {
  const dest = coord(to);
  const rtext = from ? `${coord(from)}~${dest}` : `~${dest}`;
  const web = `https://yandex.ru/maps/?rtext=${rtext}&rtt=auto`;
  await openFirst([`yandexmaps://maps.yandex.ru/?rtext=${rtext}&rtt=auto`, `yandexnavi://build_route_on_map?lat_to=${to.lat}&lon_to=${to.lng}`, web]);
}

/** Tashqi Google yoki Yandex — tanlov. Ilova yo'q bo'lsa https ochiladi. */
export function openMapsChooser(to: MapPoint, address?: string, from?: MapPoint | null): void {
  Alert.alert(t("home.nav_title"), t("home.nav_pick"), [
    { text: t("home.nav_google"), onPress: () => void openGoogleMaps(to, from, address) },
    { text: t("home.nav_yandex"), onPress: () => void openYandexMaps(to, from) },
    { text: t("close"), style: "cancel" },
  ]);
}

export async function openRoute(point: MapPoint): Promise<void> {
  openMapsChooser(point);
}

export async function openRouteLine(from: MapPoint, to: MapPoint): Promise<void> {
  openMapsChooser(to, undefined, from);
}
