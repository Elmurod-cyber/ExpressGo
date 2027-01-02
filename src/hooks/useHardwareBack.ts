import { useEffect, useRef } from "react";
import { BackHandler, Platform } from "react-native";

export function useHardwareBack(handler: () => boolean, enabled = true) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (Platform.OS !== "android" || !enabled) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => handlerRef.current());
    return () => sub.remove();
  }, [enabled]);
}
