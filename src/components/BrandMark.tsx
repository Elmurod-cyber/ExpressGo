import { Image, Text } from "react-native";
import { useNight } from "../services/theme";

const logo = require("../../assets/brand/logo.jpg");

/** Kirishdagi ExpressGo yozuvi. Go to'q sariq. */
export function BrandWord({ size = 44 }: { size?: number }) {
  const night = useNight();
  return (
    <Text
      numberOfLines={1}
      style={{
        fontSize: size,
        lineHeight: Math.round(size * 1.1),
        fontStyle: "italic",
        fontWeight: "800",
        color: night ? "#F1F3F5" : "#25282D",
      }}
      adjustsFontSizeToFit
      minimumFontScale={0.72}
    >
      Express<Text style={{ color: "#FF6A00" }}>Go</Text>
      <Text style={{ fontStyle: "normal", fontWeight: "700", fontSize: Math.round(size * 0.55), color: night ? "#F1F3F5" : "#25282D" }}> Partner</Text>
    </Text>
  );
}

/** To'q sariq Express Go belgisi. */
export function BrandMark({ size = 52 }: { size?: number }) {
  return (
    <Image
      source={logo}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.22) }}
      resizeMode="cover"
      accessibilityLabel="ExpressGo Partner"
    />
  );
}

/** To'liq kvadrat logo. */
export function BrandLogo({ width }: { width: number }) {
  return (
    <Image
      source={logo}
      style={{ width, height: width, borderRadius: Math.round(width * 0.22) }}
      resizeMode="cover"
      accessibilityLabel="ExpressGo Partner"
    />
  );
}
