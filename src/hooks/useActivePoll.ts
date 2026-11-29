import { useEffect } from "react";
import { AppState } from "react-native";

/** Ekran yopilganda va ilova orqaga tushganda so'rovni to'xtatadi. */
export function useActivePoll(run: () => void, ms: number, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (!timer) return;
      clearInterval(timer);
      timer = null;
    };
    const start = () => {
      if (timer || AppState.currentState !== "active") return;
      timer = setInterval(run, ms);
    };
    start();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") start();
      else stop();
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [enabled, ms, run]);
}
