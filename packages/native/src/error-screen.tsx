import { useTheme } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

type Props = {
  onRetry(): void;
  /** For a page without a header, where nothing else shows a way back. */
  onBack?(): void;
};

/** Shown in place of a page that couldn't load. */
export function ErrorScreen({ onRetry, onBack }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.screen}>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        Can’t Open This Page
      </Text>
      <Text style={styles.message}>Check your internet connection and try again.</Text>
      <TextButton label="Retry" onPress={onRetry} />
      {onBack && <TextButton label="Go Back" onPress={onBack} />}
    </View>
  );
}

function TextButton({ label, onPress }: { label: string; onPress(): void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress}>
      {({ pressed }) => (
        <Text style={[styles.button, { color: colors.primary, opacity: pressed ? 0.4 : 1 }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 8 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  message: { fontSize: 17, lineHeight: 22, textAlign: "center", color: "#8e8e93" },
  button: { fontSize: 17, marginTop: 8 },
});
