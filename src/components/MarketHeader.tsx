import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DayHeadBar } from "./DayPlaceWash";
import { useT } from "../context/Session";
import { useNight } from "../services/theme";

export function MarketHeader({
  title,
  onBack,
  cartCount,
  onCart,
}: {
  title: string;
  onBack: () => void;
  cartCount: number;
  onCart: () => void;
}) {
  const t = useT();
  const night = useNight();
  const ink = night ? "#F4F6FB" : "#121212";
  return (
    <DayHeadBar className="flex-row items-center">
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t("market.back")} className="h-9 w-9 items-center justify-center">
        <Ionicons name="chevron-back" size={20} color={ink} />
      </Pressable>
      <Text className="flex-1 text-center text-[17px] font-bold text-ink" numberOfLines={1}>
        {title}
      </Text>
      <Pressable
        onPress={onCart}
        accessibilityRole="button"
        accessibilityLabel={cartCount > 0 ? `${t("market.cart")}, ${cartCount}` : t("market.cart")}
        className="h-9 w-9 items-center justify-center"
      >
        <Ionicons name="cart-outline" size={22} color={ink} />
        {cartCount > 0 ? (
          <View className="absolute -right-0.5 -top-0.5 h-4 min-w-4 items-center justify-center rounded-full bg-[#059669] px-1">
            <Text className="text-[10px] font-bold text-white">{cartCount}</Text>
          </View>
        ) : null}
      </Pressable>
    </DayHeadBar>
  );
}
