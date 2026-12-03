import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useSession } from "../context/Session";
import { api } from "../services/api";
import { withRole, type PartnerRole } from "../services/partner";

const order: PartnerRole[] = ["driver", "courier", "master"];

export function RoleSwitcher() {
  const { partner, setPartner, t } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!partner) return null;
  const current = partner;
  const missing = order.filter((role) => !current.roles.includes(role));

  async function choose(role: PartnerRole) {
    if (busy || role === current.active) return;
    setBusy(true);
    setError(null);
    try {
      let driverId = current.driverId;
      if (role === "driver" && (!driverId || driverId === "demo-driver")) {
        const card = await api.registerTripAccount("driver", current.name, current.phone);
        driverId = card.id;
      }
      if (role === "master" && !current.roles.includes("master")) {
        await api.registerMaster(current.name, current.phone);
      }
      setPartner(withRole(current, role, { driverId }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="mt-3 rounded-3xl bg-white px-4 py-3">
      <Text className="text-base font-bold text-ink">{t("partner.roles")}</Text>
      <View className="mt-3 gap-2">
        {current.roles.map((role) => {
          const on = current.active === role;
          return (
            <Pressable
              key={role}
              onPress={() => void choose(role)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              className={`rounded-2xl px-4 py-3 ${on ? "bg-[#121212]" : "bg-canvas"}`}
            >
              <Text className={`text-sm font-semibold ${on ? "text-white" : "text-ink"}`}>{t(`partner.${role}`)}</Text>
            </Pressable>
          );
        })}
      </View>
      {missing.length > 0 ? (
        <View className="mt-3 border-t border-slate-100 pt-3">
          <Text className="text-xs text-muted">{t("partner.add_role")}</Text>
          {missing.map((role) => (
            <Pressable
              key={role}
              onPress={() => void choose(role)}
              disabled={busy}
              accessibilityRole="button"
              className="mt-2 rounded-2xl bg-canvas px-4 py-3"
            >
              <Text className="text-sm font-semibold text-ink">{t(`partner.${role}`)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {error ? <Text className="mt-2 text-sm text-red-600">{error}</Text> : null}
    </View>
  );
}
