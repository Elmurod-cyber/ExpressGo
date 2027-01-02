import { Fragment } from "react";
import { Text, View } from "react-native";
import { useT } from "../../context/Session";
import { useNight } from "../../services/theme";
import type { FoodTicket } from "../../types";
import { foodOrderSteps, foodStepIndex } from "./foodOrderView";

export function OrderStatusStepper({ ticket, history = false }: { ticket: FoodTicket; history?: boolean }) {
  const t = useT();
  const night = useNight();
  const steps = foodOrderSteps(ticket);
  const { index, failed } = foodStepIndex(ticket, history);
  if (failed) return null;
  const lineOn = night ? "#C2410C" : "#EA580C";
  const lineOff = night ? "#3A3A3A" : "#E4E7EC";
  const ink = night ? "#F4F6FB" : "#171717";
  const muted = night ? "#A3A3A3" : "#667085";

  return (
    <View className="mt-4">
      <View className="flex-row items-center px-1">
        {steps.map((step, i) => {
          const on = i <= index;
          return (
            <Fragment key={step.key}>
              {i > 0 ? <View className="h-[2px] flex-1" style={{ backgroundColor: i <= index ? lineOn : lineOff }} /> : null}
              <View
                className="h-3 w-3 rounded-full"
                style={{
                  backgroundColor: on ? lineOn : "transparent",
                  borderWidth: 2,
                  borderColor: on ? lineOn : lineOff,
                }}
              />
            </Fragment>
          );
        })}
      </View>
      <View className="mt-2 flex-row">
        {steps.map((step, i) => {
          const current = i === index;
          const done = i < index;
          return (
            <Text
              key={step.key}
              className="flex-1 text-center text-[10px] font-semibold"
              style={{ color: current || done ? ink : muted }}
              numberOfLines={2}
            >
              {t(step.labelKey)}
            </Text>
          );
        })}
      </View>
    </View>
  );
}
