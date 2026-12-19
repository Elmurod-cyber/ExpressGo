import { Pressable, Text, View } from "react-native";
import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import { useSession } from "../context/Session";
import { callSupport, openSupportTelegram, SUPPORT_PHONE_LABEL, SUPPORT_TG_LABEL } from "../services/support";

export function SupportContact({ hint }: { hint?: string }) {
  const { t } = useSession();
  return (
    <View className="mt-3">
      {hint ? <Text className="mb-3 text-xs leading-4 text-muted">{hint}</Text> : null}
      <Pressable
        onPress={() => void openSupportTelegram()}
        accessibilityRole="button"
        accessibilityLabel={t("support.telegram")}
        className="items-center rounded-2xl bg-brand py-3.5 active:opacity-90"
      >
        <View className="flex-row items-center">
          <FontAwesome5 name="telegram" brand size={16} color="#FFFFFF" />
          <Text className="ml-2 text-center text-sm font-bold text-white">{t("support.telegram")}</Text>
        </View>
        <Text className="mt-1 text-xs font-semibold text-white/80">{SUPPORT_TG_LABEL}</Text>
      </Pressable>
      <Pressable
        onPress={() => void callSupport()}
        accessibilityRole="button"
        accessibilityLabel={t("support.call")}
        className="mt-2 items-center rounded-2xl border border-line bg-canvas py-3.5 active:opacity-90"
      >
        <View className="flex-row items-center">
          <Ionicons name="call-outline" size={16} color="#16A36A" />
          <Text className="ml-2 text-center text-sm font-bold text-ink">{t("support.call")}</Text>
        </View>
        <Text className="mt-1 text-xs font-semibold text-muted">{SUPPORT_PHONE_LABEL}</Text>
      </Pressable>
    </View>
  );
}
