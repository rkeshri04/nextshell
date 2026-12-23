import { Stack, useTheme } from "expo-router";
import { ScrollView, StyleSheet, Text } from "react-native";

export default function About() {
  const { colors } = useTheme();
  return (
    <>
      <Stack.Screen options={{ title: "About" }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <Text style={[styles.text, { color: colors.text }]}>
          This screen is built with React Native. The other pages come from the website.
        </Text>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16 },
  text: { fontSize: 17, lineHeight: 24 },
});
