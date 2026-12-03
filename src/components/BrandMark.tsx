import { Image, Text } from "react-native";
import { useFonts } from "expo-font";
import { Poppins_800ExtraBold_Italic } from "@expo-google-fonts/poppins/800ExtraBold_Italic";

const logo = require("../../assets/brand/logo.jpg");

/** Kirishdagi ExpressGo yozuvi. Go logodagi to'q sariq. */
export function BrandWord({ size = 44 }: { size?: number }) {
  const [ready] = useFonts({ Poppins_800ExtraBold_Italic });
  return (
    <Text
      numberOfLines={1}
      className="text-ink"
      style={{
        fontSize: size,
        lineHeight: Math.round(size * 1.1),
        fontFamily: ready ? "Poppins_800ExtraBold_Italic" : undefined,
        fontStyle: ready ? "normal" : "italic",
        fontWeight: ready ? "normal" : "800",
      }}
    >
      Express<Text style={{ color: "#FE6F04" }}>Go</Text>
    </Text>
  );
}

/** Express Go EG belgisi. */
export function BrandMark({ size = 52 }: { size?: number }) {
  return (
    <Image
      source={logo}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.22) }}
      resizeMode="cover"
      accessibilityLabel="Express Go"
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
      accessibilityLabel="Express Go"
    />
  );
}
