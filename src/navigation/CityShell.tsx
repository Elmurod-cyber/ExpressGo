import { useSession } from "../context/Session";
import { CourierHomeScreen } from "../screens/CourierHomeScreen";
import { DriverDesk } from "../screens/DriverDesk";
import { MasterDesk } from "../screens/MasterDesk";
import { PartnerGate } from "../screens/PartnerGate";
import { isDemoToken } from "../services/demoAuth";
import { getSessionToken } from "../services/sessionToken";

export function CityShell() {
  const { account, partner } = useSession();
  if (!partner) return <PartnerGate />;
  if (partner.active === "driver") return <DriverDesk />;
  if (partner.active === "master") return <MasterDesk />;
  if (!account || account.role !== "courier" || isDemoToken(getSessionToken())) return <PartnerGate />;
  return <CourierHomeScreen />;
}
