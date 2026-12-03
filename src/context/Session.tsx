import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import type { Account } from "../types";
import { withRole, type PartnerProfile } from "../services/partner";
import type { AppDock } from "../components/DemoDock";
import { api } from "../services/api";
import { getLocale, setLocale as writeLocale, t, type Locale } from "../i18n";
import { hydrateApp, saveSession, type SessionSnap } from "../server/persist";
import { preparePush } from "../services/push";
import { getApiUrl, setApiUrl as writeApiUrl } from "../services/endpoint";
import { BrandLogo } from "../components/BrandMark";
import { getSessionToken, setSessionToken } from "../services/sessionToken";
import { stopBackgroundGps } from "../services/backgroundGps";
import { isDemoToken } from "../services/demoAuth";

type SessionValue = {
  account: Account | null;
  dock: AppDock;
  locale: Locale;
  pushOn: boolean;
  apiUrl: string;
  setApiUrl: (url: string) => void;
  setPushOn: (on: boolean) => void;
  setLocale: (locale: Locale) => void;
  t: typeof t;
  setDock: (dock: AppDock) => void;
  signIn: (account: Account, token: string) => Promise<void>;
  replaceAccount: (account: Account) => void;
  signOut: () => void;
  partner: PartnerProfile | null;
  setPartner: (next: PartnerProfile) => void;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [dock, setDockState] = useState<AppDock>("courier");
  const [locale, setLocaleState] = useState<Locale>(getLocale());
  const [pushOn, setPushOnState] = useState(true);
  const [apiUrl, setApiUrlState] = useState("");
  const [partner, setPartnerState] = useState<PartnerProfile | null>(null);
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  const partnerRef = useRef<PartnerProfile | null>(null);

  const persistNow = useCallback((next: Omit<SessionSnap, "apiUrl" | "token" | "partner"> & { apiUrl?: string; token?: string | null; partner?: PartnerProfile | null }) => {
    if (!readyRef.current) return;
    const token = next.token === undefined ? getSessionToken() || null : next.token;
    const savedPartner = next.partner === undefined ? partnerRef.current : next.partner;
    partnerRef.current = savedPartner;
    void saveSession({ ...next, apiUrl: next.apiUrl ?? getApiUrl(), token, partner: savedPartner });
  }, []);

  const setLocale = useCallback(
    (next: Locale) => {
      writeLocale(next);
      const applied = getLocale();
      setLocaleState(applied);
      persistNow({ accountId: account?.id ?? null, account, dock, locale: applied, pushOn });
    },
    [account, dock, persistNow, pushOn],
  );

  const signIn = useCallback(async (seed: Account, token: string) => {
    if (seed.role !== "courier") return;
    setSessionToken(token);
    setAccount(seed);
    setDockState("courier");
    const nextPartner = partnerRef.current
      ? withRole(partnerRef.current, "courier", {
          phone: partnerRef.current.phone || seed.phone,
          name: partnerRef.current.name || seed.name,
        })
      : blankPartner(seed.phone, seed.name, "courier");
    partnerRef.current = nextPartner;
    setPartnerState(nextPartner);
    const snap: SessionSnap = {
      accountId: seed.id,
      account: seed,
      dock: "courier",
      locale: getLocale(),
      pushOn,
      apiUrl: getApiUrl(),
      token,
      partner: nextPartner,
    };
    if (readyRef.current) await saveSession(snap);
    else persistNow(snap);
    if (pushOn && !isDemoToken(token)) void preparePush(seed.id);
  }, [persistNow, pushOn]);

  const replaceAccount = useCallback((next: Account) => {
    if (!account || account.id !== next.id) return;
    const avatar = "avatar" in next && next.avatar !== undefined ? next.avatar : account.avatar ?? null;
    const merged = { ...next, avatar };
    setAccount(merged);
    persistNow({ accountId: merged.id, account: merged, dock, locale, pushOn });
  }, [account, dock, locale, persistNow, pushOn]);

  const setDock = useCallback(
    (next: AppDock) => {
      if (next === "admin") {
        if (!account?.isAdmin) return;
        setDockState("admin");
        persistNow({ accountId: account.id, account, dock: "admin", locale, pushOn });
        return;
      }
      if (account?.role !== "courier" || next !== "courier") return;
      setDockState("courier");
      persistNow({ accountId: account.id, account, dock: "courier", locale, pushOn });
    },
    [account, locale, pushOn, persistNow],
  );

  const signOut = useCallback(() => {
    setAccount(null);
    setDockState("courier");
    setSessionToken("");
    partnerRef.current = null;
    setPartnerState(null);
    void stopBackgroundGps();
    persistNow({ accountId: null, account: null, dock: "courier", locale: getLocale(), pushOn, token: null, partner: null });
  }, [persistNow, pushOn]);

  const setPushOn = useCallback(
    (on: boolean) => {
      setPushOnState(on);
      persistNow({ accountId: account?.id ?? null, account, dock, locale, pushOn: on });
      if (on) void preparePush(account?.id);
    },
    [account, dock, locale, persistNow],
  );

  const setApiUrl = useCallback(
    (url: string) => {
      const previous = getApiUrl();
      writeApiUrl(url);
      const next = getApiUrl();
      setApiUrlState(next);
      if (next !== previous) {
        setSessionToken("");
        setAccount(null);
        setDockState("courier");
        partnerRef.current = null;
        setPartnerState(null);
        persistNow({ accountId: null, account: null, dock: "courier", locale, pushOn, apiUrl: next, token: null, partner: null });
        return;
      }
      persistNow({ accountId: account?.id ?? null, account, dock, locale, pushOn, apiUrl: next });
    },
    [account, dock, locale, persistNow, pushOn],
  );

  function restoreCachedCourier(sess: SessionSnap, cached: Account) {
    const nextPartner = sess.partner ?? blankPartner(cached.phone, cached.name, "courier");
    partnerRef.current = nextPartner;
    setPartnerState(nextPartner);
    setSessionToken(sess.token ?? "");
    setAccount(cached);
    setDockState(sess.dock === "admin" && cached.isAdmin ? "admin" : "courier");
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const sess = await hydrateApp();
      if (cancelled) return;
      setApiUrlState(getApiUrl());
      if (sess) {
        setLocaleState(sess.locale);
        setDockState(sess.dock === "admin" ? "admin" : "courier");
        setPushOnState(sess.pushOn);
        setApiUrlState(sess.apiUrl);
        partnerRef.current = sess.partner;
        setPartnerState(sess.partner);
        if (sess.token && isDemoToken(sess.token)) {
          setSessionToken("");
          partnerRef.current = null;
          setPartnerState(null);
          setAccount(null);
          await saveSession({ ...sess, accountId: null, account: null, token: null, partner: null, dock: "courier" });
        } else if (sess.token) {
          setSessionToken(sess.token);
          const cached = sess.account?.role === "courier" ? sess.account : null;
          try {
            let seed: Account | null = null;
            let last: unknown = null;
            for (let attempt = 0; attempt < 3; attempt += 1) {
              try {
                seed = await api.getAccount(sess.accountId ?? cached?.id ?? "");
                break;
              } catch (caught) {
                last = caught;
                const gone = caught instanceof Error && caught.message.includes("Sessiya yo'q");
                if (!gone || attempt === 2) break;
                await new Promise((resolve) => setTimeout(resolve, 800));
              }
            }
            if (cancelled) return;
            if (seed?.role === "courier") {
              const home: AppDock = sess.dock === "admin" && seed.isAdmin ? "admin" : "courier";
              const nextPartner = sess.partner ?? blankPartner(seed.phone, seed.name, "courier");
              partnerRef.current = nextPartner;
              setPartnerState(nextPartner);
              setAccount(seed);
              setDockState(home);
              await saveSession({ ...sess, accountId: seed.id, account: seed, dock: home, partner: nextPartner, token: sess.token });
            } else if (cached) {
              restoreCachedCourier(sess, cached);
            } else if (last instanceof Error && last.message.includes("Sessiya yo'q")) {
              setSessionToken("");
              setAccount(null);
              await saveSession({ ...sess, accountId: null, account: null, dock: "courier", token: null });
            }
          } catch {
            if (cancelled) return;
            if (cached) restoreCachedCourier(sess, cached);
          }
        }
      }
      readyRef.current = true;
      setReady(true);
      if (sess?.pushOn !== false && !isDemoToken(sess?.token)) void preparePush(sess?.accountId);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setPartner = useCallback((next: PartnerProfile) => {
    partnerRef.current = next;
    setPartnerState(next);
    persistNow({ accountId: account?.id ?? null, account, dock, locale, pushOn, partner: next });
  }, [account, dock, locale, persistNow, pushOn]);

  const value = useMemo<SessionValue>(
    () => ({
      account,
      dock,
      locale,
      pushOn,
      apiUrl,
      setApiUrl,
      setPushOn,
      setLocale,
      t,
      setDock,
      signIn,
      replaceAccount,
      signOut,
      partner,
      setPartner,
    }),
    [account, dock, locale, pushOn, apiUrl, setApiUrl, setPushOn, setLocale, setDock, signIn, replaceAccount, signOut, partner, setPartner],
  );

  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center bg-white px-6">
        <BrandLogo width={180} />
        <Text className="mt-4 text-sm text-muted">{t("boot.wait")}</Text>
      </View>
    );
  }

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

function blankPartner(phone: string, name: string, active: PartnerProfile["active"]): PartnerProfile {
  return {
    phone,
    name,
    roles: [active],
    active,
    driverId: null,
    cardId: null,
    gallery: [],
    trade: "",
    about: "",
    avatar: null,
    views: 0,
    calls: 0,
  };
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error("Sessiya topilmadi.");
  }
  return value;
}

export function useT() {
  const { t: translate, locale } = useSession();
  void locale;
  return translate;
}
