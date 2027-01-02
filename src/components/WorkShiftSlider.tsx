import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder, Text, View, type LayoutChangeEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";

const HEIGHT = 52;
const KNOB = 44;
const PAD = 4;
const THRESHOLD = 0.78;
const GREEN = "#16A36A";
const RED = "#DC4545";
const ease = Easing.out(Easing.cubic);

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function WorkShiftSlider({
  online,
  disabled,
  startLabel,
  endLabel,
  accessibilityHint,
  onToggle,
}: {
  online: boolean;
  disabled?: boolean;
  startLabel: string;
  endLabel: string;
  accessibilityHint: string;
  onToggle: (on: boolean) => boolean | void | Promise<boolean | void>;
}) {
  const [trackW, setTrackW] = useState(0);
  const maxX = Math.max(0, trackW - PAD * 2 - KNOB);
  const x = useRef(new Animated.Value(0)).current;
  const redW = useRef(new Animated.Value(0)).current;
  const xNow = useRef(0);
  const startX = useRef(0);
  const dragging = useRef(false);
  const onlineRef = useRef(online);
  const maxRef = useRef(maxX);
  const trackRef = useRef(trackW);
  const disabledRef = useRef(disabled);
  const onToggleRef = useRef(onToggle);
  onlineRef.current = online;
  maxRef.current = maxX;
  trackRef.current = trackW;
  disabledRef.current = disabled;
  onToggleRef.current = onToggle;

  function apply(nextX: number, nextOnline = onlineRef.current) {
    const clamped = clamp(nextX, 0, maxRef.current);
    xNow.current = clamped;
    x.setValue(clamped);
    redW.setValue(nextOnline ? trackRef.current : 0);
  }

  function restX(nextOnline = onlineRef.current) {
    return nextOnline ? maxRef.current : 0;
  }

  function stopAnims() {
    x.stopAnimation((value) => {
      xNow.current = value;
      startX.current = value;
    });
    redW.stopAnimation();
  }

  function glide(toX: number, toRed: number, duration = 220) {
    xNow.current = toX;
    Animated.parallel([
      Animated.timing(x, { toValue: toX, duration, easing: ease, useNativeDriver: false }),
      Animated.timing(redW, { toValue: toRed, duration, easing: ease, useNativeDriver: false }),
    ]).start();
  }

  function snap(nextOnline = onlineRef.current) {
    const toX = restX(nextOnline);
    if (Math.abs(xNow.current - toX) < 0.5) {
      apply(toX, nextOnline);
      return;
    }
    glide(toX, nextOnline ? trackRef.current : 0);
  }

  async function finish(wantOnline: boolean) {
    const width = trackRef.current;
    const toX = wantOnline ? maxRef.current : 0;
    await new Promise<void>((resolve) => {
      xNow.current = toX;
      Animated.parallel([
        Animated.timing(x, { toValue: toX, duration: 220, easing: ease, useNativeDriver: false }),
        Animated.timing(redW, { toValue: wantOnline ? width : 0, duration: 220, easing: ease, useNativeDriver: false }),
      ]).start(() => resolve());
    });
    const ok = await onToggleRef.current(wantOnline);
    if (ok === false) snap(onlineRef.current);
  }

  useEffect(() => {
    if (dragging.current) return;
    apply(restX(online), online);
  }, [online, maxX, trackW]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) =>
          !disabledRef.current && maxRef.current > 0 && Math.abs(g.dx) > Math.abs(g.dy) && Math.abs(g.dx) > 4,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          stopAnims();
          dragging.current = true;
        },
        onPanResponderMove: (_, g) => {
          apply(startX.current + g.dx);
        },
        onPanResponderRelease: (_, g) => {
          dragging.current = false;
          const limit = maxRef.current;
          const progress = limit <= 0 ? 0 : onlineRef.current ? (limit - xNow.current) / limit : xNow.current / limit;
          if (!onlineRef.current && g.dx > 8 && progress >= THRESHOLD) {
            void finish(true);
            return;
          }
          if (onlineRef.current && g.dx < -8 && progress >= THRESHOLD) {
            void finish(false);
            return;
          }
          snap();
        },
        onPanResponderTerminate: () => {
          dragging.current = false;
          snap();
        },
      }),
    [x, redW],
  );

  const label = online ? endLabel : startLabel;

  return (
    <View
      onLayout={(event: LayoutChangeEvent) => setTrackW(event.nativeEvent.layout.width)}
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled), checked: online }}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={() => {
        if (!disabled) void onToggle(!online);
      }}
      className="overflow-hidden"
      style={{
        height: HEIGHT,
        width: "72%",
        maxWidth: 280,
        borderRadius: HEIGHT / 2,
        backgroundColor: GREEN,
        opacity: disabled ? 0.55 : 1,
      }}
      {...pan.panHandlers}
    >
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          right: 0,
          top: 0,
          bottom: 0,
          width: redW,
          backgroundColor: RED,
        }}
      />
      <View pointerEvents="none" className="absolute inset-0 items-center justify-center px-12">
        <Text className="text-sm font-extrabold uppercase text-white" numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: PAD,
          left: PAD,
          width: KNOB,
          height: KNOB,
          borderRadius: KNOB / 2,
          backgroundColor: "#FFFFFF",
          alignItems: "center",
          justifyContent: "center",
          transform: [{ translateX: x }],
        }}
      >
        <Ionicons name={online ? "chevron-back" : "chevron-forward"} size={18} color={online ? RED : GREEN} />
      </Animated.View>
    </View>
  );
}
