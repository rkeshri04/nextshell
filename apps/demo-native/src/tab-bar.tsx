import type { TabBarProps } from "@nextshell/native";
import { useTheme } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** A plain example of a custom tab bar, in the site's colors. */
export function DemoTabBar({ tabs, selectedIndex, onSelect }: TabBarProps) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      edges={["bottom"]}
      style={[styles.bar, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      {tabs.map(({ title, path }, index) => {
        const selected = index === selectedIndex;
        return (
          <Pressable
            key={path}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={styles.tab}
            onPress={() => onSelect(index)}
          >
            <Text style={[styles.title, { color: selected ? colors.primary : colors.text }]}>
              {title}
            </Text>
          </Pressable>
        );
      })}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: "center", padding: 14 },
  title: { fontSize: 15, fontWeight: "600" },
});
