import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Screen } from "../components/Screen";
import { CityTabBar, type CityBarTab, type CityTab } from "../components/CityTabBar";
import { ProfilePanel } from "../components/ProfilePanel";
import { useSession, useT } from "../context/Session";
import { WelcomeScreen } from "../screens/WelcomeScreen";
import { RegisterScreen } from "../screens/RegisterScreen";
import { HomeOrders } from "../screens/HomeOrders";
import { ScreenEnter } from "../components/ScreenEnter";
import { useHardwareBack } from "../hooks/useHardwareBack";

export function CityShell() {
  const { account } = useSession();
  const [tab, setTab] = useState<CityTab>("home");
  const [homeKey, setHomeKey] = useState(0);
  const signedIn = useRef(Boolean(account));

  useEffect(() => {
    const now = Boolean(account);
    if (now && !signedIn.current) {
      setHomeKey((key) => key + 1);
      setTab("home");
    }
    if (!now) setTab("home");
    signedIn.current = now;
  }, [account]);

  function go(next: CityBarTab) {
    if (next === "chat") return;
    if (next === "home") setHomeKey((key) => key + 1);
    setTab(next);
  }

  useHardwareBack(() => {
    if (tab === "home") return false;
    setTab("home");
    return true;
  });

  return (
    <View className="flex-1 bg-canvas">
      <ScreenEnter key={tab}>
        {tab === "home" ? <WelcomeScreen key={homeKey} onCityTab={go} onProfile={() => go("profile")} /> : null}
        {tab === "orders" ? <AccountOrders /> : null}
        {tab === "profile" ? <AccountProfile onCancel={() => setTab("home")} /> : null}
      </ScreenEnter>
      {account && tab !== "home" ? <CityTabBar tab={tab} onChange={go} /> : null}
    </View>
  );
}

function AccountOrders() {
  const { account } = useSession();
  const t = useT();
  const [signing, setSigning] = useState(false);
  if (!account) {
    if (!signing) {
      return (
        <Screen compact>
          <View className="px-5 pt-6">
            <Text className="text-xl font-bold text-ink">{t("nav.need_account")}</Text>
            <Pressable
              onPress={() => setSigning(true)}
              accessibilityRole="button"
              className="mt-6 items-center rounded-2xl bg-[#FF8A00] py-4 active:opacity-90"
            >
              <Text className="text-base font-bold text-[#171717]">{t("welcome.sender")}</Text>
            </Pressable>
          </View>
        </Screen>
      );
    }
    return <RegisterScreen role="sender" onBack={() => setSigning(false)} />;
  }
  if (account.role === "courier") {
    return (
      <Screen compact>
        <View className="px-5 pt-8">
          <Text className="text-base leading-6 text-ink">{t("city.worker_app")}</Text>
        </View>
      </Screen>
    );
  }
  return <HomeOrders />;
}

function AccountProfile({ onCancel }: { onCancel: () => void }) {
  const { account } = useSession();
  if (!account) return <RegisterScreen role="sender" onBack={onCancel} />;
  return (
    <Screen scroll={false}>
      <View className="min-h-0 flex-1 px-4 pb-3 pt-3">
        <ProfilePanel onBack={onCancel} docked />
      </View>
    </Screen>
  );
}

