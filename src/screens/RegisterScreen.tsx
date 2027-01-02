import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Screen } from "../components/Screen";
import { TelegramAuth } from "../components/TelegramAuth";
import { useT } from "../context/Session";
import { api } from "../services/api";
import { useHardwareBack } from "../hooks/useHardwareBack";
import type { Role } from "../types";

type RegisterScreenProps = {
  role: Role;
  onBack: () => void;
};

/** Bitta kirish: telefon + OTP. Yangi raqam avtomatik ochiladi. */
export function RegisterScreen({ role, onBack }: RegisterScreenProps) {
  const t = useT();
  const [bot, setBot] = useState<string | null>(null);

  useHardwareBack(() => {
    onBack();
    return true;
  }, bot === null);

  useEffect(() => {
    let stop = false;
    void api
      .authMethod()
      .then((row) => {
        if (!stop) setBot(row.mode === "telegram" ? row.username : "");
      })
      .catch(() => {
        if (!stop) setBot("");
      });
    return () => {
      stop = true;
    };
  }, []);

  if (bot === null) {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-sm text-muted">{t("boot.wait")}</Text>
        </View>
      </Screen>
    );
  }

  return <TelegramAuth role={role} username={bot} onBack={onBack} />;
}
