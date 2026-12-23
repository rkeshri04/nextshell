import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { useColorScheme } from "react-native";

export default function RootLayout() {
  return (
    <ThemeProvider value={useColorScheme() === "dark" ? DarkTheme : DefaultTheme}>
      {/* Without the page's name, which iOS squeezes to "Se…ings" while the screen slides in. */}
      <Stack screenOptions={{ headerBackButtonDisplayMode: "minimal" }} />
    </ThemeProvider>
  );
}
