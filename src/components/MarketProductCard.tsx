import { Image, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "../context/Session";
import { formatMoney } from "../services/money";
import { useNight } from "../services/theme";
import type { MarketProduct } from "../data/marketCatalog";
import { MarketQty } from "./MarketQty";

export function MarketProductCard({
  product,
  qty,
  marked,
  onChange,
}: {
  product: MarketProduct;
  qty: number;
  marked?: boolean;
  onChange: (next: number) => void;
}) {
  const t = useT();
  const night = useNight();
  const unit = t(product.unit === "kg" ? "market.kg" : "market.piece");
  return (
    <View className={`mt-2 flex-row items-center rounded-3xl bg-card p-3 ${marked ? "border-2 border-[#FF8A00]" : ""}`}>
      <Image source={product.image} style={{ width: 84, height: 84, borderRadius: 20 }} resizeMode="cover" accessibilityLabel={t(product.nameKey)} />
      <View className="ml-3 min-w-0 flex-1">
        <Text className="text-base font-bold text-ink" numberOfLines={1}>
          {t(product.nameKey)}
        </Text>
        <Text className="mt-1 text-sm font-bold text-[#C2410C]">
          {formatMoney(product.price)} / {unit}
        </Text>
      </View>
      {qty > 0 ? (
        <MarketQty qty={qty} onChange={onChange} />
      ) : (
        <Pressable
          onPress={() => onChange(1)}
          accessibilityRole="button"
          accessibilityLabel={t("market.add")}
          className={`h-10 items-center justify-center rounded-full px-3 active:opacity-90 ${night ? "bg-[#FF8A00]" : "bg-[#121212]"}`}
        >
          <View className="flex-row items-center">
            <Ionicons name="add" size={16} color={night ? "#171717" : "#FFFFFF"} />
            <Text className={`ml-1 text-xs font-bold ${night ? "text-[#171717]" : "text-white"}`}>{t("market.add")}</Text>
          </View>
        </Pressable>
      )}
    </View>
  );
}
