import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "../context/Session";
import { api } from "../services/api";
import { withRole, type PartnerRole } from "../services/partner";
import { palette, useInk } from "../services/theme";

const order: PartnerRole[] = ["driver", "courier", "master"];

const roleIcon: Record<PartnerRole, "car-outline" | "bicycle-outline" | "construct-outline"> = {
  driver: "car-outline",
  courier: "bicycle-outline",
  master: "construct-outline",
};

export function RoleSwitcher() {
  const { partner, account, setPartner, signIn, t } = useSession();
  const ink = useInk();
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
      if (role === "courier" && account?.role !== "courier") {
        const proof = current.courierProof;
        if (proof) {
          const session = await api.openCourierWithProof({ proof, phone: current.phone, name: current.name });
          setPartner({ ...current, driverId, courierProof: proof });
          await signIn(session.account, session.token);
          return;
        }
      }
      setPartner(withRole(current, role, { driverId }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  function row(role: PartnerRole, owned: boolean) {
    const on = owned && current.active === role;
    return (
      <Pressable
        key={role}
        onPress={() => void choose(role)}
        disabled={busy || on}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        className={`flex-row items-center rounded-2xl bg-canvas px-3 py-3 ${on ? "border border-brand" : ""}`}
      >
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-card">
          <Ionicons name={roleIcon[role]} size={18} color={on ? palette.orange : ink} />
        </View>
        <View className="ml-3 min-w-0 flex-1">
          <Text className="text-sm font-semibold text-ink" numberOfLines={1}>{t(`partner.${role}`)}</Text>
          <Text className="mt-0.5 text-xs text-muted" numberOfLines={1}>{t(`profile.role_${role}_hint`)}</Text>
        </View>
        <Text className={`ml-2 text-xs font-semibold ${on ? "text-brand" : "text-muted"}`}>
          {owned ? (on ? t("profile.role_current") : t("profile.role_on")) : t("profile.role_add")}
        </Text>
      </Pressable>
    );
  }

  return (
    <View className="mt-5">
      <Text className="mb-2 text-sm font-bold text-ink">{t("profile.section_roles")}</Text>
      <View className="gap-2 rounded-2xl bg-card px-3 py-3">
        {current.roles.map((role) => row(role, true))}
        {missing.map((role) => row(role, false))}
      </View>
      {error ? <Text className="mt-2 text-sm" style={{ color: palette.danger }}>{error}</Text> : null}
    </View>
  );
}
