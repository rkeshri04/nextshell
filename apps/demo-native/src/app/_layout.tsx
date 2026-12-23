import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { useColorScheme } from "react-native";
import { ExperimentProvider, useShell } from "../experiment";
import { Hud } from "../hud";

function Screens() {
  const { mode } = useShell();
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: "Orders", headerShown: mode !== "A" }} />
      <Stack.Screen
        name="screen/[id]"
        options={({ route }) => ({ title: (route.params as { title?: string })?.title ?? "" })}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider value={useColorScheme() === "dark" ? DarkTheme : DefaultTheme}>
      <ExperimentProvider>
        <Screens />
        <Hud />
      </ExperimentProvider>
    </ThemeProvider>
  );
}
