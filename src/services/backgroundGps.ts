import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { hydrateApp } from "../server/persist";
import type { CourierBoard } from "../types";
import { api } from "./api";
import { alertBackgroundOffer } from "./push";
import { setSessionToken } from "./sessionToken";

const TASK = "expressgo-partner-courier-gps";
const COURIER_KEY = "expressgo.partner.v1.bgCourier";
const OFFER_KEY = "expressgo.partner.v1.bgOffer";

export type BackgroundGps = "on" | "denied" | "unsupported";

type TaskData = { locations?: Location.LocationObject[] };

/** Global darajada bo'lishi shart: fonda ilova ekransiz ko'tariladi. */
if (Platform.OS === "ios" || Platform.OS === "android") {
  TaskManager.defineTask<TaskData>(TASK, async ({ data, error, executionInfo }) => {
    if (error || executionInfo.appState === "active") return;
    const last = data?.locations?.[data.locations.length - 1];
    if (!last) return;
    try {
      const snap = await hydrateApp();
      if (snap?.token) setSessionToken(snap.token);
      const courierId = await AsyncStorage.getItem(COURIER_KEY);
      if (!courierId) return;
      const board = await api.pingLocation(courierId, last.coords.latitude, last.coords.longitude, false);
      await showAsleepOffer(board);
    } catch {
      // Keyingi joylashuvda qayta urinadi.
    }
  });
}

async function showAsleepOffer(board: CourierBoard) {
  const offer = board.ping ?? board.errandPing;
  if (!offer?.id) return;
  const previous = await AsyncStorage.getItem(OFFER_KEY);
  if (previous === offer.id) return;
  const body = "dropoff" in offer && offer.dropoff ? `${offer.pickup} → ${offer.dropoff}` : offer.item;
  await alertBackgroundOffer("Yangi Buyurtma!", body, offer.id);
  await AsyncStorage.setItem(OFFER_KEY, offer.id);
}

export async function startBackgroundGps(_courierId: string): Promise<BackgroundGps> {
  await stopBackgroundGps();
  return "unsupported";
}

export async function stopBackgroundGps() {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return;
  try {
    await AsyncStorage.removeItem(COURIER_KEY);
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) {
      await Location.stopLocationUpdatesAsync(TASK);
    }
  } catch {
    // Task ro'yxatda yo'q.
  }
}
