<div align="center">

<img src="docs/images/icon.svg" width="72" alt="">

# nextshell

**Your Next.js site, in an app that feels native.**

[**Quick start**](#quick-start) · [**Add it to your site**](docs/existing-app.md) · [**Known limits**](docs/limits.md)

Your pages stay web pages. The app adds real screens that slide in and swipe back, native tabs and headers, sheets and haptics.

![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Next.js](https://img.shields.io/badge/Next.js-%E2%89%A5_15-black)
![Expo](https://img.shields.io/badge/Expo_SDK-58-4630eb)
![Node](https://img.shields.io/badge/node-%E2%89%A5_22.18-339933)

<br>

<img src="docs/images/phones.png" width="900" alt="The demo app on an iPhone: a list of orders with native tabs in light mode, one order opened as its own screen in dark mode, and a form in a sheet">

</div>

## Features

- **Real screens.** Every page opens as a native screen with its own webview, loaded in advance so it opens quickly.
- **Instant back.** The previous page stays alive underneath and keeps its scroll position.
- **Still a website.** In a browser, the web package steps aside and the site works as it always did.
- **One config file** sets up the app. No Swift or Kotlin needed.
- **Plugins** add native features that your site can use.

> [!IMPORTANT]
> This is version 0.5, for App Router sites. It's tested on an iPhone 14 Pro. The Android code has never been
> built or run. The packages aren't on npm yet, so you install them from this repository.

<!-- Video: the same site in Safari and in the app, side by side. -->

## Quick start

This ends with the demo on your iPhone. You need:

- A Mac with Xcode, opened once so it can finish installing, and [CocoaPods](https://cocoapods.org)
- Node 22.18 or later, and [pnpm](https://pnpm.io/installation)
- An iPhone that is [ready for testing](docs/iphone.md#once-for-each-iphone). A free Apple ID is enough

Connect the iPhone with a cable, and put it on the same Wi-Fi as the Mac.

### 1. Get the code and start the demo site

It runs on port 3000. Keep it running.

```sh
git clone https://github.com/rkeshri04/nextshell.git
cd nextshell
pnpm install
pnpm web
```

### 2. Install the app

In a second terminal, in the same folder, with an ID of your own instead of
`com.yourname`:

```sh
APP_BUNDLE_ID=com.yourname.nextshell pnpm ios --device
```

Choose your iPhone when asked. The first build takes several minutes. The app opens by itself if the
phone is unlocked. The command then keeps printing the phone's log, so stop it with <kbd>Ctrl</kbd> <kbd>C</kbd>.

### 3. Allow local network access

The app asks for this when it opens. Tap **Retry** if the first page failed to load
before you answered.

> [!TIP]
> Something went wrong? See [problems and fixes](docs/iphone.md#problems-and-fixes).

## Use it with your own site

Follow [Add nextshell to an existing Next.js app](docs/existing-app.md). It takes one package and a few
lines in the site, and a small Expo app next to it.

## Config reference

`shell.config.ts` sets up the app:

```ts
import { defineShell } from "@nextshell/native/config";

export default defineShell({
  name: "Shop",
  url: "https://shop.example",
  tabs: [
    { title: "Orders", path: "/", icon: "list.bullet" },
    { title: "Settings", path: "/settings", icon: "gear" },
  ],
  rules: [
    { path: "/orders/new", open: "sheet" },
    { path: "/orders/:id/edit", open: "sheet" },
    { path: "/about", open: "native" },
  ],
  background: { light: "#ffffff", dark: "#000000" },
});
```

| Option       | Required | What it does                                                                            |
| ------------ | -------- | --------------------------------------------------------------------------------------- |
| `name`       | Yes      | The app's name, for `app.config.ts` to use                                              |
| `url`        | Yes      | Where the site runs. Links to any other origin open in the system browser               |
| `tabs`       | Yes      | One or more tabs. Each has a `title`, the `path` it starts on, and an `icon`            |
| `rules`      | No       | How pages open. The first matching rule wins, and pages without a rule open with `push` |
| `header`     | No       | Whether web pages have the native header. Defaults to `true`                            |
| `background` | No       | The color shown until a page has drawn itself. Defaults to white, and black in the dark |

> [!NOTE]
> An `icon` is the name of an [SF Symbol](https://developer.apple.com/sf-symbols/).

A rule's `path` can contain `:name` for one segment, and end in `*` for everything below it. `open` is
one of:

| Value    | What happens                                                                           |
| -------- | -------------------------------------------------------------------------------------- |
| `push`   | The page slides in as a new screen in the current tab                                  |
| `sheet`  | The page opens over everything, such as for a form                                     |
| `native` | The app shows its own Expo Router screen at that path instead, built with React Native |

A rule can also change the bars around a web page:

| Option             | What happens                                                             |
| ------------------ | ------------------------------------------------------------------------ |
| `header: false`    | The page has no native header, so it needs its own, or a back button     |
| `fullScreen: true` | The page has neither the header nor the tab bar. Only for `open: "push"` |

`header` also works on a tab, for its first page. A link to a tab's path always switches to that tab.

### Plugins

A [plugin](docs/plugins.md) adds a native feature that the site can use. Make one with `definePlugin()`
from `@nextshell/native`, and pass it to the shell:

```tsx
<Shell config={config} plugins={[battery]} />;
```

[`@nextshell/speech`](docs/speech.md) is a plugin that writes down speech, also while the phone is locked.
[`@nextshell/live-activity`](docs/live-activity.md) shows what your site designs in the Dynamic Island and on the
Lock Screen.

### A custom tab bar

The native tab bar takes its colors from `<NativeTheme>`. To replace it, pass a component to the shell:

```tsx
<Shell config={config} renderTabBar={(props) => <MyTabBar {...props} />} />;
```

It gets `tabs`, `selectedIndex` and `onSelect(index)`, all typed as `TabBarProps`, and is left out whenever
the tab bar should be hidden. It has to keep clear of the home indicator itself. The demo has
[an example](apps/demo-native/src/tab-bar.tsx). Build the app with `EXPO_PUBLIC_CUSTOM_TABS=1` to try it.

## Web package reference

Everything here comes from `@nextshell/web`, and is safe to use in a normal browser.

| Export                             | In the app                                                                                | In a browser           |
| ---------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------- |
| `<NativeProvider>`                 | Connects the page to the app. Goes around everything in the root layout                   | Does nothing           |
| `<NativeScript>`                   | Sets `data-native` on `<html>` before the page shows. Goes in `<head>`. Takes a `nonce`   | Does nothing           |
| `<NativeSession signedIn>`         | Hides the tabs when signed out, and drops old pages when that changes                     | Does nothing           |
| `<Link>`                           | Opens a page as a screen. Takes `nativeTitle`, shown while the page loads                 | `next/link`            |
| `useRouter()`                      | `push()` opens a screen and `back()` closes it. `push()` takes `nativeTitle` as an option | Next.js's `useRouter`  |
| `<NativeHeader title actions>`     | Sets the header's title and buttons                                                       | Shows nothing          |
| `<NativeBackButton>`               | A back button for pages without the header, when there is something to go back to         | Shows nothing          |
| `<NativeFullScreen>`               | Hides the header and the tab bar while mounted                                            | Does nothing           |
| `<NativeBackdrop opacity>`         | Darkens the status bar and a custom tab bar while the site shows a dialog                 | Does nothing           |
| `<NativeSheetHandle onClose>`      | Lets a finger drag the site's own bottom sheet, and close it by dragging down             | Shows nothing          |
| `<NativeTheme>`                    | Gives the bars the site's colors: `background`, `bar`, `text` and `tint`                  | Does nothing           |
| `broadcast(name, data?, options?)` | Tells every open page that something changed                                              | Only reaches this page |
| `useBroadcast(name, onReceive)`    | Runs a function for each broadcast with that name                                         | Same, for this page    |
| `haptic(style?)`                   | Plays `selection`, `light`, `medium`, `heavy`, `success`, `warning` or `error`            | Does nothing           |
| `useNative()`                      | `true`, after the page has hydrated                                                       | `false`                |
| `usePlugin(name)`                  | An app [plugin](docs/plugins.md), to `call()` and to listen to with `on()`                | `null`                 |

Each header action has a `label`, an `onPress` function and an optional `icon`, which is an SF Symbol.
Labels must differ from each other.

`push()` also takes `samePage: true`, which changes the page inside the current screen instead of opening
a new one. `broadcast()` takes `{ skipSelf: true }` to leave out the page that sends it.

`<NativeSession>` is for sites with accounts. See
[how to use it](docs/existing-app.md#7-if-people-sign-in).

### Styling pages in the app

With Tailwind 3 or 4, the `native:` variant only applies in the app. It wins from the same element's
plain and responsive classes:

```html
<nav class="flex native:hidden">
```

```css
/* Tailwind 4, in your CSS file */
@import "tailwindcss";
@plugin "@nextshell/web/tailwind";
```

```ts
// Tailwind 3, in tailwind.config.ts
import nextshell from "@nextshell/web/tailwind";

export default { content: ["./app/**/*.tsx"], plugins: [nextshell] };
```

Without Tailwind, use the attribute: `[data-native] nav { display: none; }`.

## Guides

| Guide                                   | What's in it                                                             |
| --------------------------------------- | ------------------------------------------------------------------------ |
| [Existing apps](docs/existing-app.md)   | Adding nextshell to a Next.js app you already have                       |
| [Plugins](docs/plugins.md)              | Writing and using native features of your own                            |
| [Speech](docs/speech.md)                | Writing down speech, also while the phone is locked                      |
| [Dynamic Island](docs/live-activity.md) | Showing something there and on the Lock Screen, with buttons and images  |
| [Testing on an iPhone](docs/iphone.md)  | Using a free Apple ID, also [over HTTPS](docs/iphone.md#test-over-https) |
| [Known limits](docs/limits.md)          | What doesn't work, and what hasn't been tested                           |
| [Decisions](docs/decisions.md)          | Why it's built this way, with test results                               |

## Working on nextshell

| Command                           | What it does                                                    |
| --------------------------------- | --------------------------------------------------------------- |
| `pnpm lint`                       | Checks style and formatting. `pnpm format` fixes them           |
| `pnpm typecheck`, `pnpm test`     | Checks types, and runs the unit tests                           |
| `pnpm --filter demo-web test:e2e` | Runs the browser tests on the site on port 3000. Build it first |
| `pnpm packages`                   | Builds the packages into `dist/`, ready to install elsewhere    |

The browser tests need WebKit once: `pnpm --filter demo-web exec playwright install webkit`.

## License

[MIT](LICENSE)
