import { useEffect, useRef } from "react";
import { Animated, StyleSheet } from "react-native";

const FADE_MS = 300;

/** Darkens what it covers, and takes its touches, while a page shows a dialog. */
export function Dim({ opacity }: { opacity: number }) {
  const value = useRef(new Animated.Value(opacity)).current;

  useEffect(() => {
    Animated.timing(value, { toValue: opacity, duration: FADE_MS, useNativeDriver: true }).start();
  }, [opacity, value]);

  return (
    <Animated.View
      pointerEvents={opacity > 0 ? "auto" : "none"}
      style={[StyleSheet.absoluteFill, styles.dim, { opacity: value }]}
    />
  );
}

const styles = StyleSheet.create({ dim: { backgroundColor: "#000000" } });
