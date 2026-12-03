import { useEffect, useState } from "react";
import { AppState, Linking, Pressable, Text, TextInput, View } from "react-native";
import type { ConfirmationResult } from "@react-native-firebase/auth";
import { Screen } from "../components/Screen";
import { BrandMark } from "../components/BrandMark";
import { useSession } from "../context/Session";
import { api } from "../services/api";
import { editUzPhone, formatUzPhone } from "../services/phoneMask";
import { PhoneAuthError, confirmLoginCode, sendLoginCode, watchVerifiedPhone } from "../services/phoneAuth";
import { setSessionToken } from "../services/sessionToken";
import type { PartnerRole } from "../services/partner";

type Step = "phone" | "telegram" | "code" | "role" | "name" | "server";

const choices: PartnerRole[] = ["driver", "courier", "master"];

export function PartnerGate() {
  const { setPartner, signIn, t } = useSession();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState(formatUzPhone(""));
  const [code, setCode] = useState("");
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [botUser, setBotUser] = useState("");
  const [role, setRole] = useState<PartnerRole | null>(null);
  const [name, setName] = useState("");
  const [serverPhone, setServerPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function fail(caught: unknown) {
    if (caught instanceof PhoneAuthError) {
      setError(caught.detail ? `${t(caught.key)}\n${caught.detail}` : t(caught.key));
      return;
    }
    setError(caught instanceof Error ? caught.message : t("auth.sms_fail"));
  }

  async function continuePhone() {
    if (phone.replace(/\D/g, "").length < 12) {
      setError(t("partner.phone_hint"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const gate = await api.authMethod();
      if (gate.mode === "telegram") {
        const row = await api.beginTelegramSignup({ role: "courier", name: "Kuryer", phone });
        setChallengeId(row.id);
        setBotUser(gate.username);
        setStep("telegram");
        await Linking.openURL(`https://t.me/${gate.username}?start=${row.id}`);
        return;
      }
      setConfirmation(await sendLoginCode(phone));
      setCode("");
      setStep("code");
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  }

  async function openBot() {
    if (!challengeId || !botUser) return;
    await Linking.openURL(`https://t.me/${botUser}?start=${challengeId}`);
  }

  async function confirmCode() {
    if (!confirmation || code.trim().length < 6) {
      setError(t("auth.code_hint"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await confirmLoginCode(confirmation, code.trim());
      setStep("role");
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (step !== "code") return;
    return watchVerifiedPhone(phone, () => setStep("role"));
  }, [step, phone]);

  useEffect(() => {
    if (step !== "telegram" || !challengeId) return;
    let stop = false;
    async function poll() {
      try {
        const row = await api.telegramSignupStatus(challengeId!);
        if (stop) return;
        if (row.state === "expired") {
          setError(t("auth.telegram_expired"));
          setStep("phone");
          return;
        }
        if (row.state === "confirmed") setStep("role");
      } catch (caught) {
        if (!stop) setError(caught instanceof Error ? caught.message : t("fail.generic"));
      }
    }
    void poll();
    const timer = setInterval(() => void poll(), 2000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void poll();
    });
    return () => {
      stop = true;
      clearInterval(timer);
      sub.remove();
    };
  }, [step, challengeId, t]);

  function pick(next: PartnerRole) {
    setRole(next);
    setError(null);
    setStep("name");
  }

  function alreadyRegistered(caught: unknown): boolean {
    return caught instanceof Error && caught.message.includes("ro'yxatdan o'tgan");
  }

  async function openCourier(clean: string) {
    try {
      await api.register({ role: "courier", name: clean, phone, vehicle: "moto" });
    } catch (caught) {
      if (!alreadyRegistered(caught)) throw caught;
    }
    if (challengeId) {
      const session = await api.finishTelegramSignup({ id: challengeId });
      setSessionToken(session.token);
      let account = session.account;
      if (account.name.trim() !== clean) {
        try {
          account = await api.updateProfile(account.id, { name: clean, phone: account.phone });
        } catch {
          account = session.account;
        }
      }
      await signIn(account, session.token);
      return;
    }
    const challenge = await api.login({ role: "courier", phone });
    if (challenge.testCode) {
      const session = await api.verifyOtp({ role: "courier", phone: challenge.phone, code: challenge.testCode });
      await signIn(session.account, session.token);
      return;
    }
    setServerPhone(challenge.phone);
    setCode("");
    setStep("server");
  }

  async function confirmServer() {
    if (code.trim().length < 4) {
      setError(t("auth.server_hint"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const session = await api.verifyOtp({ role: "courier", phone: serverPhone || phone, code: code.trim() });
      await signIn(session.account, session.token);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("auth.bad_code"));
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (!role) return;
    const clean = name.trim();
    if (clean.length < 2) {
      setError(t("partner.name_hint"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (role === "courier") {
        await openCourier(clean);
        return;
      }
      if (role === "driver") {
        const card = await api.registerTripAccount("driver", clean, phone);
        setPartner({
          phone,
          name: clean,
          roles: ["driver"],
          active: "driver",
          driverId: card.id,
          cardId: null,
          gallery: [],
          trade: "",
          about: "",
          avatar: null,
          views: 0,
          calls: 0,
        });
        return;
      }
      await api.registerMaster(clean, phone);
      setPartner({
        phone,
        name: clean,
        roles: ["master"],
        active: "master",
        driverId: null,
        cardId: null,
        gallery: [],
        trade: "",
        about: "",
        avatar: null,
        views: 0,
        calls: 0,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View className={step === "phone" ? "flex-1 justify-start px-5 pt-2" : "px-5 pt-8"}>
        <View className="items-center">
          <BrandMark size={72} />
          <Text className="mt-5 text-center text-2xl font-bold text-ink">{t("partner.hello")}</Text>
          {step === "phone" ? null : (
            <Text className="mt-2 text-center text-sm text-muted">
              {step === "telegram"
                ? t("auth.telegram_wait")
                : step === "code"
                  ? t("auth.code_hint")
                  : step === "server"
                    ? t("auth.server_hint")
                    : step === "role"
                      ? t("partner.ask")
                      : t("partner.name_hint")}
            </Text>
          )}
        </View>

        {step === "phone" ? (
          <View className="mt-8 rounded-[28px] bg-white px-5 py-6">
            <Text className="mb-2 text-sm font-medium text-ink">{t("auth.phone")}</Text>
            <TextInput
              value={phone}
              onChangeText={(value) => setPhone((prev) => editUzPhone(value, prev))}
              keyboardType="phone-pad"
              placeholder="+998"
              placeholderTextColor="#98A2B3"
              className="rounded-2xl border border-line bg-canvas px-4 py-3.5 text-base text-ink"
            />
            {error ? <Text selectable className="mt-3 text-sm text-red-600">{error}</Text> : null}
            <Pressable
              onPress={() => void continuePhone()}
              disabled={busy}
              accessibilityRole="button"
              className={`mt-4 items-center rounded-2xl py-4 ${busy ? "bg-slate-200" : "bg-[#121212] active:opacity-90"}`}
            >
              <Text className={`text-base font-semibold ${busy ? "text-slate-500" : "text-white"}`}>{busy ? t("auth.wait") : t("partner.next")}</Text>
            </Pressable>
          </View>
        ) : null}

        {step === "telegram" ? (
          <View className="mt-6 rounded-[28px] bg-white px-5 py-6">
            {error ? <Text selectable className="mb-3 text-sm text-red-600">{error}</Text> : null}
            <Pressable
              onPress={() => void openBot()}
              accessibilityRole="button"
              className="items-center rounded-2xl bg-[#121212] py-4 active:opacity-90"
            >
              <Text className="text-base font-semibold text-white">{t("auth.telegram_open")}</Text>
            </Pressable>
          </View>
        ) : null}

        {step === "code" ? (
          <View className="mt-6 rounded-[28px] bg-white px-5 py-6">
            <Text className="mb-2 text-sm font-medium text-ink">{t("auth.code")}</Text>
            <TextInput
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))}
              keyboardType="number-pad"
              placeholder="000000"
              placeholderTextColor="#98A2B3"
              className="rounded-2xl border border-line bg-canvas px-4 py-3.5 text-center text-2xl tracking-[8px] text-ink"
            />
            {error ? <Text selectable className="mt-3 text-sm text-red-600">{error}</Text> : null}
            <Pressable
              onPress={() => void confirmCode()}
              disabled={busy}
              accessibilityRole="button"
              className={`mt-4 items-center rounded-2xl py-4 ${busy ? "bg-slate-200" : "bg-[#121212] active:opacity-90"}`}
            >
              <Text className={`text-base font-semibold ${busy ? "text-slate-500" : "text-white"}`}>{busy ? t("auth.wait") : t("partner.next")}</Text>
            </Pressable>
            <Pressable onPress={() => void continuePhone()} disabled={busy} accessibilityRole="button" className="mt-3 items-center py-2">
              <Text className="text-sm font-semibold text-ink">{t("auth.resend")}</Text>
            </Pressable>
          </View>
        ) : null}

        {step === "server" ? (
          <View className="mt-6 rounded-[28px] bg-white px-5 py-6">
            <Text className="mb-2 text-sm font-medium text-ink">{t("auth.code")}</Text>
            <TextInput
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 4))}
              keyboardType="number-pad"
              placeholder="0000"
              placeholderTextColor="#98A2B3"
              className="rounded-2xl border border-line bg-canvas px-4 py-3.5 text-center text-2xl tracking-[8px] text-ink"
            />
            {error ? <Text selectable className="mt-3 text-sm text-red-600">{error}</Text> : null}
            <Pressable
              onPress={() => void confirmServer()}
              disabled={busy}
              accessibilityRole="button"
              className={`mt-4 items-center rounded-2xl py-4 ${busy ? "bg-slate-200" : "bg-[#121212] active:opacity-90"}`}
            >
              <Text className={`text-base font-semibold ${busy ? "text-slate-500" : "text-white"}`}>{busy ? t("auth.wait") : t("partner.next")}</Text>
            </Pressable>
          </View>
        ) : null}

        {step === "role" ? (
          <View className="mt-6 gap-3">
            <Text className="text-center text-xs text-muted">{t("partner.role_once")}</Text>
            {choices.map((item) => (
              <Pressable
                key={item}
                onPress={() => pick(item)}
                accessibilityRole="button"
                className="rounded-2xl bg-white px-4 py-4 active:opacity-90"
              >
                <Text className="text-center text-base font-bold text-ink">{t(`partner.${item}`)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {step === "name" ? (
          <View className="mt-6 rounded-[28px] bg-white px-5 py-6">
            <Text className="mb-2 text-sm font-medium text-ink">{t("partner.name_title")}</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={t("auth.name_ph")}
              placeholderTextColor="#98A2B3"
              className="rounded-2xl border border-line bg-canvas px-4 py-3.5 text-base text-ink"
            />
            {error ? <Text selectable className="mt-3 text-sm text-red-600">{error}</Text> : null}
            <Pressable
              onPress={() => void finish()}
              disabled={busy}
              accessibilityRole="button"
              className={`mt-4 items-center rounded-2xl py-4 ${busy ? "bg-slate-200" : "bg-[#121212] active:opacity-90"}`}
            >
              <Text className={`text-base font-semibold ${busy ? "text-slate-500" : "text-white"}`}>{busy ? t("auth.wait") : t("partner.next")}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
