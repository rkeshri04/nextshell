import { definePlugin } from "@nextshell/native";
import {
  addBatteryLevelListener,
  addBatteryStateListener,
  BatteryState,
  getPowerStateAsync,
} from "expo-battery";
import type { BatteryPlugin } from "../../demo-web/lib/battery";

async function read() {
  const { batteryLevel, batteryState } = await getPowerStateAsync();
  return {
    level: batteryLevel,
    isCharging: batteryState === BatteryState.CHARGING || batteryState === BatteryState.FULL,
  };
}

/** A small plugin to show how one is made: one method and one event. */
export const battery = definePlugin<BatteryPlugin>({ name: "battery", methods: { get: read } });

/** Kept, so a change also reaches a page that wasn't open when it happened. */
async function report() {
  battery.emit("change", { ...(await read()), at: Date.now() }, { keep: true });
}

addBatteryStateListener(report);
addBatteryLevelListener(report);
