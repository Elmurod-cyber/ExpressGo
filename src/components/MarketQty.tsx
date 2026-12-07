import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNight } from "../services/theme";

export function MarketQty({ qty, onChange }: { qty: number; onChange: (next: number) => void }) {
  const night = useNight();
  const mark = night ? "#6EE7B7" : "#059669";
  return (
    <View className={`flex-row items-center rounded-full px-1 py-1 ${night ? "border border-[#14532D] bg-[#1A2E24]" : "bg-[#ECFDF5]"}`}>
      <Pressable
        onPress={() => onChange(qty - 1)}
        accessibilityRole="button"
        className="h-8 w-8 items-center justify-center"
      >
        <Ionicons name="remove" size={16} color={mark} />
      </Pressable>
      <Text className={`min-w-[18px] text-center text-sm font-bold ${night ? "text-[#F4F6FB]" : "text-[#171717]"}`}>{qty}</Text>
      <Pressable
        onPress={() => onChange(qty + 1)}
        accessibilityRole="button"
        className="h-8 w-8 items-center justify-center"
      >
        <Ionicons name="add" size={16} color={mark} />
      </Pressable>
    </View>
  );
}
