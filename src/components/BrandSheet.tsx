import { useEffect, useRef, useState } from "react";
import { Animated, Linking, Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "../context/Session";
import { useNight } from "../services/theme";
import { BrandMark } from "./BrandMark";
import { Screen } from "./Screen";
import { ThemeSwitch } from "./ThemeSwitch";

const SUPPORT_TEL = "tel:+998902081155";
const SUPPORT_LABEL = "+998 (90) 208-11-55";

export function BrandSheet() {
  const t = useT();
  const night = useNight();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [doc, setDoc] = useState<"terms" | "privacy" | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const version = Constants.expoConfig?.version ?? "1.0.0";

  useEffect(() => {
    if (!open) return;
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [open, progress]);

  function close() {
    Animated.timing(progress, { toValue: 0, duration: 160, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setOpen(false);
    });
  }

  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Express Go">
        <BrandMark size={52} />
      </Pressable>
      <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
        <Pressable onPress={close} accessibilityRole="button" style={{ flex: 1 }}>
          <Animated.View
            style={{
              marginTop: insets.top + 8,
              marginLeft: 0,
              width: "72%",
              opacity: progress,
              transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-48, 0] }) }],
            }}
          >
            <Pressable
              accessibilityRole="none"
              className="bg-card px-5 py-5"
              style={{
                elevation: 8,
                borderTopLeftRadius: 0,
                borderBottomLeftRadius: 0,
                borderTopRightRadius: 28,
                borderBottomRightRadius: 28,
              }}
            >
              <View className="py-3">
                <Text className="text-sm font-bold text-ink">{t("brand.about")}</Text>
                <Text className="text-xs font-semibold text-muted">Express Go · {t("brand.version", { version })}</Text>
              </View>
              <View className={`my-1 h-px ${night ? "bg-white/10" : "bg-slate-100"}`} />
              <Pressable onPress={() => setDoc("terms")} accessibilityRole="button" className="flex-row items-center py-3">
                <Ionicons name="document-text-outline" size={18} color="#98A2B3" />
                <Text className="ml-3 flex-1 text-sm font-bold text-ink">{t("auth.terms_title")}</Text>
              </Pressable>
              <View className={`my-1 h-px ${night ? "bg-white/10" : "bg-slate-100"}`} />
              <Pressable onPress={() => setDoc("privacy")} accessibilityRole="button" className="flex-row items-center py-3">
                <Ionicons name="shield-checkmark-outline" size={18} color="#98A2B3" />
                <Text className="ml-3 flex-1 text-sm font-bold text-ink">{t("auth.privacy_title")}</Text>
              </Pressable>
              <View className={`my-1 h-px ${night ? "bg-white/10" : "bg-slate-100"}`} />
              <View className="flex-row items-center justify-between py-3">
                <Text className="text-sm font-bold text-ink">{t("brand.theme")}</Text>
                <ThemeSwitch compact />
              </View>
              <View className={`my-1 h-px ${night ? "bg-white/10" : "bg-slate-100"}`} />
              <Pressable
                onPress={() => {
                  close();
                  void Linking.openURL(SUPPORT_TEL);
                }}
                accessibilityRole="button"
                className="flex-row items-center py-3"
              >
                <Ionicons name="call" size={18} color="#FF8A00" />
                <View className="ml-3 min-w-0 flex-1">
                  <Text className="text-sm font-bold text-ink">{t("brand.contact")}</Text>
                  <Text className="text-xs font-semibold text-muted">{SUPPORT_LABEL}</Text>
                </View>
              </Pressable>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
      <Modal visible={doc != null} animationType="slide" onRequestClose={() => setDoc(null)}>
        <Screen compact>
          <View className="px-5 pb-10 pt-2">
            <Pressable onPress={() => setDoc(null)} accessibilityRole="button" accessibilityLabel={t("close")} className="h-10 w-10 items-center justify-center">
              <Ionicons name="chevron-back" size={22} color="#98A2B3" />
            </Pressable>
            <Text className="mt-4 text-2xl font-bold text-ink">{doc === "privacy" ? t("auth.privacy_title") : t("auth.terms_title")}</Text>
            <Text className="mt-4 text-base leading-6 text-ink">{doc === "privacy" ? t("auth.privacy_body") : t("auth.terms_body")}</Text>
          </View>
        </Screen>
      </Modal>
    </>
  );
}
