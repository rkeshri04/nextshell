import type { SiteColors } from "@nextshell/protocol";
import { DarkTheme, DefaultTheme, useTheme } from "expo-router";

/** What the site reported with `<NativeTheme>`. */
export type SiteTheme = { colors: SiteColors; isDark?: boolean };

/** The app's own theme, with the site's colors where it reported any. */
export function useShellTheme({ colors, isDark }: SiteTheme, defaultBackground: string) {
  const appTheme = useTheme();
  const dark = isDark ?? appTheme.dark;
  // The site can be dark while the phone is light, and then the app's other colors wouldn't fit.
  const base = dark === appTheme.dark ? appTheme : dark ? DarkTheme : DefaultTheme;
  const background = colors.background ?? defaultBackground;
  return {
    theme: {
      ...base,
      dark,
      colors: {
        ...base.colors,
        background,
        card: colors.bar ?? colors.background ?? base.colors.card,
        text: colors.text ?? base.colors.text,
        primary: colors.tint ?? base.colors.primary,
      },
    },
    /** For the space behind the tab bar and the status bar, which has no color of its own. */
    edgeColor: colors.bar ?? background,
  };
}
