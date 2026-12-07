import { Alert, Pressable, Text } from "react-native";
import { useSession } from "../context/Session";

export function LogoutButton() {
  const { signOut, t } = useSession();

  function ask() {
    Alert.alert(t("logout"), t("logout.ask"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("logout"), onPress: signOut },
    ]);
  }

  return (
    <Pressable onPress={ask} accessibilityRole="button" className="mt-1 h-10 items-center justify-center">
      <Text className="text-sm font-semibold text-[#16A36A]">{t("logout")}</Text>
    </Pressable>
  );
}
