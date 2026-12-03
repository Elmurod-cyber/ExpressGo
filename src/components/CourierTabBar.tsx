import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "../context/Session";

export type CourierPage = "map" | "orders";

const items: {
  id: CourierPage;
  icon: "map" | "cube";
  iconOff: "map-outline" | "cube-outline";
  label: string;
}[] = [
  { id: "map", icon: "map", iconOff: "map-outline", label: "tab.map" },
  { id: "orders", icon: "cube", iconOff: "cube-outline", label: "nav.jobs" },
];

export function CourierTabBar({
  page,
  unread,
  onChange,
}: {
  page: CourierPage;
  unread: number;
  onChange: (page: CourierPage) => void;
}) {
  const insets = useSafeAreaInsets();
  const t = useT();
  return (
    <View className="flex-row border-t border-line bg-white px-2" style={{ paddingBottom: Math.max(insets.bottom, 4) }}>
      {items.map((item) => {
        const selected = page === item.id;
        const color = selected ? "#1290F9" : "#98A2B3";
        return (
          <Pressable
            key={item.id}
            onPress={() => onChange(item.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={t(item.label)}
            className="flex-1 items-center py-1"
          >
            <View>
              <Ionicons name={selected ? item.icon : item.iconOff} size={16} color={color} />
              {item.id === "orders" && unread > 0 ? (
                <View className="absolute -right-2 -top-1 min-w-[16px] items-center rounded-full bg-[#F04438] px-1">
                  <Text className="text-[10px] font-bold text-white">{unread > 9 ? "9+" : String(unread)}</Text>
                </View>
              ) : null}
            </View>
            <Text className="text-[13px] font-semibold" style={{ color, lineHeight: 16 }} numberOfLines={1}>
              {t(item.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
