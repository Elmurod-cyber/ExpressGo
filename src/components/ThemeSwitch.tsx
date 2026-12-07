import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "../context/Session";
import { saveTheme, useNight, useThemeChoice, type ThemeChoice } from "../services/theme";

const options: { id: ThemeChoice; icon: "sunny" | "moon" | "phone-portrait-outline"; label: "theme.day" | "theme.night" | "theme.system" }[] = [
  { id: "light", icon: "sunny", label: "theme.day" },
  { id: "dark", icon: "moon", label: "theme.night" },
  { id: "system", icon: "phone-portrait-outline", label: "theme.system" },
];

export function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const { t } = useSession();
  const choice = useThemeChoice();
  const night = useNight();
  const box = compact ? "h-8 w-8" : "h-10 w-10";
  const idle = night ? "#A1A8B0" : "#777F89";
  return (
    <View className={`flex-row items-center rounded-2xl p-0.5 ${night ? "bg-white/10" : "bg-[#F4F5F7]"}`}>
      {options.map((item) => {
        const on = choice === item.id;
        return (
          <Pressable
            key={item.id}
            onPress={() => void saveTheme(item.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t(item.label)}
            className={`${box} items-center justify-center rounded-[14px] ${on ? "bg-[#FF6A00]" : ""}`}
          >
            <Ionicons name={item.icon} size={compact ? 16 : 18} color={on ? "#FFFFFF" : idle} />
          </Pressable>
        );
      })}
    </View>
  );
}
