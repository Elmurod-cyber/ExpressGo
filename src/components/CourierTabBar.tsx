import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "../context/Session";

export type CourierPage = "home" | "orders" | "profile";

const items: {
  id: CourierPage;
  icon: "home" | "cube" | "person";
  iconOff: "home-outline" | "cube-outline" | "person-outline";
  label: string;
}[] = [
  { id: "home", icon: "home", iconOff: "home-outline", label: "nav.home" },
  { id: "orders", icon: "cube", iconOff: "cube-outline", label: "nav.jobs" },
  { id: "profile", icon: "person", iconOff: "person-outline", label: "nav.profile" },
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
    <View className="flex-row border-t border-line bg-card px-2" style={{ paddingBottom: Math.max(insets.bottom, 4) }}>
      {items.map((item) => {
        const selected = page === item.id;
        const color = selected ? "#FF6A00" : "#98A2B3";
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
              <Ionicons name={selected ? item.icon : item.iconOff} size={18} color={color} />
              {item.id === "orders" && unread > 0 ? (
                <View className="absolute -right-2 -top-1 min-w-[16px] items-center rounded-full bg-[#DC4545] px-1">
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
