import { useEffect } from "react";
import { AppState } from "react-native";
import * as Location from "expo-location";
import { api } from "../services/api";
import { stopBackgroundGps } from "../services/backgroundGps";
import { isDemoToken } from "../services/demoAuth";
import { getSessionToken } from "../services/sessionToken";
import type { CourierBoard } from "../types";

/** Xarita UI'siz GPS va board poll. Asosiy ekrandan Maps olib tashlansa ham joylashuv ketadi. */
export function useCourierHeartbeat(
  userId: string | undefined,
  onBoard: (board: CourierBoard) => void,
) {
  useEffect(() => {
    void stopBackgroundGps();
  }, []);

  useEffect(() => {
    if (!userId || isDemoToken(getSessionToken())) return;
    const id = userId;
    let cancelled = false;

    async function beat() {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== "granted" || cancelled) return;
        const here = await Location.getCurrentPositionAsync({});
        if (cancelled) return;
        const next = await api.pingLocation(id, here.coords.latitude, here.coords.longitude, AppState.currentState === "active");
        if (!cancelled) onBoard(next);
      } catch {
        if (cancelled) return;
        try {
          const next = await api.getCourierBoard(id, AppState.currentState === "active");
          if (!cancelled) onBoard(next);
        } catch {
          // Keyingi urinishda.
        }
      }
    }

    void beat();
    const gps = setInterval(() => void beat(), 10_000);
    const poll = setInterval(() => {
      void api.getCourierBoard(id, AppState.currentState === "active").then((next) => {
        if (!cancelled) onBoard(next);
      });
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(gps);
      clearInterval(poll);
    };
  }, [userId, onBoard]);
}
