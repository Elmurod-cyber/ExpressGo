import type { ComponentProps, ReactNode } from "react";
import { useState } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import { useNight } from "../services/theme";
import { Screen } from "./Screen";

export const DAY_SKY = "#6BB3DC";
export const NIGHT_SKY = "#0B1220";

export const PLACE_BG = {
  care: {
    day: require("../../assets/images/themes/tashkent_clinic_care_day.jpg"),
    night: require("../../assets/images/themes/tashkent_clinic_care_night.jpg"),
  },
  build: {
    day: require("../../assets/images/themes/khiva_itchan_day.webp"),
    night: require("../../assets/images/themes/khiva_itchan_night.webp"),
  },
  trip: {
    day: require("../../assets/images/themes/chimgan_road_day.webp"),
    night: require("../../assets/images/themes/chimgan_road_night.webp"),
  },
  delivery: {
    day: require("../../assets/images/themes/tashkent_courier_delivery_day.jpg"),
    night: require("../../assets/images/themes/tashkent_courier_delivery_night.jpg"),
  },
  market: {
    day: require("../../assets/images/themes/chorsu_bazaar_day.webp"),
    night: require("../../assets/images/themes/chorsu_bazaar_night.webp"),
  },
  food: {
    day: require("../../assets/images/themes/tashkent_food_table_day.jpg"),
    night: require("../../assets/images/themes/tashkent_food_table_night.jpg"),
  },
} as const;

export type PlaceId = keyof typeof PLACE_BG;

export function DayPlaceWash({
  source,
  place,
  cover = true,
  stretch = false,
  shiftY = 0,
  shiftX = 0,
}: {
  source?: ImageSourcePropType;
  place?: PlaceId;
  cover?: boolean;
  stretch?: boolean;
  shiftY?: number;
  shiftX?: number;
}) {
  const night = useNight();
  const img = place ? (night ? PLACE_BG[place].night : PLACE_BG[place].day) : source;
  const [{ width, height }, setBox] = useState({ width: 0, height: 0 });
  const liveShiftY = shiftY;
  const shifting = shiftX !== 0 || liveShiftY !== 0;
  const offsetY = Math.round((height * liveShiftY) / 100);
  const offsetX = Math.round((width * shiftX) / 100);
  const extraY = Math.abs(offsetY);
  const wash = night
    ? NIGHT_SKY
    : place === "care"
      ? "#D7E4EC"
      : place === "food"
        ? "#3D2918"
        : place === "delivery"
          ? "#8FA3B5"
          : DAY_SKY;
  if (!img) return null;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => {
        const next = event.nativeEvent.layout;
        setBox((prev) => (prev.width === next.width && prev.height === next.height ? prev : { width: next.width, height: next.height }));
      }}
      style={[StyleSheet.absoluteFill, { backgroundColor: wash, overflow: "hidden", pointerEvents: "none" }]}
    >
      <Image
        source={img}
        style={
          shifting && width > 0
            ? {
                position: "absolute",
                left: -offsetX,
                width: width + offsetX,
                top: offsetY > 0 ? 0 : offsetY,
                height: height + extraY,
              }
            : StyleSheet.absoluteFillObject
        }
        resizeMode={stretch ? "stretch" : cover ? "cover" : "contain"}
        resizeMethod="scale"
        fadeDuration={0}
      />
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
        <View style={{ height: 88, backgroundColor: night ? "rgba(11, 18, 32, 0.5)" : "rgba(232, 244, 252, 0.55)" }} />
        <View style={{ height: 36, backgroundColor: night ? "rgba(11, 18, 32, 0.22)" : "rgba(232, 244, 252, 0.22)" }} />
      </View>
    </View>
  );
}

export function DayHeadBar({ children, className }: { children: ReactNode; className?: string }) {
  const night = useNight();
  return (
    <View
      className={className}
      style={{
        backgroundColor: night ? "rgba(18, 26, 40, 0.78)" : "rgba(236, 247, 252, 0.88)",
        borderColor: night ? "rgba(90, 120, 160, 0.35)" : "rgba(107, 179, 220, 0.28)",
        borderWidth: 1,
        borderRadius: 18,
        paddingHorizontal: 8,
        paddingVertical: 4,
      }}
    >
      {children}
    </View>
  );
}

type DayScreenProps = ComponentProps<typeof Screen> & {
  place: PlaceId;
  cover?: boolean;
  stretch?: boolean;
  shiftY?: number;
  children: ReactNode;
};

export function DayScreen({ place, cover = true, stretch = false, shiftY = 0, ...screenProps }: DayScreenProps) {
  return (
    <View className="flex-1">
      <DayPlaceWash place={place} cover={cover} stretch={stretch} shiftY={shiftY} />
      <Screen {...screenProps} surface="bg-transparent" />
    </View>
  );
}
