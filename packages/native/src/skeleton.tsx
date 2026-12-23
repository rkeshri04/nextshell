import { useTheme } from "expo-router";
import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";

const PULSE_MS = 800;
const ROWS = ["a", "b", "c", "d", "e", "f"];

/** Stands in for a page that hasn't painted yet. */
export function Skeleton() {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const fadeTo = (toValue: number) =>
      Animated.timing(opacity, { toValue, duration: PULSE_MS, useNativeDriver: true });
    const pulse = Animated.loop(Animated.sequence([fadeTo(0.5), fadeTo(1)]));
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  const bone = [styles.bone, { backgroundColor: colors.text }];
  return (
    <Animated.View
      style={[styles.page, { opacity }]}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
    >
      <View style={[bone, styles.title]} />
      {ROWS.map((row) => (
        <View key={row} style={styles.row}>
          <View style={bone} />
          <View style={[bone, styles.shortLine]} />
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 28 },
  row: { gap: 10 },
  // The text's color, but faint, so it shows on any background.
  bone: { height: 16, borderRadius: 6, opacity: 0.12 },
  title: { width: "50%", height: 28 },
  shortLine: { width: "65%" },
});
