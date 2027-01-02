import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "../components/Screen";
import { StatusPill } from "../components/StatusPill";
import { statusLabel } from "../components/orderStatus";
import { useSession } from "../context/Session";
import { alertPing } from "../services/alert";
import { api } from "../services/api";
import { isDemoToken } from "../services/demoAuth";
import { formatMoney } from "../services/money";
import { openMapsChooser } from "../services/maps";
import { takeProofPhoto } from "../services/photo";
import { getSessionToken } from "../services/sessionToken";
import type { MapPoint } from "../services/distance";
import { VEHICLE_LABEL, etaMinutes, guessDistrict, lastDropoff, listRadiusKm } from "../server/rules";
import type { CourierBoard, CourierOrder, ErrandJob, ErrandOffer } from "../types";
import { OrderDetailSheet, actionLabel, stopViews } from "../components/OrderDetailSheet";
import { CourierKassaCard } from "../components/CourierKassaCard";
import { BrandSheet } from "../components/BrandSheet";
import { CourierHomeDesk, type HomeActiveCard, type HomeNextCard } from "../components/CourierHomeDesk";
import { InboxPanel } from "../components/InboxPanel";
import { ProfilePanel } from "../components/ProfilePanel";
import { RoleSwitcher } from "../components/RoleSwitcher";
import { AdminEntry } from "../components/DemoDock";
import { CourierTabBar, type CourierPage } from "../components/CourierTabBar";
import { WorkShiftSlider } from "../components/WorkShiftSlider";
import { HistoryStats } from "../components/HistoryStats";
import { useCourierHeartbeat } from "../hooks/useCourierHeartbeat";
import { useHardwareBack } from "../hooks/useHardwareBack";
import { useInbox } from "../hooks/useInbox";

function confirmRelease(
  penalty: number,
  noShow: boolean,
  work: () => void,
  t: (key: string, vars?: Record<string, string | number>) => string,
) {
  Alert.alert(
    noShow ? t("courier.noshow") : t("courier.release_title"),
    noShow
      ? t("courier.release_noshow")
      : penalty > 0
        ? t("courier.release_pen", { money: formatMoney(penalty) })
        : t("courier.release_free"),
    [
      { text: t("no"), style: "cancel" },
      { text: noShow ? t("close") : t("courier.release"), style: "destructive", onPress: work },
    ],
  );
}

type ListTab = "active" | "history";
type Opened = { kind: "order" | "errand"; id: string };
type ProofDraft = { id: string; pickup?: string; dropoff?: string; signature?: string };

const offerSound = require("../../assets/sounds/order_alert.mp3");

const emptyBoard: CourierBoard = {
  active: null,
  ping: null,
  errandPing: null,
  nearby: [],
  waiting: [],
  waitingErrands: [],
  completed: [],
  errands: [],
  activeErrand: null,
  completedErrands: [],
  pins: [],
};

function useMsLeft(until: number | null): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (until == null) {
      setLeft(0);
      return;
    }
    const end = until;
    function tick() {
      setLeft(Math.max(0, end - Date.now()));
    }
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [until]);
  return left;
}

