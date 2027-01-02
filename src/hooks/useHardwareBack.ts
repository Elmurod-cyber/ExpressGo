import { useEffect } from "react";
import { BackHandler, Platform } from "react-native";

/**
 * Android Назад. Handler true qaytarsa oyna yopiladi, false qaytarsa ilova yopiladi.
 * Oxirgi ulangan handler birinchi ishlaydi.
 */
export function useHardwareBack(handler: () => boolean) {
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", handler);
    return () => sub.remove();
  }, [handler]);
}
