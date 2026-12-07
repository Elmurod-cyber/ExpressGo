import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "../context/Session";
import { Screen } from "./Screen";

export type LegalDoc = "terms" | "privacy";

export function LegalDocScreen({ doc, onClose }: { doc: LegalDoc; onClose: () => void }) {
  const { t } = useSession();
  const title = doc === "terms" ? t("auth.terms_title") : t("auth.privacy_title");
  const body = doc === "terms" ? t("auth.terms_body") : t("auth.privacy_body");
  return (
    <Screen compact>
      <View className="px-5 pb-10 pt-2">
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")} className="h-10 w-10 items-center justify-center">
          <Ionicons name="chevron-back" size={22} color="#98A2B3" />
        </Pressable>
        <Text className="mt-4 text-2xl font-bold text-ink">{title}</Text>
        <Text className="mt-4 text-base leading-6 text-ink">{body}</Text>
      </View>
    </Screen>
  );
}
