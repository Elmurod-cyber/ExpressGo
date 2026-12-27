import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Animated, Platform, Pressable, View } from "react-native";
import MapView, { AnimatedRegion, Marker, PROVIDER_GOOGLE, type Details, type LatLng, type Region } from "react-native-maps";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { t } from "../i18n";
import { SHAHRIXON } from "../services/geo";
import type { MapPin } from "../types";
import { samePins } from "./mapPins";

type MapBoardProps = {
  pins: MapPin[];
  height?: number;
  fill?: boolean;
  followUser?: boolean;
  navigate?: boolean;
};

const start = {
  latitude: SHAHRIXON.lat,
  longitude: SHAHRIXON.lng,
  latitudeDelta: 0.05,
  longitudeDelta: 0.05,
};

const riderStart = {
  latitude: SHAHRIXON.lat,
  longitude: SHAHRIXON.lng,
  latitudeDelta: 0,
  longitudeDelta: 0,
};

function pinColor(pin: MapPin): string {
  if (pin.tone === "busy") return "#FF6A00";
  if (pin.tone === "free") return "#16A36A";
  return "#F5A524";
}

function headingGap(left: number, right: number): number {
  const gap = Math.abs(left - right) % 360;
  return gap > 180 ? 360 - gap : gap;
}

const JobMarkers = memo(
  function JobMarkers({ pins }: { pins: MapPin[] }) {
    return (
      <>
        {pins.map((pin) => (
          <Marker
            key={pin.id}
            coordinate={{ latitude: pin.lat, longitude: pin.lng }}
            title={pin.label}
            pinColor={pinColor(pin)}
            tracksViewChanges={false}
          />
        ))}
      </>
    );
  },
  (prev, next) => samePins(prev.pins, next.pins),
);

const CourierMarker = memo(
  function CourierMarker({ pin }: { pin: MapPin }) {
    return (
      <Marker
        coordinate={{ latitude: pin.lat, longitude: pin.lng }}
        title={pin.label}
        pinColor={pinColor(pin)}
        tracksViewChanges={false}
        zIndex={2}
      />
    );
  },
  (prev, next) =>
    prev.pin.id === next.pin.id &&
    prev.pin.lat === next.pin.lat &&
    prev.pin.lng === next.pin.lng &&
    prev.pin.tone === next.pin.tone &&
    prev.pin.label === next.pin.label,
);

const RiderCursor = memo(function RiderCursor({
  faceUp,
  onMove,
}: {
  faceUp: boolean;
  onMove: (latitude: number, longitude: number, heading: number, first: boolean) => void;
}) {
  const region = useRef(new AnimatedRegion(riderStart)).current;
  const move = useRef<Animated.CompositeAnimation | null>(null);
  const headingRef = useRef(0);
  const placed = useRef(false);
  const onMoveRef = useRef(onMove);
  const faceUpRef = useRef(faceUp);
  onMoveRef.current = onMove;
  faceUpRef.current = faceUp;

  useEffect(() => {
    setHeading(faceUp ? 0 : headingRef.current);
  }, [faceUp]);
  const [origin, setOrigin] = useState<LatLng | null>(null);
  const [heading, setHeading] = useState(0);
  const [track, setTrack] = useState(true);

  useEffect(() => {
    if (!origin) return;
    setTrack(true);
    const timer = setTimeout(() => setTrack(false), 500);
    return () => clearTimeout(timer);
  }, [origin]);

  useEffect(() => {
    let watch: Location.LocationSubscription | null = null;
    let cancelled = false;

    function place(fix: Location.LocationObject, instant: boolean) {
      if (cancelled) return;
      const latitude = fix.coords.latitude;
      const longitude = fix.coords.longitude;
      const speed = fix.coords.speed ?? 0;
      const course = fix.coords.heading ?? -1;
      if (speed > 0.8 && course >= 0 && headingGap(course, headingRef.current) > 8) {
        headingRef.current = course;
        if (!faceUpRef.current) setHeading(course);
      }
      if (!placed.current || instant) {
        placed.current = true;
        region.setValue({ latitude, longitude, latitudeDelta: 0, longitudeDelta: 0 });
        setOrigin({ latitude, longitude });
        onMoveRef.current(latitude, longitude, headingRef.current, true);
        return;
      }
      move.current?.stop();
      move.current = region.timing({
        latitude,
        longitude,
        latitudeDelta: 0,
        longitudeDelta: 0,
        toValue: 0,
        duration: 1000,
        useNativeDriver: false,
      });
      move.current.start();
      onMoveRef.current(latitude, longitude, headingRef.current, false);
    }

    async function listen() {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== "granted" || cancelled) return;
        const known = await Location.getLastKnownPositionAsync();
        if (known) place(known, true);
        watch = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 1000,
            distanceInterval: 3,
          },
          (fix) => place(fix, false),
        );
      } catch {
        // Keyingi ochilishda qayta so'raladi.
      }
    }

    void listen();
    return () => {
      cancelled = true;
      move.current?.stop();
      watch?.remove();
    };
  }, [region]);

  if (!origin) return null;

  return (
    <Marker.Animated
      coordinate={region as unknown as LatLng}
      anchor={{ x: 0.5, y: 0.5 }}
      flat
      rotation={faceUp ? 0 : heading}
      tracksViewChanges={track}
      zIndex={4}
    >
      <View style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
        <View
          style={{
            position: "absolute",
            top: 1,
            width: 0,
            height: 0,
            borderLeftWidth: 7,
            borderRightWidth: 7,
            borderBottomWidth: 12,
            borderLeftColor: "transparent",
            borderRightColor: "transparent",
            borderBottomColor: "#FF6A00",
          }}
        />
        <View
          style={{
            width: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: "#FF6A00",
            borderWidth: 3,
            borderColor: "#ffffff",
          }}
        />
      </View>
    </Marker.Animated>
  );
});

