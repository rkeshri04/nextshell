import { useEffect, useState } from "react";
import { Platform, Pressable, Settings, StyleSheet, Text, View } from "react-native";
import { type Mode, modes, useAutoRun, useShell } from "./experiment";

/** Milestone 1 only: the mode switch and the last timing. */
export function Hud() {
  const { mode, setMode, last } = useShell();
  const autoRun = useAutoRun();
  const [running, setRunning] = useState(false);

  // `simctl launch <device> <app> -autorun ABC` starts a run without touching the screen.
  useEffect(() => {
    const order = Platform.OS === "ios" ? Settings.get("autorun") : undefined;
    if (typeof order === "string") autoRun(order);
  }, [autoRun]);

  async function start() {
    setRunning(true);
    await autoRun("ABC");
    setRunning(false);
  }

  return (
    <View style={styles.hud}>
      <View style={styles.row}>
        {modes
          .filter((m) => m !== "P")
          .map((m: Mode) => (
            <Pressable
              key={m}
              onPress={() => setMode(m)}
              style={[styles.button, m === mode && styles.on]}
            >
              <Text style={styles.text}>{m}</Text>
            </Pressable>
          ))}
        <Pressable onPress={start} disabled={running} style={styles.button}>
          <Text style={styles.text}>{running ? "…" : "Auto"}</Text>
        </Pressable>
      </View>
      {last && (
        <Text style={styles.text}>
          {last.mode}: skeleton {last.skeleton ?? "–"} · content {last.content} ms
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hud: {
    position: "absolute",
    bottom: 32,
    alignSelf: "center",
    padding: 8,
    gap: 6,
    borderRadius: 16,
    backgroundColor: "#000c",
    alignItems: "center",
  },
  row: { flexDirection: "row", gap: 6 },
  button: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, backgroundColor: "#444" },
  on: { backgroundColor: "#0a7aff" },
  text: { color: "#fff", fontWeight: "600", fontVariant: ["tabular-nums"] },
});
