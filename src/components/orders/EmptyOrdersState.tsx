import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "../../context/Session";
import { useNight } from "../../services/theme";

export function EmptyOrdersState({
  section,
  onBrowse,
}: {
  section: "active" | "history";
  onBrowse?: () => void;
}) {
  const t = useT();
  const night = useNight();
  const title = section === "active" ? t("food.empty_active_title") : t("food.empty_history_title");
  const body = section === "active" ? t("food.empty_active_body") : t("food.empty_history_body");
  const cta = section === "active" ? t("food.browse") : t("food.order_now");
  const icon = section === "active" ? "receipt-outline" : "time-outline";

  return (
    <View className="flex-1 items-center justify-center px-6 py-10">
      <View className={`h-20 w-20 items-center justify-center rounded-full ${night ? "bg-[#2C2C2C]" : "bg-[#FFF7ED]"}`}>
        <Ionicons name={icon} size={36} color="#C2410C" />
      </View>
      <Text className="mt-5 text-center text-xl font-bold text-ink">{title}</Text>
      <Text className="mt-2 text-center text-sm leading-5 text-muted">{body}</Text>
      {onBrowse ? (
        <Pressable
          onPress={onBrowse}
          accessibilityRole="button"
          className="mt-6 items-center rounded-2xl bg-[#C2410C] px-6 py-3.5 active:opacity-90"
        >
          <Text className="text-sm font-bold text-white">{cta}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