export function CourierHomeScreen() {
  const { account, replaceAccount, t } = useSession();
  const insets = useSafeAreaInsets();
  const userId = account?.id;
  const { inbox, markRead } = useInbox(userId);
  const [board, setBoard] = useState<CourierBoard>(emptyBoard);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<ListTab>("active");
  const [page, setPage] = useState<CourierPage>("home");
  const [inboxOpen, setInboxOpen] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [draft, setDraft] = useState<ProofDraft | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingPlayer = useAudioPlayer(offerSound);

  function stopOfferSound() {
    try {
      pingPlayer.pause();
    } catch {
      // Ovoz allaqachon tugagan bo'lishi mumkin.
    }
  }

  const load = useCallback(async () => {
    if (!userId || isDemoToken(getSessionToken())) return;
    try {
      const [nextAccount, nextBoard] = await Promise.all([
        api.getAccount(userId),
        api.getCourierBoard(userId, AppState.currentState === "active"),
      ]);
      replaceAccount(nextAccount);
      setBoard(nextBoard);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Buyurtmalar ochilmadi.");
    } finally {
      setLoaded(true);
    }
  }, [userId, replaceAccount]);

  useEffect(() => {
    void load();
  }, [load]);

  const onBoard = useCallback((next: CourierBoard) => {
    setBoard(next);
    setError(null);
  }, []);
  useCourierHeartbeat(userId, onBoard);

  const pingShown = useRef<string | null>(null);

  const onHardwareBack = useCallback(() => {
    if (opened) {
      setOpened(null);
      return true;
    }
    if (inboxOpen) {
      setInboxOpen(false);
      return true;
    }
    if (page !== "home") {
      setPage("home");
      return true;
    }
    return false;
  }, [opened, inboxOpen, page]);
  useHardwareBack(onHardwareBack);

  useEffect(() => {
    void setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: "mixWithOthers",
      shouldPlayInBackground: false,
    });
  }, []);

  useEffect(() => {
    const incomingOrder = board.ping;
    const incomingErrand = board.errandPing;
    const incoming = incomingOrder ?? incomingErrand;
    if (!incoming) return;
    if (pingShown.current === incoming.id) return;
    pingShown.current = incoming.id;
    setInboxOpen(false);
    setPage("home");
    void alertPing(pingPlayer);
  }, [board.ping, board.errandPing, pingPlayer]);

  useEffect(() => {
    if (!opened) {
      setDraft(null);
      return;
    }
    setDraft((prev) => (prev?.id === opened.id ? prev : { id: opened.id }));
  }, [opened]);

  async function run(work: () => Promise<CourierBoard>, preview?: CourierBoard | null) {
    const snap = board;
    if (preview) setBoard(preview);
    setBusy(true);
    try {
      setBoard(await work());
      if (account) {
        replaceAccount(await api.getAccount(account.id));
      }
      setError(null);
      return true;
    } catch (caught) {
      setBoard(snap);
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function toggleShift(on: boolean): Promise<boolean> {
    if (!account) return false;
    if (!account.docs?.ready) {
      setPage("profile");
      return false;
    }
    const snap = account;
    replaceAccount({ ...account, shiftOn: on, shiftStartedAt: on ? Date.now() : null });
    if (isDemoToken(getSessionToken())) return true;
    try {
      replaceAccount(await api.setShift(account.id, on));
      setError(null);
      return true;
    } catch (caught) {
      replaceAccount(snap);
      setError(caught instanceof Error ? caught.message : t("fail.generic"));
      return false;
    }
  }

  const needle = "";
  const nearby = useMemo(
    () =>
      board.nearby.filter((order) =>
        matches(needle, order.item, order.senderName, order.pickup, order.dropoff),
      ),
    [board.nearby, needle],
  );
  const errands = useMemo(
    () => board.errands.filter((errand) => matches(needle, errand.item, errand.district, errand.pickup)),
    [board.errands, needle],
  );
  const waiting = useMemo(
    () =>
      board.waiting.filter((order) =>
        matches(needle, order.item, order.senderName, order.pickup, order.dropoff),
      ),
    [board.waiting, needle],
  );
  const waitingErrands = useMemo(
    () => board.waitingErrands.filter((errand) => matches(needle, errand.item, errand.district, errand.pickup)),
    [board.waitingErrands, needle],
  );
  const earnings =
    board.completed
      .filter((order) => order.status === "delivered")
      .reduce((sum, order) => sum + order.courierPayout, 0) +
    board.completedErrands
      .filter((errand) => errand.status === "delivered")
      .reduce((sum, errand) => sum + (errand.collectFromCustomer - errand.productPrice), 0);
  const historyDone =
    board.completed.filter((order) => order.status === "delivered").length +
    board.completedErrands.filter((errand) => errand.status === "delivered").length;
  const historyCancel =
    board.completed.filter((order) => order.status === "cancelled").length +
    board.completedErrands.filter((errand) => errand.status === "cancelled").length;
  const historyFee = board.completed
    .filter((order) => order.commissionCharged)
    .reduce((sum, order) => sum + order.commission, 0);
  const pastOrders = board.completed.filter((order) =>
    matches(needle, order.item, order.senderName, order.pickup, order.dropoff),
  );
  const pastErrands = board.completedErrands.filter((errand) =>
    matches(needle, errand.item, errand.district, errand.pickup),
  );

  const liveOrder =
    opened?.kind === "order"
      ? [board.ping, board.active, ...board.waiting, ...board.nearby, ...board.completed].find((item) => item?.id === opened.id) ?? null
      : null;
  const liveErrand =
    opened?.kind === "errand"
      ? board.errandPing?.id === opened.id
        ? board.errandPing
        : board.activeErrand?.id === opened.id
          ? board.activeErrand
          : board.waitingErrands.find((item) => item.id === opened.id) ??
            board.errands.find((item) => item.id === opened.id) ??
            board.completedErrands.find((item) => item.id === opened.id) ??
            null
      : null;
  const errandJob: ErrandJob | null = liveErrand && isErrandJob(liveErrand) ? liveErrand : null;
  const errandOffer: ErrandOffer | null = liveErrand && !isErrandJob(liveErrand) ? liveErrand : null;
  const sheetOpen = Boolean(liveOrder || liveErrand);
  const activeJump = board.active
    ? { kind: "order" as const, id: board.active.id }
    : board.activeErrand
      ? { kind: "errand" as const, id: board.activeErrand.id }
      : null;
  const showingActive = Boolean(
    activeJump && page === "orders" && opened?.kind === activeJump.kind && opened.id === activeJump.id,
  );

  const pingUntil = liveOrder?.offeredToYou
    ? liveOrder.pingUntil
    : errandOffer?.offeredToYou
      ? errandOffer.pingUntil
      : board.ping?.pingUntil ?? board.errandPing?.pingUntil ?? null;
  const pingLeft = useMsLeft(pingUntil);
  const liveKm = liveOrder?.courierKm ?? errandOffer?.courierKm ?? errandJob?.courierKm ?? null;
  const pingHint =
    ((liveOrder?.offeredToYou || errandOffer?.offeredToYou) && pingLeft > 0)
      ? liveKm != null
        ? `${t("courier.from_you", { km: liveKm })} · ${Math.ceil(pingLeft / 1000)} s`
        : `Qabul qilish uchun ${Math.ceil(pingLeft / 1000)} s`
      : liveKm != null
        ? t("courier.from_you", { km: liveKm })
        : null;
  const orderRoute = liveOrder ? courierRoute(liveOrder, t) : null;
  const errandRoutePoint = liveErrand ? errandRoute(errandJob, errandOffer, t) : null;

  function proofUri(id: string, key: "pickup" | "dropoff" | "signature"): string | null {
    if (draft?.id !== id) return null;
    return draft[key] ?? null;
  }

  async function capture(kind: "pickup" | "dropoff") {
    if (!opened) return;
    try {
      const uri = await takeProofPhoto();
      if (!uri) return;
      setDraft((prev) => ({
        ...(prev?.id === opened.id ? prev : { id: opened.id }),
        id: opened.id,
        [kind]: uri,
      }));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Rasm olinmadi.");
    }
  }

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  function closeSheetSoon(kind: Opened["kind"], id: string, wait = 2000) {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      setOpened((current) => (current?.kind === kind && current.id === id ? null : current));
    }, wait);
  }

  function openJob(next: Opened) {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setInboxOpen(false);
    setOpened(next);
    setPage("orders");
  }

  async function advanceOrder() {
    if (!account || !liveOrder) return;
    if (liveOrder.status === "posted") {
      const ok = await run(() => api.acceptOrder(account.id, liveOrder.id));
      if (ok) stopOfferSound();
      return;
    }
    if (liveOrder.status === "accepted") {
      if (liveOrder.arriveAllowed) {
        await run(() => api.markArrived(account.id, liveOrder.id));
        return;
      }
      const photo = liveOrder.pickupPhoto ?? proofUri(liveOrder.id, "pickup");
      await run(() => api.markPickedUp(account.id, liveOrder.id, photo ?? ""));
      return;
    }
    if (liveOrder.status === "picked_up") {
      if (!lastDropoff(liveOrder.dropoffs, liveOrder.stopIndex)) {
        await run(() => api.markDelivered(account.id, liveOrder.id, liveOrder.dropoffPhoto ?? ""));
        return;
      }
      const photo = liveOrder.dropoffPhoto ?? proofUri(liveOrder.id, "dropoff");
      const orderId = liveOrder.id;
      const started = Date.now();
      const ok = await run(() =>
        api.markDelivered(
          account.id,
          orderId,
          photo ?? "",
          liveOrder.signature ?? proofUri(orderId, "signature"),
        ),
      );
      if (ok) closeSheetSoon("order", orderId, Math.max(0, 2000 - (Date.now() - started)));
    }
  }

  async function advanceErrand() {
    if (!account || !liveErrand) return;
    if (errandOffer) {
      const ok = await run(() => api.acceptErrand(account.id, errandOffer.id));
      if (ok) stopOfferSound();
      return;
    }
    if (errandJob?.status === "accepted") {
      if (errandJob.arriveAllowed) {
        await run(() => api.markArrived(account.id, errandJob.id));
        return;
      }
      const photo = errandJob.pickupPhoto ?? proofUri(errandJob.id, "pickup");
      await run(() => api.markErrandPickedUp(account.id, errandJob.id, photo ?? ""));
      return;
    }
    if (errandJob?.status === "picked_up") {
      const photo = errandJob.dropoffPhoto ?? proofUri(errandJob.id, "dropoff");
      const errandId = errandJob.id;
      const started = Date.now();
      const ok = await run(() =>
        api.markErrandDelivered(
          account.id,
          errandId,
          photo ?? "",
          errandJob.signature ?? proofUri(errandId, "signature"),
        ),
      );
      if (ok) closeSheetSoon("errand", errandId, Math.max(0, 2000 - (Date.now() - started)));
    }
  }

  function activeJobs() {
    return (
      <View className="mt-4">
        {board.active ? (
          <MineCard
            title={t("courier.mine_order")}
            item={board.active.item}
            status={board.active.status}
            onOpen={() => openJob({ kind: "order", id: board.active!.id })}
          />
        ) : null}
        {board.activeErrand ? (
          <MineCard
            title={t("courier.mine_errand")}
            item={board.activeErrand.item}
            status={board.activeErrand.status}
            onOpen={() => openJob({ kind: "errand", id: board.activeErrand!.id })}
          />
        ) : null}
        {waiting.length > 0 || waitingErrands.length > 0 ? (
          <View className="mb-4">
            <Text className="mb-3 text-sm font-bold tracking-wide text-ink">{t("courier.new_orders")}</Text>
            {waiting.map((order) => (
              <JobOfferCard
                key={order.id}
                item={order.item}
                pickup={order.pickup}
                dropoffs={offerDropoffs(order)}
                map={false}
                km={order.courierKm}
                ping={false}
                fee={order.deliveryFee}
                vehicle={order.vehicle}
                onOpen={() => openJob({ kind: "order", id: order.id })}
              />
            ))}
            {waitingErrands.map((errand) => (
              <ErrandOfferCard
                key={errand.id}
                errand={errand}
                map={false}
                onOpen={() => openJob({ kind: "errand", id: errand.id })}
              />
            ))}
          </View>
        ) : null}
        {nearby.length === 0 && errands.length === 0 && waiting.length === 0 && waitingErrands.length === 0 && !board.active && !board.activeErrand ? (
          <View className="rounded-2xl bg-card px-5 py-8">
            <Text className="text-base font-semibold text-ink">{t("courier.empty")}</Text>
            {(() => {
              const hint = !account?.docs?.ready
                ? (account?.docs?.pending ?? 0) > 0
                  ? t("courier.need_review")
                  : t("courier.need_docs")
                : account.shiftOn
                  ? t("courier.need_jobs", { km: listRadiusKm() })
                  : null;
              return hint ? <Text className="mt-2 text-sm text-muted">{hint}</Text> : null;
            })()}
          </View>
        ) : (
          nearby.map((order) => (
            <JobOfferCard
              key={order.id}
              item={order.item}
              pickup={order.pickup}
              dropoffs={offerDropoffs(order)}
              map={false}
              km={order.courierKm}
              ping={order.offeredToYou}
              fee={order.deliveryFee}
              vehicle={order.vehicle}
              onOpen={() => openJob({ kind: "order", id: order.id })}
            />
          ))
        )}
        {errands.map((errand) => (
            <ErrandOfferCard
            key={errand.id}
            errand={errand}
            map={false}
            onOpen={() => openJob({ kind: "errand", id: errand.id })}
          />
        ))}
      </View>
    );
  }

  const profileOpen = page === "profile";
  const fill = page === "orders" && sheetOpen;
  const firstName = (account?.name ?? "").trim().split(/\s+/)[0] || "kuryer";
  const homeActive = homeActiveCard(board, t);
  const homeNext = homeNextCard(board);
  const dayStart = startOfLocalDay();
  const todayJobs = [
    ...board.completed,
    ...board.completedErrands,
    ...(board.active ? [board.active] : []),
    ...(board.activeErrand ? [board.activeErrand] : []),
  ];
  const todayCount = todayJobs.filter((job) => jobDay(job) >= dayStart).length;
  const doneToday = [...board.completed, ...board.completedErrands].filter(
    (job) => job.status === "delivered" && (job.deliveredAt ?? 0) >= dayStart,
  );
  const todayIncome = formatMoney(
    doneToday.reduce((sum, job) => {
      if ("courierPayout" in job) return sum + job.courierPayout;
      return sum + (job.collectFromCustomer - job.productPrice);
    }, 0),
  );

  async function advanceHome() {
    if (!account) return;
    if (board.ping && !board.active) {
      const ok = await run(() => api.acceptOrder(account.id, board.ping!.id));
      if (ok) stopOfferSound();
      return;
    }
    if (board.errandPing && !board.activeErrand) {
      const ok = await run(() => api.acceptErrand(account.id, board.errandPing!.id));
      if (ok) stopOfferSound();
      return;
    }
    const job = board.active;
    if (job) {
      if (job.status === "accepted") {
        if (job.arriveAllowed) {
          await run(() => api.markArrived(account.id, job.id), { ...board, active: { ...job, arriveAllowed: false } });
          return;
        }
        await run(
          () => api.markPickedUp(account.id, job.id, job.pickupPhoto ?? ""),
          { ...board, active: { ...job, status: "picked_up" } },
        );
        return;
      }
      if (job.status === "picked_up") {
        await run(
          () => api.markDelivered(account.id, job.id, job.dropoffPhoto ?? "", job.signature),
          { ...board, active: { ...job, status: "delivered" } },
        );
      }
      return;
    }
    const errand = board.activeErrand;
    if (!errand) return;
    if (errand.status === "accepted") {
      if (errand.arriveAllowed) {
        await run(() => api.markArrived(account.id, errand.id));
        return;
      }
      await run(
        () => api.markErrandPickedUp(account.id, errand.id, errand.pickupPhoto ?? ""),
        { ...board, activeErrand: { ...errand, status: "picked_up" } },
      );
      return;
    }
    if (errand.status === "picked_up") {
      await run(
        () => api.markErrandDelivered(account.id, errand.id, errand.dropoffPhoto ?? "", errand.signature),
        { ...board, activeErrand: { ...errand, status: "delivered" } },
      );
    }
  }

  function openHomeNavigator() {
    const job = board.active;
    if (job) {
      const goingDrop = job.status === "picked_up";
      const dest = goingDrop
        ? mapPoint(job.dropoffs[job.stopIndex]?.lat ?? job.dropoffLat, job.dropoffs[job.stopIndex]?.lng ?? job.dropoffLng)
        : mapPoint(job.pickupLat, job.pickupLng);
      if (!dest) return;
      openMapsChooser(dest, goingDrop ? job.dropoff : job.pickup, goingDrop ? mapPoint(job.pickupLat, job.pickupLng) : null);
      return;
    }
    const errand = board.activeErrand;
    if (errand) {
      const goingDrop = errand.status === "picked_up";
      const dest = goingDrop ? mapPoint(errand.dropoffLat, errand.dropoffLng) : mapPoint(errand.pickupLat, errand.pickupLng);
      if (!dest) return;
      openMapsChooser(dest, goingDrop ? errand.dropoff : errand.pickup, goingDrop ? mapPoint(errand.pickupLat, errand.pickupLng) : null);
      return;
    }
    const ping = board.ping ?? board.errandPing;
    if (!ping) return;
    const dest = mapPoint(ping.pickupLat, ping.pickupLng);
    if (dest) openMapsChooser(dest, ping.pickup);
  }

  return (
    <View className="flex-1">
    <Screen
      scroll={!fill}
      compact={profileOpen}
      onRefresh={page === "home" ? () => void load() : undefined}
      footer={
        page === "home" && !inboxOpen ? (
          <View className="bg-canvas items-center px-4 pb-3 pt-2">
            <WorkShiftSlider
              online={Boolean(account?.shiftOn)}
              disabled={busy}
              startLabel={t("home.work_start")}
              endLabel={t("home.work_end")}
              accessibilityHint={account?.shiftOn ? t("home.work_end_hint") : t("home.work_start_hint")}
              onToggle={(on) => toggleShift(on)}
            />
          </View>
        ) : undefined
      }
    >
      <View className={fill ? "flex-1 px-4 pt-3" : page === "home" ? "flex-1 pt-1" : "px-4 pt-3"}>
        {page !== "home" ? (
          <View className="flex-row items-center">
            <BrandSheet size={44} />
            <View className="ml-3 flex-1">
              <Text className="text-base font-semibold text-ink" numberOfLines={1}>
                {profileOpen ? t("nav.profile") : t("nav.jobs")}
              </Text>
              {account?.name && !profileOpen ? (
                <Text className="text-lg font-bold text-ink" numberOfLines={1}>
                  {account.name.toLocaleUpperCase("uz-UZ")}
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}
        {error && !profileOpen ? <Text className={`${page === "home" ? "px-4" : ""} mt-2 text-sm text-[#DC4545]`}>{error}</Text> : null}

        {page === "home" && !inboxOpen ? (
          <CourierHomeDesk
            firstName={firstName}
            online={Boolean(account?.shiftOn)}
            unread={inbox.unread}
            loading={!loaded}
            active={homeActive}
            next={homeNext}
            todayCount={todayCount}
            doneCount={doneToday.length}
            income={todayIncome}
            busy={busy}
            onBell={() => setInboxOpen(true)}
            onOpenActive={() => {
              if (homeActive) openJob({ kind: homeActive.kind, id: homeActive.id });
            }}
            onOpenNext={() => {
              if (homeNext) openJob({ kind: homeNext.kind, id: homeNext.id });
            }}
            onSeeAll={() => {
              setTab("active");
              setPage("orders");
            }}
            onNavigator={openHomeNavigator}
            onPrimary={() => void advanceHome()}
          />
        ) : null}

        {page === "home" && inboxOpen ? (
          <View className="px-4">
            <InboxPanel
              notes={inbox.notes}
              onOpen={(note) => void markRead(note.id)}
              onReadAll={() => void markRead()}
              onClose={() => setInboxOpen(false)}
            />
          </View>
        ) : null}

        {profileOpen && account ? (
          <>
            <ProfilePanel onClose={() => setPage("home")} />
            <CourierKassaCard
              userId={account.id}
              onChanged={async () => {
                replaceAccount(await api.getAccount(account.id));
                setBoard(await api.getCourierBoard(account.id));
              }}
            />
            <AdminEntry />
            <RoleSwitcher />
          </>
        ) : null}

        {page === "orders" && liveOrder ? (
          <OrderDetailSheet
            item={liveOrder.item}
            who={liveOrder.senderName}
            status={liveOrder.status}
            pickup={liveOrder.pickup}
            dropoff={liveOrder.dropoff}
            stops={stopViews(liveOrder)}
            customerName={liveOrder.customerName}
            customerPhone={liveOrder.customerPhone}
            note={liveOrder.note}
            vehicle={liveOrder.vehicle}
            readyAt={liveOrder.readyAt}
            payout={liveOrder.courierPayout}
            commission={liveOrder.commission}
            acceptReason={liveOrder.acceptReason}
            hint={pingHint}
            routePoint={orderRoute?.point ?? null}
            routeSlot={orderRoute?.slot ?? null}
            pathFrom={liveOrder ? mapPoint(liveOrder.pickupLat, liveOrder.pickupLng) : null}
            dropPoint={
              liveOrder
                ? mapPoint(liveOrder.dropoffs[0]?.lat ?? liveOrder.dropoffLat, liveOrder.dropoffs[0]?.lng ?? liveOrder.dropoffLng)
                : null
            }
            dropPoints={liveOrder && liveOrder.dropoffs.length > 1 ? liveOrder.dropoffs.map((stop) => mapPoint(stop.lat, stop.lng)) : null}
            routeTitle={orderRoute?.title ?? null}
            arrivedAt={liveOrder.arrivedAt}
            waitFee={liveOrder.waitFee}
            cancelTotal={liveOrder.status === "cancelled" ? liveOrder.cancelTotal : null}
            cancelLabel={liveOrder.releaseAllowed ? liveOrder.releaseLabel : liveOrder.cancelLabel}
            primaryLabel={
              liveOrder.status === "accepted" && liveOrder.arriveAllowed
                ? t("action.arrived")
                : liveOrder.status === "picked_up" && !lastDropoff(liveOrder.dropoffs, liveOrder.stopIndex)
                  ? t("action.drop_n", { a: liveOrder.stopIndex + 1, b: liveOrder.dropoffs.length })
                  : actionLabel(liveOrder.status)
            }
            primaryDisabled={liveOrder.status === "posted" && !liveOrder.acceptAllowed}
            onPrimary={() => void advanceOrder()}
            secondaryLabel={
              liveOrder.status === "posted" && liveOrder.offeredToYou
                ? t("courier.reject")
                : liveOrder.status === "accepted" && liveOrder.noShowAllowed
                  ? t("courier.noshow")
                  : liveOrder.status === "accepted" && liveOrder.releaseAllowed
                    ? liveOrder.releasePenalty > 0
                      ? t("courier.release_m", { money: formatMoney(liveOrder.releasePenalty) })
                      : t("courier.release")
                    : null
            }
            secondaryDanger={liveOrder.status === "accepted" && liveOrder.noShowAllowed}
            onSecondary={
              liveOrder.status === "posted" && liveOrder.offeredToYou && account
                ? () =>
                    void run(() => api.declineOrder(account.id, liveOrder.id)).then((ok) => {
                      if (ok) setOpened(null);
                    })
                : liveOrder.status === "accepted" && account && liveOrder.releaseAllowed
                  ? () =>
                      confirmRelease(liveOrder.releasePenalty, liveOrder.noShowAllowed, () => {
                        void run(() => api.releaseOrder(account.id, liveOrder.id)).then((ok) => {
                          if (ok) setOpened(null);
                        });
                      }, t)
                  : undefined
            }
            proofRole="courier"
            pickupPhoto={liveOrder.pickupPhoto ?? proofUri(liveOrder.id, "pickup")}
            dropoffPhoto={liveOrder.dropoffPhoto ?? proofUri(liveOrder.id, "dropoff")}
            signature={liveOrder.signature ?? proofUri(liveOrder.id, "signature")}
            senderRating={liveOrder.senderRating}
            courierRating={liveOrder.courierRating}
            onPickupPhoto={
              liveOrder.status === "accepted" && !liveOrder.arriveAllowed ? () => void capture("pickup") : undefined
            }
            onDropoffPhoto={
              liveOrder.status === "picked_up" && lastDropoff(liveOrder.dropoffs, liveOrder.stopIndex)
                ? () => void capture("dropoff")
                : undefined
            }
            onSignature={
              liveOrder.status === "picked_up"
                ? (uri) =>
                    setDraft((prev) => ({
                      ...(prev?.id === liveOrder.id ? prev : { id: liveOrder.id }),
                      id: liveOrder.id,
                      signature: uri,
                    }))
                : undefined
            }
            onRate={
              liveOrder.status === "delivered" && account && liveOrder.courierRating == null
                ? (stars) => void run(() => api.rateAsCourier(account.id, liveOrder.id, stars))
                : undefined
            }
            onClose={() => setOpened(null)}
            chatUserId={account?.id}
            chatJobId={liveOrder.id}
            chatJobKind="order"
            stickyActions
          />
        ) : null}

        {page === "orders" && liveErrand ? (
          <OrderDetailSheet
            item={liveErrand.item}
            who={errandJob ? errandJob.district : errandOffer!.district}
            status={errandJob?.status ?? "posted"}
            pickup={liveErrand.pickup}
            dropoff={errandJob?.dropoff ?? null}
            customerName={null}
            customerPhone={errandJob?.customerPhone ?? null}
            vehicle={liveErrand.vehicle}
            readyAt={liveErrand.readyAt}
            note={
              errandOffer
                ? t("courier.buy_note", {
                    buy: formatMoney(errandOffer.productPrice),
                    take: formatMoney(errandOffer.collectFromCustomer),
                  })
                : errandJob
                  ? t("courier.take_note", { money: formatMoney(errandJob.collectFromCustomer) })
                  : null
            }
            payout={
              errandOffer
                ? errandOffer.collectFromCustomer - errandOffer.productPrice
                : errandJob
                  ? errandJob.collectFromCustomer - errandJob.productPrice
                  : null
            }
            commission={liveErrand.commission}
            acceptReason={errandOffer?.acceptReason ?? null}
            hint={pingHint}
            routePoint={errandRoutePoint?.point ?? null}
            routeSlot={errandRoutePoint?.slot ?? null}
            pathFrom={liveErrand ? mapPoint(liveErrand.pickupLat, liveErrand.pickupLng) : null}
            dropPoint={errandJob ? mapPoint(errandJob.dropoffLat, errandJob.dropoffLng) : null}
            routeTitle={errandRoutePoint?.title ?? null}
            arrivedAt={errandJob?.arrivedAt ?? null}
            waitFee={errandJob?.waitFee ?? null}
            cancelTotal={errandJob?.status === "cancelled" ? errandJob.cancelTotal : null}
            cancelLabel={errandJob?.releaseAllowed ? errandJob.releaseLabel : errandJob?.cancelLabel}
            primaryLabel={
              errandJob?.status === "accepted" && errandJob.arriveAllowed
                ? t("action.arrived")
                : actionLabel(errandJob?.status ?? "posted")
            }
            primaryDisabled={Boolean(errandOffer) && !errandOffer!.acceptAllowed}
            onPrimary={() => void advanceErrand()}
            secondaryLabel={
              errandOffer?.offeredToYou
                ? t("courier.reject")
                : errandJob?.status === "accepted" && errandJob.noShowAllowed
                  ? t("courier.noshow")
                  : errandJob?.status === "accepted" && errandJob.releaseAllowed
                    ? errandJob.releasePenalty > 0
                      ? t("courier.release_m", { money: formatMoney(errandJob.releasePenalty) })
                      : t("courier.release")
                    : null
            }
            secondaryDanger={errandJob?.status === "accepted" && errandJob.noShowAllowed}
            onSecondary={
              errandOffer?.offeredToYou && account
                ? () =>
                    void run(() => api.declineErrand(account.id, errandOffer.id)).then((ok) => {
                      if (ok) setOpened(null);
                    })
                : errandJob?.status === "accepted" && account && errandJob.releaseAllowed
                  ? () =>
                      confirmRelease(errandJob.releasePenalty, errandJob.noShowAllowed, () => {
                        void run(() => api.releaseErrand(account.id, errandJob.id)).then((ok) => {
                          if (ok) setOpened(null);
                        });
                      }, t)
                  : undefined
            }
            proofRole={errandJob ? "courier" : null}
            pickupPhoto={errandJob ? (errandJob.pickupPhoto ?? proofUri(errandJob.id, "pickup")) : null}
            dropoffPhoto={errandJob ? (errandJob.dropoffPhoto ?? proofUri(errandJob.id, "dropoff")) : null}
            signature={errandJob ? (errandJob.signature ?? proofUri(errandJob.id, "signature")) : null}
            senderRating={errandJob?.senderRating ?? null}
            courierRating={errandJob?.courierRating ?? null}
            onPickupPhoto={
              errandJob?.status === "accepted" && !errandJob.arriveAllowed ? () => void capture("pickup") : undefined
            }
            onDropoffPhoto={errandJob?.status === "picked_up" ? () => void capture("dropoff") : undefined}
            onSignature={
              errandJob?.status === "picked_up"
                ? (uri) =>
                    setDraft((prev) => ({
                      ...(prev?.id === errandJob.id ? prev : { id: errandJob.id }),
                      id: errandJob.id,
                      signature: uri,
                    }))
                : undefined
            }
            onClose={() => setOpened(null)}
            chatUserId={account?.id}
            chatJobId={liveErrand.id}
            chatJobKind="errand"
            stickyActions
          />
        ) : null}

        {page === "orders" && !sheetOpen ? (
          <>
            <View className="mt-4 flex-row">
              <Segment label={t("tab.active")} icon="list" selected={tab === "active"} onPress={() => setTab("active")} />
              <View className="w-2" />
              <Segment label={t("tab.history")} icon="time" selected={tab === "history"} onPress={() => setTab("history")} />
            </View>

        {tab === "history" ? (
          <View className="mt-3">
            <HistoryStats
              items={[
                { label: t("courier.delivered_n"), value: String(historyDone) },
                { label: t("courier.cancelled_n"), value: String(historyCancel) },
                { label: t("courier.income"), value: formatMoney(earnings) },
                { label: t("courier.fee_taken"), value: formatMoney(historyFee) },
              ]}
            />
            {pastOrders.length === 0 && pastErrands.length === 0 ? (
              <View className="rounded-2xl bg-card px-5 py-8">
                <Text className="text-base font-semibold text-ink">{t("sender.empty_hist")}</Text>
                <Text className="mt-2 text-sm text-muted">{t("courier.hist_hint")}</Text>
              </View>
            ) : null}
            {pastErrands.map((errand) => (
              <Pressable
                key={errand.id}
                onPress={() => openJob({ kind: "errand", id: errand.id })}
                accessibilityRole="button"
                className="mb-3 rounded-2xl bg-card p-4"
              >
                <Text className="text-base font-semibold text-ink">{errand.item}</Text>
                <Text className="mt-1 text-sm text-muted">{errand.district}</Text>
                <View className="mt-3">
                  <StatusPill status={errand.status} />
                </View>
                {errand.commissionCharged ? (
                  <Text className="mt-3 text-sm text-muted">{t("courier.cut", { money: formatMoney(errand.commission) })}</Text>
                ) : null}
              </Pressable>
            ))}
            {pastOrders.map((order) => (
              <Pressable
                key={order.id}
                onPress={() => openJob({ kind: "order", id: order.id })}
                accessibilityRole="button"
                className="mb-3 rounded-2xl bg-card p-4"
              >
                <Text className="text-base font-semibold text-ink">{order.item}</Text>
                <Text className="mt-1 text-sm text-muted">
                  {order.pickup} → {order.dropoff}
                </Text>
                <View className="mt-3">
                  <StatusPill status={order.status} />
                </View>
                {order.commissionCharged ? (
                  <Text className="mt-3 text-sm text-muted">{t("courier.cut", { money: formatMoney(order.commission) })}</Text>
                ) : null}
                {order.courierRating != null ? (
                  <Text className="mt-2 text-xs text-muted">{t("sender.rated", { n: order.courierRating })}</Text>
                ) : order.status === "delivered" ? (
                  <Text className="mt-2 text-xs font-semibold text-brand">{t("courier.rate_open")}</Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        ) : (
          activeJobs()
        )}
          </>
        ) : null}
      </View>
    </Screen>
    {activeJump && !showingActive && page !== "home" ? (
      <Pressable
        onPress={() => openJob(activeJump)}
        accessibilityRole="button"
        accessibilityLabel={t("courier.mine_order")}
        className="absolute right-4 flex-row items-center rounded-full bg-[#C2410C] px-4 py-3 active:opacity-90"
        style={{
          position: "absolute",
          right: 16,
          bottom: Math.max(insets.bottom, 6) + 58,
          zIndex: 50,
          elevation: 12,
        }}
      >
        <Ionicons name="cube" size={18} color="#FFFFFF" />
        <Text className="ml-2 text-sm font-bold text-white" numberOfLines={1}>
          {t("courier.mine_order")}
        </Text>
      </Pressable>
    ) : null}
    <CourierTabBar
      page={page}
      unread={inbox.unread}
      onChange={(next) => {
        setInboxOpen(false);
        setOpened(null);
        setPage(next);
      }}
    />
    </View>
  );
}

function matches(needle: string, ...parts: string[]) {
  if (!needle) return true;
  return parts.join(" ").toLowerCase().includes(needle);
}

function mapPoint(lat: number | null | undefined, lng: number | null | undefined): MapPoint | null {
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function shortOrderNo(id: string): string {
  const digits = id.replace(/\D/g, "");
  if (digits.length >= 4) return digits.slice(-4);
  return id.replace(/-/g, "").slice(-4).toUpperCase();
}

function startOfLocalDay(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function jobDay(job: { acceptedAt: number | null; deliveredAt: number | null; cancelledAt: number | null; readyAt?: number }): number {
  return job.deliveredAt ?? job.acceptedAt ?? job.cancelledAt ?? job.readyAt ?? 0;
}

function formatWindow(readyAt: number): string {
  const start = new Date(readyAt);
  const end = new Date(readyAt + 30 * 60 * 1000);
  const hh = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${hh(start)}-${hh(end)}`;
}

function homeActiveCard(
  board: CourierBoard,
  t: (key: string, vars?: Record<string, string | number>) => string,
): HomeActiveCard | null {
  if (board.ping && !board.active) {
    const ping = board.ping;
    return {
      kind: "order",
      id: ping.id,
      orderNo: shortOrderNo(ping.id),
      status: ping.status,
      pickup: ping.pickup,
      dropoff: ping.dropoff,
      etaMin: etaMinutes(ping.courierKm),
      primaryLabel: actionLabel("posted"),
      primaryDisabled: !ping.acceptAllowed,
    };
  }
  if (board.errandPing && !board.activeErrand) {
    const ping = board.errandPing;
    return {
      kind: "errand",
      id: ping.id,
      orderNo: shortOrderNo(ping.id),
      status: "posted",
      pickup: ping.pickup,
      dropoff: t("sheet.hidden"),
      etaMin: etaMinutes(ping.courierKm),
      primaryLabel: actionLabel("posted"),
      primaryDisabled: !ping.acceptAllowed,
    };
  }
  if (board.active) {
    const job = board.active;
    const label =
      job.status === "accepted" && job.arriveAllowed
        ? t("action.arrived")
        : job.status === "picked_up" && !lastDropoff(job.dropoffs, job.stopIndex)
          ? t("action.drop_n", { a: job.stopIndex + 1, b: job.dropoffs.length })
          : actionLabel(job.status);
    return {
      kind: "order",
      id: job.id,
      orderNo: shortOrderNo(job.id),
      status: job.status,
      pickup: job.pickup,
      dropoff: job.dropoff,
      etaMin: etaMinutes(job.courierKm),
      primaryLabel: label,
      primaryDisabled: false,
    };
  }
  if (!board.activeErrand) return null;
  const errand = board.activeErrand;
  const label =
    errand.status === "accepted" && errand.arriveAllowed ? t("action.arrived") : actionLabel(errand.status);
  return {
    kind: "errand",
    id: errand.id,
    orderNo: shortOrderNo(errand.id),
    status: errand.status,
    pickup: errand.pickup,
    dropoff: errand.dropoff,
    etaMin: etaMinutes(errand.courierKm),
    primaryLabel: label,
    primaryDisabled: false,
  };
}

function homeNextCard(board: CourierBoard): HomeNextCard | null {
  const skip = new Set(
    [board.active?.id, board.activeErrand?.id, board.ping?.id, board.errandPing?.id].filter(Boolean) as string[],
  );
  const order = board.waiting.find((item) => !skip.has(item.id)) ?? board.nearby.find((item) => !skip.has(item.id));
  if (order) {
    return {
      kind: "order",
      id: order.id,
      orderNo: shortOrderNo(order.id),
      window: formatWindow(order.readyAt),
      place: guessDistrict(order.pickup) ?? order.pickup,
    };
  }
  const errand =
    board.waitingErrands.find((item) => !skip.has(item.id)) ?? board.errands.find((item) => !skip.has(item.id));
  if (!errand) return null;
  return {
    kind: "errand",
    id: errand.id,
    orderNo: shortOrderNo(errand.id),
    window: formatWindow(errand.readyAt),
    place: errand.district || errand.pickup,
  };
}

function courierRoute(
  order: CourierOrder,
  t: (key: string, vars?: Record<string, string | number>) => string,
): { point: { lat: number; lng: number }; slot: "pickup" | "drop"; title: string } | null {
  if (order.status === "delivered" || order.status === "cancelled") return null;
  if (order.status === "picked_up") {
    const stop = order.dropoffs[order.stopIndex] ?? order.dropoffs[order.dropoffs.length - 1];
    if (stop) {
      return {
        point: { lat: stop.lat, lng: stop.lng },
        slot: "drop" as const,
        title: order.dropoffs.length > 1 ? t("courier.route_stop", { n: order.stopIndex + 1 }) : t("courier.route_drop"),
      };
    }
    if (order.dropoffLat == null || order.dropoffLng == null) return null;
    return {
      point: { lat: order.dropoffLat, lng: order.dropoffLng },
      slot: "drop" as const,
      title: t("courier.route_drop"),
    };
  }
  if (order.pickupLat == null || order.pickupLng == null) return null;
  return {
    point: { lat: order.pickupLat, lng: order.pickupLng },
    slot: "pickup" as const,
    title: t("courier.route_pick"),
  };
}

function errandRoute(
  job: ErrandJob | null,
  offer: ErrandOffer | null,
  t: (key: string, vars?: Record<string, string | number>) => string,
): { point: { lat: number; lng: number }; slot: "pickup" | "drop"; title: string } | null {
  if (job) {
    if (job.status === "delivered" || job.status === "cancelled") return null;
    if (job.status === "picked_up") {
      if (job.dropoffLat == null || job.dropoffLng == null) return null;
      return { point: { lat: job.dropoffLat, lng: job.dropoffLng }, slot: "drop" as const, title: t("courier.route_drop") };
    }
    if (job.pickupLat == null || job.pickupLng == null) return null;
    return { point: { lat: job.pickupLat, lng: job.pickupLng }, slot: "pickup" as const, title: t("courier.route_pick") };
  }
  if (offer?.pickupLat == null || offer.pickupLng == null) return null;
  return { point: { lat: offer.pickupLat, lng: offer.pickupLng }, slot: "pickup" as const, title: t("courier.route_pick") };
}

function isErrandJob(value: ErrandOffer | ErrandJob): value is ErrandJob {
  return "dropoff" in value && "customerPhone" in value && "status" in value;
}

function Segment({
  icon,
  label,
  selected,
  onPress,
}: {
  icon: "list" | "time";
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`flex-1 flex-row items-center justify-center rounded-2xl py-3 ${selected ? "bg-brand" : "bg-card"}`}
    >
      <Ionicons
        name={icon === "list" ? "list" : "time-outline"}
        size={16}
        color={selected ? "#FFFFFF" : "#667085"}
      />
      <Text className={`ml-2 text-sm font-semibold ${selected ? "text-white" : "text-muted"}`}>{label}</Text>
    </Pressable>
  );
}

function WaitingHead({ item, who }: { item: string; who?: string }) {
  const { t } = useSession();
  return (
    <>
      <View className="flex-row items-start justify-between">
        <Text className="flex-1 pr-3 text-lg font-bold text-ink">{item}</Text>
        <View className="flex-row items-center">
          <View className="mr-1.5 h-2 w-2 rounded-full bg-[#F5A524]" />
          <Text className="text-xs font-semibold text-[#C47E09]">{t("sheet.waiting")}</Text>
        </View>
      </View>
      {who ? <Text className="mt-1 text-xs font-medium uppercase tracking-wide text-muted">{who.toUpperCase()}</Text> : null}
    </>
  );
}

function Pin({ text, large }: { text: string; large: boolean }) {
  return (
    <View className="mt-2 flex-row">
      <Ionicons name="location-sharp" size={16} color="#98A2B3" />
      <Text className={`ml-2 flex-1 text-ink ${large ? "text-base font-semibold" : "text-base font-semibold leading-5"}`}>{text}</Text>
    </View>
  );
}

function offerDropoffs(order: CourierOrder): string[] {
  const labels = order.dropoffs.map((stop) => stop.label.trim()).filter(Boolean);
  return labels.length > 0 ? labels : [order.dropoff];
}

function OfferRoute({ pickup, dropoffs, large }: { pickup: string; dropoffs: string[]; large: boolean }) {
  const { t } = useSession();
  const text = large ? "text-base font-semibold" : "text-base font-semibold leading-5";
  const caption = large ? "text-[11px] text-muted" : "text-[13px] leading-4 text-muted";
  const stops = dropoffs.map((label) => label.trim()).filter((label) => label.length > 0);
  return (
    <View className="mt-2">
      <View className="flex-row">
        <View className="w-4 items-center">
          <View className="mt-1.5 h-2.5 w-2.5 rounded-full bg-[#F5A524]" />
        </View>
        <View className="ml-2 flex-1">
          <Text className={caption}>{t("create.pickup")}</Text>
          <Text className={`text-ink ${text}`}>{pickup}</Text>
        </View>
      </View>
      {stops.map((label, index) => (
        <View key={`${label}-${index}`}>
          <View className={`ml-[7px] w-px bg-[#D0D5DD] ${large ? "h-5" : "h-3"}`} />
          <View className="flex-row">
            <Ionicons name="location-sharp" size={16} color="#FF6A00" />
            <View className="ml-2 flex-1">
              <Text className={caption}>{`${t("create.drop")}:`}</Text>
              <Text className={`text-ink ${text}`}>{label}</Text>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

function JobOfferCard({
  item,
  pickup,
  dropoffs,
  map,
  km,
  ping,
  fee,
  vehicle,
  onOpen,
}: {
  item: string;
  pickup: string;
  dropoffs: string[];
  map: boolean;
  km: number | null;
  ping: boolean;
  fee: number;
  vehicle: CourierOrder["vehicle"];
  onOpen: () => void;
}) {
  const { t } = useSession();
  const stops = dropoffs.map((label) => label.trim()).filter((label) => label.length > 0);
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      className={`mb-3 rounded-2xl bg-[#E7EEF6] px-4 py-2.5 ${ping ? "border-2 border-brand" : ""}`}
    >
      <WaitingHead item={item} />
      {ping ? <Text className="mt-2 text-xs font-semibold text-[#C47E09]">{t("courier.offer")}</Text> : null}
      <OfferRoute pickup={pickup} dropoffs={stops} large={map} />
      {km != null ? <Text className="mt-2 text-sm font-semibold text-ink">{t("courier.from_you", { km })}</Text> : null}
      <Text className="mt-2 text-xs font-semibold text-ink">{VEHICLE_LABEL[vehicle]}</Text>
      <Text className="mt-2 self-end text-[21px] font-extrabold text-[#C2410C]">{formatMoney(fee)}</Text>
    </Pressable>
  );
}

function ErrandOfferCard({
  errand,
  map,
  onOpen,
}: {
  errand: ErrandOffer;
  map: boolean;
  onOpen: () => void;
}) {
  const { t } = useSession();
  const payout = errand.collectFromCustomer - errand.productPrice;
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      className={`mb-3 rounded-2xl bg-[#E7EEF6] px-4 py-2.5 ${errand.offeredToYou ? "border-2 border-brand" : ""}`}
    >
      <WaitingHead item={errand.item} who={errand.district} />
      {errand.offeredToYou ? <Text className="mt-2 text-xs font-semibold text-[#C47E09]">{t("courier.offer")}</Text> : null}
      <Pin text={errand.pickup} large={map} />
      {errand.courierKm != null ? (
        <Text className="mt-2 text-sm font-semibold text-ink">{t("courier.from_you", { km: errand.courierKm })}</Text>
      ) : null}
      <Text className="mt-2 text-xs font-semibold text-ink">{VEHICLE_LABEL[errand.vehicle]}</Text>
      <Text className="mt-3 text-xs text-muted">{t("courier.pay_own")}</Text>
      <Text className="text-sm font-semibold text-ink">{formatMoney(errand.productPrice)}</Text>
      <Text className="mt-1 text-xs text-muted">{t("courier.take", { money: formatMoney(errand.collectFromCustomer) })}</Text>
      <Text className="mt-2 self-end text-[21px] font-extrabold text-[#C2410C]">{formatMoney(payout)}</Text>
    </Pressable>
  );
}

function MineCard({
  title,
  item,
  status,
  onOpen,
}: {
  title: string;
  item: string;
  status: CourierOrder["status"];
  onOpen: () => void;
}) {
  const { t } = useSession();
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" className="mt-5 rounded-2xl bg-card p-4">
      <Text className="text-sm font-semibold text-brand">{title}</Text>
      <Text className="mt-2 text-lg font-semibold text-ink">{item}</Text>
      <Text className="mt-2 text-sm text-muted">{t("courier.open_card", { status: statusLabel[status] })}</Text>
    </Pressable>
  );
}
