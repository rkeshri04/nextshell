# Add nextshell to an existing Next.js app

You need a site on Next.js 15 or 16 that uses the App Router, and Node 22.18 or later. The site gets
one package. The app is a small Expo project of its own, in this guide a folder called `app` next to
your site's folder.

## 1. Build the packages

The packages aren't on npm yet, so build them once from this repository, next to your site's folder.
This needs [pnpm](https://pnpm.io/installation), whatever your own site uses.

```sh
git clone https://github.com/rkeshri04/nextshell.git
cd nextshell
pnpm install
pnpm packages
```

This creates `nextshell-web-0.4.0.tgz` and `nextshell-native-0.4.0.tgz` in `nextshell/dist`, and one each
for [speech](speech.md) and the [Dynamic Island](live-activity.md), which are optional. Your
project refers to these files, so keep them. To build the site or app on another machine, copy them
into your project first and install them from there.

## 2. Set up the site

In your site's folder:

```sh
npm install ../nextshell/dist/nextshell-web-0.4.0.tgz
```

Add the script and the provider to the root layout, and `suppressHydrationWarning` to `<html>`, because
the script adds an attribute to it before React starts:

```tsx
// app/layout.tsx
import { NativeProvider, NativeScript } from "@nextshell/web";
import type { Viewport } from "next";
import type { ReactNode } from "react";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark", // Leave this out if the site has no dark mode.
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <NativeScript />
      </head>
      <body>
        <NativeProvider>{children}</NativeProvider>
      </body>
    </html>
  );
}
```

If your site already sets `viewportFit`, see [which value to use](#viewportfit).

If the site has a Content Security Policy with nonces, pass the nonce on: `<NativeScript nonce={nonce} />`.
With the setup from [Next.js's guide](https://nextjs.org/docs/app/guides/content-security-policy) it comes
from `(await headers()).get("x-nonce") ?? undefined`.

Then change where links and the router come from:

```diff
-import Link from "next/link";
-import { useRouter } from "next/navigation";
+import { Link, useRouter } from "@nextshell/web";
```

Only links and `router.push()` from `@nextshell/web` open a new screen. The others still work, but change
the page inside the current screen. `replace` always does that.

Hide what the app already has, such as the site's navigation bar. With Tailwind that is
[`native:hidden`](../README.md#styling-pages-in-the-app). Without it:

```css
[data-native] nav {
  display: none;
}
```

The site should look and work the same as before in a browser.

## 3. Create the app

In the folder that contains your site:

```sh
npx create-expo-app@latest app --template blank-typescript@sdk-58
cd app
npx expo install expo-router expo-build-properties expo-constants expo-haptics expo-linking \
  expo-splash-screen react-native-safe-area-context react-native-screens react-native-webview \
  react-native-teleport@1.3.0
npm install ../nextshell/dist/nextshell-native-0.4.0.tgz
npm pkg set main=expo-router/entry
rm App.tsx index.ts app.json
mkdir -p src/app
```

Don't skip `expo-splash-screen`. Without it the app can't keep the splash screen up until the first page
is ready, so it starts with an empty screen.

Create these four files in `app`:

```ts
// shell.config.ts
import { defineShell } from "@nextshell/native/config";

export default defineShell({
  name: "Shop",
  url: process.env.EXPO_PUBLIC_WEB_URL ?? "https://shop.example",
  tabs: [
    { title: "Home", path: "/", icon: "house" },
    { title: "Settings", path: "/settings", icon: "gear" },
  ],
});
```

```ts
// app.config.ts
import { getBackground } from "@nextshell/native/config";
import type { ExpoConfig } from "expo/config";
import shell from "./shell.config.ts";

// Plain HTTP is only allowed when the app is built against a local http:// address.
const isLocalHttp = shell.url.startsWith("http://");
const background = getBackground(shell);
const id = "com.yourname.shop";

export default {
  name: shell.name,
  slug: "shop",
  scheme: "shop",
  version: "1.0.0",
  userInterfaceStyle: "automatic", // "light" if the site has no dark mode.
  ios: {
    bundleIdentifier: id,
    infoPlist: isLocalHttp
      ? {
          NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
          NSLocalNetworkUsageDescription: "Loads the site from your computer.",
        }
      : {},
  },
  android: { package: id },
  plugins: [
    "expo-router",
    [
      "expo-splash-screen",
      { backgroundColor: background.light, dark: { backgroundColor: background.dark } },
    ],
    ["expo-build-properties", { android: { usesCleartextTraffic: isLocalHttp } }],
  ],
} satisfies ExpoConfig;
```

```tsx
// src/app/_layout.tsx
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { useColorScheme } from "react-native";

export default function RootLayout() {
  return (
    <ThemeProvider value={useColorScheme() === "dark" ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerBackButtonDisplayMode: "minimal" }} />
    </ThemeProvider>
  );
}
```

```tsx
// src/app/index.tsx
import { Shell } from "@nextshell/native";
import config from "../../shell.config";

export default function App() {
  return <Shell config={config} />;
}
```

And replace `tsconfig.json` with this:

```json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": { "strict": true, "allowImportingTsExtensions": true }
}
```

`app.config.ts` needs the `.ts` in `./shell.config.ts`, because Node loads that file itself.

Set your own tabs in `shell.config.ts`. The [config reference](../README.md#config-reference) has all the
options.

## 4. Run it on your iPhone

[Get the iPhone ready](iphone.md#once-for-each-iphone) first. To use the site that runs on your Mac,
build and start it, because the development server is much slower:

```sh
npx next build && npx next start -H 0.0.0.0
```

Then, in `app`, with the phone on the same Wi-Fi:

```sh
EXPO_PUBLIC_WEB_URL=http://$(ipconfig getifaddr en0):3000 \
  npx expo run:ios --configuration Release --device
```

Leave out `EXPO_PUBLIC_WEB_URL` to use the public site. The address is built into the app, so run the
command again when it changes. If you switch between a local and a public address, add
`npx expo prebuild --clean --platform ios` before it, which updates the app's network permissions. It
also clears any changes you made in Xcode, including the team. An app with the
[Dynamic Island plugin](live-activity.md#sign-it) then has to be set up for signing again.

The microphone, speech recognition, `crypto.randomUUID()` and Web Locks don't work at an `http://` address.
If your site uses them, [test over HTTPS](iphone.md#test-over-https).

## 5. Check the layout

The app already keeps pages clear of the status bar, the header and the tab bar. Two things in a site's own
layout can get in the way.

### viewportFit

Leave `viewportFit: "cover"` out, unless your CSS uses `env(safe-area-inset-*)`.

- **Without it**, the browser keeps the page inside the safe area itself. This suits most sites, and worked
  better for a layout with a fixed height, such as `100dvh` with a bar at the bottom.
- **With it**, the page may use the whole screen, and your CSS has to keep clear of the camera and the home
  indicator. Without `cover`, those `env()` values are always 0. The demo uses it, for its rows to reach both
  edges with the phone on its side.

It also changes the site in Safari, so check both after changing it.

### Areas that scroll inside the page

Many web apps have a fixed height and scroll an area inside it. In the app that can feel stuck: a drag that
starts at the end of the area can move the page around it instead. You have two choices.

**Let the page itself scroll.** This feels most native, and we recommend it. Only then does the app also
[restore the scroll position](limits.md#pages) after it had to reload a page. You can do it in the app only:

```html
<!-- Before: <div class="flex h-dvh flex-col overflow-hidden"> -->
<div class="flex h-dvh flex-col overflow-hidden native:h-auto native:min-h-dvh native:overflow-visible">
  <!-- Before: <main class="flex-1 overflow-y-auto"> -->
  <main class="flex-1 overflow-y-auto native:overflow-visible">…</main>
  <!-- Stays in view while the page scrolls -->
  <footer class="native:sticky native:bottom-0">…</footer>
</div>
```

Undo the height and `overflow` on every element around the content, including `html` and `body`. One that is
left keeps the page from scrolling. Code that scrolls the area, such as a chat that jumps to the last
message, has to scroll `window` instead.

**Keep the area.** This suits a page with several that scroll separately, such as columns side by side. Stop
their drags from moving the page:

```css
.scroll-area {
  overflow-y: auto;
  overscroll-behavior: contain;
}
```

An area too short to scroll may still pass its drags on.

## 6. Make it feel native

Each of these is optional.

**Give each page a header title.** A new screen first shows the link's text, or `nativeTitle`:

```tsx
<Link href="/orders/1" nativeTitle="Order 1">
  Order 1
</Link>;
```

**Add header buttons**, in a client component on the page:

```tsx
<NativeHeader
  title="Order 1"
  actions={[{ label: "Edit", icon: "pencil", onPress: () => router.push("/orders/1/edit") }]}
/>;
```

**Open forms as sheets** with a rule in `shell.config.ts`:

```ts
rules: [{ path: "/orders/:id/edit", open: "sheet" }],
```

After saving, close the sheet and refresh the pages behind it:

```tsx
// In the form
haptic("success");
broadcast("orders");
router.back();

// In a client component on the pages that show orders
useBroadcast("orders", () => router.refresh());
```

**Show a React Native screen** for a page by adding a rule with `open: "native"` and an Expo Router file
at the same path, such as `src/app/about.tsx`.

**Highlight pressed rows** with `data-pressed`. In the app, `:active` flashes while scrolling:

```css
html:not([data-native]) .row:active,
.row[data-pressed] {
  background: #f0f0f3;
}
```

**Give the bars your site's colors**, once in the root layout, inside `<NativeProvider>`. Any CSS color
works, and the app follows when the site switches between light and dark:

```tsx
<NativeTheme
  background="var(--background)"
  bar="var(--card)"
  text="var(--foreground)"
  tint="var(--primary)"
/>;
```

If your variables only hold numbers, as in older shadcn/ui themes, write `hsl(var(--background))`.

**Keep your own header** with `header: false` in `shell.config.ts`, for all pages, one tab or one rule. Put
`<NativeBackButton />` in it. The button takes a `className`, and only shows when there is a way back.

**Go full screen** with a rule, such as `{ path: "/chat/:id", fullScreen: true }`. For part of the time, such
as while a video plays, render `<NativeFullScreen />` instead. Such a page needs a `<NativeBackButton />` too.

**Dialogs and sheets** need a few things, best done once in your dialog component:

- Render `<NativeBackdrop opacity={0.8} />` while one is open, with the opacity of your own black backdrop.
  Otherwise the status bar and a custom tab bar stay bright. The native tab bar can't be darkened.
- iOS lays the keyboard over the page. While it is open, `<html>` has `--nextshell-keyboard`, how much of the
  bottom is covered, and `--nextshell-height`, the height that is left. A sheet stays above it with:

```css
.sheet {
  position: fixed;
  bottom: var(--nextshell-keyboard, 0px);
  max-height: calc(var(--nextshell-height, 100dvh) * 0.9);
  overflow: hidden auto;
}
```

- Put `<NativeSheetHandle onClose={close} />` directly inside the sheet. It then follows the finger, and
  closes after a flick or a long drag down. The sheet's own closing animation takes over from where the finger
  let go, so give it an end but no start: `@keyframes close { to { transform: translateY(100%); } }`.
- Don't focus a field while the sheet opens. The keyboard would come up during the animation, and iOS would
  scroll the page to reach the field. Focus the sheet itself, with `focus({ preventScroll: true })`.

**Stay in the same screen** for steps or filters that have their own address:

```tsx
router.push("/checkout/payment", { samePage: true });
```

**Set `background`** in `shell.config.ts` if your pages aren't plain white or black. Otherwise they
flash as they open. The app uses it until the first page has reported its colors.

**Use the Dynamic Island and the Lock Screen** with [`@nextshell/live-activity`](live-activity.md). It adds a
second program to the app, so [signing takes a few more steps](live-activity.md#sign-it).

## 7. If people sign in

Tell the app whether someone is signed in, with `<NativeSession>`. The simplest way is to put it on the
pages themselves:

```tsx
// On the sign-in page
<NativeSession signedIn={false} />

// On the first page after signing in, and any other page that needs an account
<NativeSession signedIn />
```

If your auth library has a hook, one component in the root layout, inside `<NativeProvider>`, works too.
Pass `undefined` while the hook is still loading.

- **Signed out**, the tabs are hidden.
- **On signing out**, every open page closes, and the first tab loads its page again. Redirect that page to
  your sign-in page when there is no session.
- **On signing in**, the tabs appear, and every page except the current one loads again.

Only report a change once it is complete, so after the session cookie has been set or cleared. The app
loads pages right away, and they would still see the old session.

After signing in, replace the sign-in page instead of adding to its history, with `router.replace()` or
`redirect("/", RedirectType.replace)`. Otherwise going back leads to it.

Before you ship, read the [known limits](limits.md).
