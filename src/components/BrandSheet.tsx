import { useEffect, useRef, useState } from "react";
import { Animated, Linking, Modal, Platform, Pressable, Text, View } from "react-native";
import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "../context/Session";
import { useNight } from "../services/theme";
import { BrandMark } from "./BrandMark";
import { SUPPORT_TG, SUPPORT_TG_LABEL } from "../services/support";
import { LegalDocScreen, type LegalDoc } from "./LegalDocScreen";
import { ThemeSwitch } from "./ThemeSwitch";

export function BrandSheet({ size = 52 }: { size?: number }) {
  const { t } = useSession();
  const night = useNight();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [doc, setDoc] = useState<LegalDoc | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const version = Constants.expoConfig?.version ?? "1.0.0";
  const nativeDriver = Platform.OS !== "web";

  useEffect(() => {
    if (!open) return;
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 220, useNativeDriver: nativeDriver }).start();
  }, [nativeDriver, open, progress]);

  function close() {
    Animated.timing(progress, { toValue: 0, duration: 160, useNativeDriver: nativeDriver }).start(({ finished }) => {
      if (finished) setOpen(false);
    });
  }

  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="ExpressGo Partner">
        <BrandMark size={size} />
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => {
          if (doc) {
            setDoc(null);
            return;
          }
          close();
        }}
      >
        <View className={Platform.OS === "web" ? "flex-1 items-center" : "flex-1"}>
          <View
            className={Platform.OS === "web" ? "h-full w-full max-w-md flex-1" : "flex-1"}
            style={{ backgroundColor: night ? "rgba(0,0,0,0.45)" : "rgba(16,18,20,0.28)" }}
          >
            <Pressable
              onPress={close}
              accessibilityRole="button"
              style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 0 }}
            />
            <View
              pointerEvents="box-none"
              style={{
                flex: 1,
                zIndex: 1,
                alignItems: "flex-start",
                paddingTop: insets.top + 8,
                paddingLeft: 12,
              }}
            >
              <Animated.View
                style={{
                  width: 210,
                  zIndex: 2,
                  opacity: progress,
                  transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
                }}
              >
                <View
                  className="overflow-hidden px-3 py-2"
                  style={{
                    backgroundColor: night ? "#1C2024" : "#FFFFFF",
                    borderWidth: 1,
                    borderColor: night ? "#30363D" : "#E5E7EB",
                    borderRadius: 16,
                    elevation: 8,
                    shadowColor: "#000",
                    shadowOpacity: 0.14,
                    shadowRadius: 12,
                    shadowOffset: { width: 0, height: 4 },
                  }}
                >
                <View className="py-1.5">
                  <Text className="text-xs font-bold text-ink">{t("brand.about")}</Text>
                  <Text className="text-[11px] font-semibold text-muted">ExpressGo Partner · {t("brand.version", { version })}</Text>
                </View>
                <View className={`my-0.5 h-px ${night ? "bg-white/10" : "bg-slate-100"}`} />
                <Pressable onPress={() => setDoc("terms")} accessibilityRole="button" className="flex-row items-center py-2">
                  <Ionicons name="document-text-outline" size={16} color="#98A2B3" />
                  <Text className="ml-2.5 flex-1 text-xs font-bold text-ink">{t("auth.terms_title")}</Text>
                </Pressable>
                <View className={`my-0.5 h-px ${night ? "bg-white/10" : "bg-slate-100"}`} />
                <Pressable onPress={() => setDoc("privacy")} accessibilityRole="button" className="flex-row items-center py-2">
                  <Ionicons name="shield-checkmark-outline" size={16} color="#98A2B3" />
                  <Text className="ml-2.5 flex-1 text-xs font-bold text-ink">{t("auth.privacy_title")}</Text>
                </Pressable>
                <View className={`my-0.5 h-px ${night ? "bg-white/10" : "bg-slate-100"}`} />
                <View className="flex-row items-center justify-between py-2">
                  <Text className="text-xs font-bold text-ink">{t("brand.theme")}</Text>
                  <ThemeSwitch compact />
                </View>
                <View className={`my-0.5 h-px ${night ? "bg-white/10" : "bg-slate-100"}`} />
                <Pressable
                  onPress={() => {
                    close();
                    void Linking.openURL(SUPPORT_TG);
                  }}
                  accessibilityRole="button"
                  className="flex-row items-center py-2"
                >
                  <FontAwesome5 name="telegram" brand size={16} color="#2AABEE" />
                  <View className="ml-2.5 min-w-0 flex-1">
                    <Text className="text-xs font-bold text-ink">{t("brand.contact")}</Text>
                    <Text className="text-[11px] font-semibold text-muted">{SUPPORT_TG_LABEL}</Text>
                  </View>
                </Pressable>
                </View>
              </Animated.View>
            </View>
          </View>
        </View>
      </Modal>
      <Modal visible={doc != null} animationType="slide" onRequestClose={() => setDoc(null)}>
        {doc ? <LegalDocScreen doc={doc} onClose={() => setDoc(null)} /> : null}
      </Modal>
    </>
  );
}