const NAV_ZOOM = 17.5;

function NativeMapBoard({ pins, height = 240, fill = false, followUser = false, navigate = false }: MapBoardProps) {
  const mapRef = useRef<MapView>(null);
  const jobsRef = useRef<MapPin[]>([]);
  const courierRef = useRef<MapPin | null>(null);
  const followRef = useRef(true);
  const drivingRef = useRef(false);
  const driveToken = useRef(0);
  const hereRef = useRef<LatLng | null>(null);
  const courseRef = useRef(0);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const [following, setFollowing] = useState(true);
  const courier = followUser ? null : (pins.find((pin) => pin.kind === "courier") ?? null);
  const jobs = pins.filter((pin) => pin.kind !== "courier");
  jobsRef.current = jobs;
  courierRef.current = courier;
  const jobSig = jobs.map((pin) => `${pin.id}:${pin.lat}:${pin.lng}`).join("|");
  const courierId = courier?.id ?? "";

  const drive = useCallback((ms: number) => {
    const token = driveToken.current + 1;
    driveToken.current = token;
    drivingRef.current = true;
    setTimeout(() => {
      if (driveToken.current === token) drivingRef.current = false;
    }, ms);
  }, []);

  const onMove = useCallback(
    (latitude: number, longitude: number, heading: number, first: boolean) => {
      hereRef.current = { latitude, longitude };
      courseRef.current = heading;
      const map = mapRef.current;
      if (!map || !followRef.current) return;
      const duration = first ? 600 : 1000;
      drive(duration + 120);
      if (navigateRef.current) {
        map.animateCamera({ center: { latitude, longitude }, heading, pitch: 0, zoom: NAV_ZOOM }, { duration });
        return;
      }
      if (first) {
        map.animateToRegion({ latitude, longitude, latitudeDelta: 0.012, longitudeDelta: 0.012 }, duration);
        return;
      }
      map.animateCamera({ center: { latitude, longitude } }, { duration });
    },
    [drive],
  );

  const releaseFollow = useCallback((_region: Region, details: Details) => {
    if (details.isGesture === false || drivingRef.current || !followRef.current) return;
    followRef.current = false;
    setFollowing(false);
  }, []);

  const recenter = useCallback(() => {
    followRef.current = true;
    setFollowing(true);
    const here = hereRef.current;
    const map = mapRef.current;
    if (!here || !map) return;
    drive(520);
    map.animateCamera(
      navigateRef.current
        ? { center: here, heading: courseRef.current, pitch: 0, zoom: NAV_ZOOM }
        : { center: here, heading: 0, pitch: 0 },
      { duration: 400 },
    );
  }, [drive]);

  useEffect(() => {
    if (followUser) return;
    const map = mapRef.current;
    const list = jobsRef.current;
    if (!map || list.length === 0) return;
    if (list.length === 1) {
      map.animateToRegion(
        {
          latitude: list[0].lat,
          longitude: list[0].lng,
          latitudeDelta: 0.03,
          longitudeDelta: 0.03,
        },
        200,
      );
      return;
    }
    map.fitToCoordinates(
      list.map((pin) => ({ latitude: pin.lat, longitude: pin.lng })),
      { edgePadding: { top: 56, right: 40, bottom: 56, left: 40 }, animated: false },
    );
  }, [followUser, jobSig]);

  useEffect(() => {
    if (followUser) return;
    const map = mapRef.current;
    const here = courierRef.current;
    if (!map || !here || jobsRef.current.length > 0) return;
    map.animateToRegion(
      {
        latitude: here.lat,
        longitude: here.lng,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      },
      200,
    );
  }, [followUser, courierId]);

  useEffect(() => {
    if (!followUser) return;
    const here = hereRef.current;
    const map = mapRef.current;
    if (!here || !map || !followRef.current) return;
    drive(720);
    map.animateCamera(
      navigate
        ? { center: here, heading: courseRef.current, pitch: 0, zoom: NAV_ZOOM }
        : { center: here, heading: 0, pitch: 0, zoom: 15 },
      { duration: 600 },
    );
  }, [followUser, navigate, drive]);

  return (
    <View style={fill ? { flex: 1, backgroundColor: "#E8EEF5" } : { height, borderRadius: 16, backgroundColor: "#E8EEF5" }}>
      <MapView
        ref={mapRef}
        provider={Platform.OS === "android" ? PROVIDER_GOOGLE : undefined}
        style={{ flex: 1, borderRadius: fill ? 0 : 16 }}
        initialRegion={start}
        rotateEnabled
        pitchEnabled={false}
        toolbarEnabled={false}
        moveOnMarkerPress={false}
        loadingEnabled
        onRegionChangeStart={followUser ? releaseFollow : undefined}
      >
        <JobMarkers pins={jobs} />
        {courier ? <CourierMarker pin={courier} /> : null}
        {followUser ? <RiderCursor faceUp={navigate} onMove={onMove} /> : null}
      </MapView>
      {followUser && !following ? (
        <Pressable
          onPress={recenter}
          accessibilityRole="button"
          accessibilityLabel={t("map.me")}
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: "#ffffff",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="locate" size={22} color="#FF6A00" />
        </Pressable>
      ) : null}
    </View>
  );
}

export const MapBoard = memo(
  NativeMapBoard,
  (prev, next) =>
    prev.fill === next.fill &&
    prev.height === next.height &&
    prev.followUser === next.followUser &&
    prev.navigate === next.navigate &&
    samePins(prev.pins, next.pins),
);
