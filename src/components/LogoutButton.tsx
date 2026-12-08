import { useState } from "react";
import { Modal, Platform, Pressable, Text, View } from "react-native";
import { useSession } from "../context/Session";

export function LogoutButton() {
  const { signOut, t } = useSession();
  const [open, setOpen] = useState(false);

  function confirm() {
    setOpen(false);
    signOut();
  }

  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" className="mt-1 h-10 items-center justify-center">
        <Text className="text-sm font-semibold text-[#16A36A]">{t("logout")}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setOpen(false)}>
        <View className={Platform.OS === "web" ? "flex-1 items-center" : "flex-1"}>
          <View className={Platform.OS === "web" ? "h-full w-full max-w-md flex-1" : "flex-1"}>
            <Pressable onPress={() => setOpen(false)} accessibilityRole="button" className="flex-1 justify-center bg-black/40">
              <Pressable className="w-full border-y border-line bg-card px-5 py-5">
                <Text className="text-lg font-bold text-ink">{t("logout")}</Text>
                <Text className="mt-2 text-sm leading-5 text-muted">{t("logout.ask")}</Text>
                <Pressable
                  onPress={confirm}
                  accessibilityRole="button"
                  className="mt-5 items-center rounded-2xl bg-[#16A36A] py-3 active:opacity-90"
                >
                  <Text className="text-base font-semibold text-white">{t("logout")}</Text>
                </Pressable>
                <Pressable onPress={() => setOpen(false)} accessibilityRole="button" className="mt-2 items-center py-3">
                  <Text className="text-base font-semibold text-ink">{t("cancel")}</Text>
                </Pressable>
              </Pressable>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
