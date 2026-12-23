# Decisions and test results

## Prior art (December 2026)

No existing project does all of this.

- **Hotwire Native** shares one webview per session, shows screenshots of covered pages, and needs
  Turbo. We borrow route rules and capability checks.
- **@capgo/capacitor-native-navigation** puts native bars over one webview and animates snapshots.
  It is the closest in look, but it is Capacitor only and the previous page isn't live.
- **webview-bridge** is a typed bridge without navigation.
- **rn-webview-boilerplate** is one webview plus a bridge.

## Versions

- Expo SDK 58 with React Native 0.88 and React 19.3.0. npm's latest React Native (0.89) belongs to
  the SDK 59 beta.
- react-native-webview 14.0.1, the version SDK 58 expects, not npm's latest (17).
- TypeScript 6.0, the version in the SDK 58 template.

## Preloading the webview

**1. Expo Router screen preloading: not expected to work on iOS. Not run yet.**
From source: react-native-webview creates its `WKWebView` in `didMoveToWindow`, and only when there
is a window. react-native-screens leaves preloaded screens (`activityState` 0) out of the
navigation controller, so they never get a window. Mode P in the experiment tests this.

**2. react-native-teleport: built as mode C. Works on an iPhone.**
The spare webview loads in a layer behind the app. When the pushed screen mounts a `PortalHost`
with the spare's ID, the library moves the live native view into it. This needs no Swift or Kotlin
of our own, so approaches 2 and 3 in the brief are on hold.

## Milestone 1 experiment

- Mode A prefetches on touch-down like mode C. Otherwise the comparison would credit prefetching to
  the preloaded webview.
- Prefetching waits 40 ms and is cancelled by movement, so scrolling doesn't prefetch every link.
- Times are in milliseconds from the tap, using epoch time, which webviews and native share on one
  device. `skeleton` and `content` are the frame after `loading.tsx` or the page mounts. In mode C
  that can precede the start of the push, so compare it with `pushStart`.
- Results go to `apps/demo-web/.data/marks.jsonl`.

### Results

iPhone 14 Pro over Wi-Fi, Release app, production site, 23 December 2026. Median milliseconds from
the tap, including the 400 ms demo delay. Small samples, mixing manual and automatic taps.

| Mode | Skeleton      | Content | Taps |
| ---- | ------------- | ------- | ---- |
| A    | 49            | 574     | 13   |
| B    | none recorded | 718     | 7    |
| C    | 78            | 562     | 6    |

- The push starts about 62 ms after the tap in mode C and ends at about 550 ms.
- The spare was ready on all 6 taps. While hidden it ran about 60 animation frames a second and
  reported itself as visible, so iOS did not throttle it.
- Mode P has not been run. How the modes feel is still to be judged by hand.

### Decision: mode C, a preloaded webview for each page

Decided on 23 December 2026, during milestone 2. By hand, all three modes first felt the same, and we
chose mode A because the brief said to simplify unless C was clearly better. Next to a real native
screen the difference showed: on an order, swiping back inside the webview bounced unless the finger
went far across the screen. About, a native screen, felt right.

From WebKit's source, the webview has its own swipe gesture. UIKit decides whether it finishes, and
neither WebKit nor `react-native-webview` has a setting for it. Only a native screen for each page
gives the same swipe as About.

- We gain the native slide and swipe, and a previous page that stays live underneath.
- We give up memory, a smaller codebase, and one more library, `react-native-teleport`.

## Milestone 2

The checks by hand below were done on an iPhone 14 Pro with a Release app on 23 December 2026, before
web pages became native screens. The finished milestone was then tested by hand on the same iPhone and
approved, including the header buttons, `router.back()` and a link to a tab that has an open page.

### Routes

- The first matching rule wins. A tab's path switches to that tab, even when a rule also matches.
  Other pages default to `push`.
- Query-only and hash-only changes never reach the app. Next.js handles them.
- There is no `replace` rule. Next.js's own `router.replace()` and `<Link replace>` are untouched and
  stay in the same screen.
- Only nextshell's `Link` and `useRouter` open a screen. A plain `next/link` or `<a>` changes the page
  inside the current one, and a tab's first page then has no back button.

### One config file

`shell.config.ts` is used by the app and by `app.config.ts`. It imports `defineShell` from
`@nextshell/native/config`, which doesn't load React Native. `app.config.ts` has to import it with the
`.ts` extension, and Node loads the file itself. Expo's docs suggest `tsx` for this, but it wasn't
needed on Node 24 or on Node 22.18, the oldest 22 that works.

### Tabs

- Built with `Tabs.Host` and `Tabs.Screen` from `react-native-screens`, inside one Expo Router screen.
  Expo's `NativeTabs` needs a route file for every tab.
- Screens opened with `open: "native"` cover the tabs.
- The native tab bar owns the selection. `rejectStaleNavStateUpdates` stops a late update from
  JavaScript from undoing a tab the user has just tapped.
- By hand, each tab kept its page and scroll position and showed the right title.

### A stack of screens in each tab

- Each tab holds a `ScreenStack` from `react-native-screens`, the native component Expo Router's own
  stack uses. The shell keeps the list of open pages, in `stacks.ts`.
- An Expo Router stack in each tab was ruled out because it needs route files, so it can't be built
  from the config. The newer stack in `react-native-screens/experimental` may change without notice.
- **A link to a tab** switches to it and closes the pages open there. The first page isn't reloaded or
  scrolled, unless the link has a different query or hash.
- Tapping the selected tab again also returns to its first page, or scrolls to the top. That is built
  into the native tabs.
- Only the top page of a tab can open another, so a second tap during a push is ignored.

### The preloaded webview

- **The spare waits on the first tab's page.** That page always exists, so site owners have nothing to
  add, and it already holds the site's shared code. A link to it switches tab, so it is never the page
  a screen needs. The cost is one extra load of that page at launch and after each opened page, which
  also counts in the site's analytics.
- When a page opens, the spare switches to it with `router.replace()`, so its history has nothing to go
  back to. A plain background covers it until the page reports `opened`. In a desktop browser that
  came with the loading skeleton, about 20 ms after the request, without waiting for the content.
- If the spare hasn't loaded yet, the page opens in a new webview at its own address.
- The next spare is created once the screen has finished sliding in.
- The spare loads below the status bar, as pages in a screen do, so the page shouldn't shift when it
  moves.
- **Prefetch:** 40 ms after a finger lands on a link, the page tells the app and the spare prefetches.
  Moving the finger cancels it.
- If iOS kills the spare or it can't load, it is dropped. The next page then opens in a new webview.

### Going back from code

`router.back()` first goes back within the page, such as after a query change. Otherwise it closes the
screen. On a tab's first page it does nothing. The header's back button and the swipe always close the
screen.

### Space for the tab bar

A `SafeAreaView` ends every page above the tab bar, so sites need no CSS for it. Until milestone 5 pages on
iOS went on behind the bar. [Why that changed](#pages-end-above-the-tab-bar).

### Native header

- Each screen has its own header, set through `react-native-screens`. It is opaque, because the
  see-through default on iOS 26 lets the page start underneath it.
- `<NativeHeader>` sends its title and buttons for the screen it is in. Until then, or once it
  unmounts, the header shows the link's title, or the tab's, and no buttons.
- The back button shows no page name. iOS squeezed it to "Se…ings" while About slid in.

### Zoom

Zoom is turned off through the viewport tag, set by the app, so the site can still be zoomed in a
browser. CSS `touch-action` alone let some pinches through.

### Selecting text

Text can't be selected in the app, except in text fields. The app adds the style itself, so sites need
no CSS and stay selectable in a browser. A site can allow it for an element with `user-select: text`.

### Highlighting a pressed row

With `:active`, rows lit up at the start of a scroll and again whenever the finger paused. Reported by
hand on the iPhone. In the app, `NativeProvider` sets `data-pressed` on the pressed link or button
instead: after 150 ms, or on release for a quick tap, and never again in a touch that has moved. Sites
style `[data-pressed]` and limit `:active` to browsers with `html:not([data-native])`.

## Milestone 3

### Losing and reloading a page's webview

Tried by hand on the iPhone and approved on 23 December 2026. The page logic also has unit tests, and
scroll restoring a Playwright test.

- **One mechanism for three cases:** a webview killed by iOS, a page above the cap, and Retry. The page
  gives up its webview and later gets a new one with the same address. What the user typed and the
  history within the page are lost.
- Pages report their position after each scroll. A reloaded page stays covered until it has scrolled
  back there, for at most 1.5 seconds. Only the page's own scrolling is restored, not boxes inside it.
- **When a page loads again:** when it is on top of the showing tab or just below. Never while the app
  is in the background, where iOS would soon kill it again.
- A pushed page that loads below another one waits behind the tabs, like the spare, because webviews
  don't load outside the window. Since milestone 5 this includes a tab's first page.
- **The cap is 6 live pages**, plus the spare. The oldest pages in the middle of a stack go first. Each
  tab's first and top page always stay, so many tabs can go above the cap. Six is a guess, because
  memory hasn't been measured.
- A page killed twice within 10 seconds shows the error screen, so a page that always crashes doesn't
  reload forever.
- A dropped spare is replaced after the next page has opened, or when the user returns to the app. Not
  right away, because memory is probably low.

### Pages that can't load

- The native error screen appears when there is no connection, after 30 seconds without a page, or for
  a server error (500 and up). The header and its back button stay.
- After a server error the site gets 1 second to show its own error page. Below 500, such as for a
  missing page, the site's page is always shown.
- A page that is still blank after 0.1 seconds shows a skeleton. It was a spinner until milestone 5.
- A connection that drops halfway through a page isn't detected, because `react-native-webview` doesn't
  report it.

### Startup and appearance

Tried by hand on the iPhone and approved on 23 December 2026, including the keyboard without its bar.

- **The splash screen** stays until the first page is ready or has failed, for at most 5 seconds. After
  that the page's skeleton shows. It is plain, without a logo, so the app seems to start with
  an empty page.
- `background` in the shell config sets the color shown before a page has drawn itself, for light and
  dark. It defaults to white and black. A site with other colors should set it, or pages flash as they
  open. Without a splash image, iOS ignores these colors on the splash screen itself.
- **The keyboard** is left to iOS. The webview scrolls a focused field into view.
- **The bar above the keyboard**, with arrows and a ✓, is hidden, because native apps don't have it.
  Asked for after trying the form on the iPhone. A number keyboard has no key to close it, so in the
  app `NativeProvider` closes the keyboard on a tap outside the field or a drag down. Dragging up keeps
  it open, to reach the next field.
- **Safe areas:** the app takes care of the top and bottom. With the phone on its side, a site has to
  use `env(safe-area-inset-left)` and `right` itself, as the demo does.
- `expo prebuild` clears the `ios` folder in SDK 58, including the signing team set in Xcode.

### Sheets

Tried by hand on the iPhone and approved on 23 December 2026. Unit tests cover the page logic, and Playwright the messages of a saved form.

- `open: "sheet"` in the shell config. A sheet is one more page in its tab's stack, shown by
  `react-native-screens` as an iOS page sheet, so `router.back()`, the error screen and recovery work
  the same. Sites need no new function to close one.
- It opens in the spare, like any page, and that webview is thrown away when the sheet closes.
- Sheets have an X on the left. Buttons from `<NativeHeader>` go on the right.
- A link from a sheet to an ordinary page closes the sheet first, because iOS can only push a page
  below it.
- Swiping a sheet down loses what was typed, without a warning.

### Broadcast and haptics

- `broadcast(name, data)` reaches every open page, including its own, and the spare. Pages without a
  webview load afresh later anyway. In a browser it only reaches the page itself.
- A page below other screens may be paused by iOS and only finish refreshing when it shows again.
- React Native screens can't send or receive broadcasts yet.
- `haptic()` plays iOS's selection, impact and notification haptics through `expo-haptics`. In a
  browser it does nothing.

## Milestone 4

### Packages

- Inside this repo everything uses the TypeScript source, so there is nothing to build while working.
  `publishConfig` in each package points to built JavaScript instead, because Node won't load TypeScript
  from `node_modules`. Only pnpm applies it, so pack and publish with pnpm, not npm.
- `tsdown` builds one file per module. In a single file, `"use client"` would cover `NativeScript` too.
- The protocol package is built into both others and is private, so there are two packages to install, and
  since the speech plugin an optional third.
- **Nothing is published.** The README's quick start clones the repo. The guide for existing apps builds
  the packages with `pnpm packages` and installs the files.
- `expo-splash-screen` and `expo` 58 or later are now peer dependencies of the native package.

### Tailwind

One plugin, `@nextshell/web/tailwind`, serves Tailwind 3 and 4. The variant deliberately has a higher
specificity than a plain class. Otherwise `md:flex` could beat `native:hidden` with the phone on its side.

### Tested

On 23 December 2026:

- The built web package, installed from its file in a copy of the demo site: all Playwright tests pass on
  Next.js 15.5.31 with TypeScript 5.9, and on 16.5.3 with TypeScript 6. With TypeScript 6, Next.js 15
  itself fails to build, on the import of a CSS file.
- A new site from `create-next-app`, set up by following the guide. It has Tailwind 4 and Cache
  Components on, and opening pages and header messages worked.
- `native:` compiled with the real Tailwind 3 and 4 command-line tools, and in unit tests.
- The README from a fresh clone, on a Mac that already had Xcode, CocoaPods and signing set up. `pnpm ios`
  chose the signing team itself. The app opened on the iPhone and connected to the site.
- CI's steps, run by hand on the Mac. Not the workflow itself, which needs a push.

- The app from the guide for existing apps, with the built native package: it type-checks, passes
  `expo-doctor`, and opened on the iPhone and connected to its site. For that test it was built with
  `xcodebuild` and signed with the demo's bundle ID. Its screens weren't tried by hand.
- Not tested: setting up a new Apple ID, certificate or iPhone, choosing the iPhone from the list, or a
  build signed with another bundle ID. The guide describes those steps from documentation and experience.

## Milestone 5

From putting an existing product in the app. Built on 23 December 2026. Signing in and out, loading and the
tab bar fix were tried by hand on the iPhone in the demo and approved. **The bars, colors, `samePage` and
`skipSelf` haven't been tried on the iPhone yet.** Unit tests cover the page logic and the messages, and
Playwright the site's side.

### Signing in and out

- The app can't see the site's session, so the site reports it with `<NativeSession signedIn>`. A site that
  never does keeps its tabs, as before.
- **Signing out** closes every page, sheet and React Native screen, throws away every webview, and loads the
  first tab again. Its site redirects to the sign-in page, so the app needs no setting for that address.
- **Signing in** keeps the page that reported it and reloads the others, which were loaded without an
  account.
- The first report after launch only shows or hides the tabs, because nothing on screen is out of date.
- It is sent before `ready`, when the splash screen goes away, so the tabs shouldn't flash at launch.

### Loading

- **Tabs load in advance**, one at a time, after the first page and the spare. They wait behind the tabs like
  the spare, and move to their screen on the first visit. Signed out, they aren't loaded.
- **The cover stays until the page has painted**, not until its document starts. The app listens for WebKit's
  `first-contentful-paint`. A page without text or images counts as painted 1 second after it has loaded.
- `opened` is sent 2 animation frames after the page has rendered, or after 200 ms if the webview pauses its
  frames.

### Pages end above the tab bar

Reported from the product: pushed screens were laid out 83 points too tall, the height of the tab bar.

- From UIKit's documentation and WebKit's source, `automatic` only promises space to pages that scroll. A
  page made to fill the screen exactly, such as with `100dvh`, doesn't scroll, so it got the full height. This
  explains the report, but it wasn't measured on the iPhone.
- `always` would fix those pages, but not elements with `position: fixed`. With `viewport-fit=cover`, a site
  that uses `env(safe-area-inset-bottom)` would also add the space twice.
- Ending the whole stack above the bar is right for all of these, and is what Android already did. We give up
  pages showing through the see-through tab bar of iOS 26.

### Advice for a site's own layout

Reported from the product and written down in the guides. No code changed for these.

- **`viewportFit: "cover"` is no longer in the guide's layout.** Leaving it out worked better for a layout with
  a fixed height, and the app already keeps pages clear of its bars.
- **Areas that scroll inside a page felt stuck.** The guide recommends letting the page scroll, and gives
  `overscroll-behavior: contain` for sites that keep them. There is no app setting, because only the site knows
  which of its areas scroll.
- **HTTPS for testing:** the recipe is put together from the documentation of Tailscale and Cloudflare, and
  hasn't been run from start to finish. That iOS refuses the microphone without a reason in `Info.plist` comes
  from WebKit's source.

### Pages without the app's bars

- **`header: false` and `fullScreen` are rules**, so a page opens the right way at once. A page that reported
  this itself would first slide in with the bars. `<NativeFullScreen>` exists for changes while it is open.
- These pages still end below the status bar and above the home indicator, so a site needs no CSS for them.
  The space above takes the `bar` color.
- `<NativeBackButton>` needs to know whether there is a way back, which only the app knows. The app tells the
  page when it is ready and whenever the answer changes.
- The error screen has its own back button on such a page. A page that crashes or loads a new document gets its
  bars back until it asks again.
- A sheet ignores `<NativeFullScreen>`, because `react-native-screens` rebuilds a sheet whose header changes.

### Colors

- `<NativeTheme>` turns any CSS color into `#rrggbb` by painting it on a canvas, because React Native can't
  read `var()` or `oklch()`. See-through colors are painted over `background`.
- It looks again when the system switches between light and dark, and when an attribute on `<html>` or
  `<body>` changes, which is how sites switch themselves.
- The app decides from `background` whether its own bars are dark. It doesn't set the native tab bar to dark or
  light. From source, on iOS 26 that is set on a view above the bar, which could reach the webviews and change
  the site's `prefers-color-scheme`.

### A custom tab bar

`renderTabBar` takes a React Native component. The native tabs stay underneath with their bar hidden, so
pages, stacks and swiping work the same.

### Dialogs and the keyboard

Reported from the product. Unit tests cover the messages; **none of this has been tried on the iPhone yet**.

- The site reports the backdrop of its dialog with `<NativeBackdrop>`, because the app can't see it. The app
  darkens the space around the page and a custom tab bar, and the bar takes no touches meanwhile.
- The keyboard's size comes from the page's `visualViewport`, as CSS variables, and the webview keeps its
  size. Resizing it would compete with WebKit, which adds its own space for the keyboard.
- **Dragging a sheet** is done in the page, because the sheet is the site's own element. It starts only when
  nothing under the finger can scroll that way. With the keyboard open, a drag down closes only the keyboard.
- The skeleton is the text color, but faint. Its fixed grays didn't show on an off-white background.

## Speech in the background

Phase 1 of [plugins and speech](plans/plugins-and-speech.md). The test app is `apps/speech-test`, built
and installed on the iPhone 14 Pro (iOS 26.6) on 23 December 2026.

### Decision: `SpeechAnalyzer`

Chosen on 23 December 2026 after a short run of each engine: its text was far better, and it kept going in the
background. So the speech plugin starts with `SpeechAnalyzer`, and phase 4 of the plan is part of phase 3.

### Results

One run of each engine, from the app's logs. The phone was charging throughout.

| Engine                    | Length | Locked for                | In the background         |
| ------------------------- | ------ | ------------------------- | ------------------------- |
| `expo-speech-recognition` | 101 s  | about 30 s at the longest | Kept recording, gave text |
| `SpeechAnalyzer`          | 115 s  | about 20 s at the longest | Kept recording, gave text |

- The analyzer's count of audio heard stayed level with the clock, and the first engine's recording is as long
  as its session, so neither lost a stretch.
- The two runs heard different things. To compare like with like, the first engine's 100 seconds of audio were
  also run through `SpeechAnalyzer` on the Mac. It kept phrases the first engine dropped or garbled.
- The first engine stopped with `interrupted` as soon as it first started, while the app wasn't yet active,
  and worked when started again.

**Not tested:** 30 or 60 minutes locked, running on battery, a phone call, AirPods, another app playing or
recording, airplane mode, battery use and heat. So the plan's bar of 30 minutes without stopping isn't met
yet, and the plugin has to be tried against these.

### Languages on the iPhone

Read by the app from the phone:

- **`expo-speech-recognition` on the device:** `en-US`, `en-ID`, `en-PH` and `en-SA`, of the 63 languages
  it lists. The others need the internet. This may depend on which dictation languages the phone has.
- **`SpeechAnalyzer`:** 30, including `de`, `es`, `fr`, `it`, `ja`, `ko`, `pt`, `yue` and `zh`. The English
  and Spanish ones were already downloaded.

### From reading `expo-speech-recognition` 58.2.0

- When the audio device changes while the app isn't in front, it stops with `interrupted`. In front, it
  starts its microphone again.
- A phone call stops it with `interrupted`. It never starts again by itself.

### How the test app works

- **The first engine is started again** whenever it ends without Stop: at once the first time, then after a
  growing pause. "No stretch over 5 seconds" can't be judged without this, and it shows whether a start
  works unseen. A switch turns it off.
- **`SpeechAnalyzer` keeps one session**, and only its microphone is started again after a call or a device
  change.
- Both set up the audio session the same way, so they hear alike.
- **The log is written natively**, so it keeps what happens while JavaScript is asleep. A heartbeat every
  10 seconds has the battery, heat and how much audio has arrived. Volume events are only counted.
- The saved audio is 16-bit at 48 kHz, about 350 MB an hour. Setting the rate keeps the file readable when
  the microphone changes.
- Only the first engine saves audio, which is what the second is compared on.

### Checked without the iPhone's microphone

The analyzer code that doesn't need a microphone was run on the Mac (macOS 26.7) on a generated clip: both
sentences came out right, with times, and converting the audio neither lost nor repeated any. The app
builds, opens on the iPhone and lists the languages.

## Plugin system

Phase 2 of [plugins and speech](plans/plugins-and-speech.md), built on 23 December 2026. How to use it is in
[plugins.md](plugins.md).

### Decisions

- **New messages, same protocol version.** `call`, `listen` and `confirm` from the page, and `result`, `error`
  and `event` from the app. Older apps and sites ignore them.
- **The page learns the plugins' names from the user agent**, such as `NextShellPlugins/battery`. It is there
  before any script runs. An app without plugins has the same user agent as before.
- **`definePlugin` returns an object with `emit()`.** The plugin can report something at any time, also
  before the app's shell shows.
- **Events are only kept if the plugin asks**, at most 1000 for each plugin, in memory. Storing them on the
  phone is the plugin's job, if it needs it.
- **Handling an event confirms it.** The page sends the confirmation once the handler has returned or
  resolved, so a site needs no call of its own, and one that saves to a server only confirms what was saved.
- **One confirmation drops the event for all pages.** The app can't know which pages ought to get it. Each
  number is confirmed on its own, so a handler that finishes early can't drop an older one.
- **The page asks again** for kept events when it is shown, and after it has moved out of the hidden spare.
  An event sent into a sleeping page may not arrive, and this covers it.
- **The spare gets no kept events.** It would confirm them without anyone seeing them. Tabs loaded in advance
  do get them, because they are real pages.
- **Kept events are dropped on sign-out**, so one account never gets another's. Anything not yet saved is lost
  with them. Confirmed for the speech plugin too: the site has to save before signing out.
- **A call fails after 60 seconds**, long enough for someone to answer a permission question.

### Embedded frames

From `react-native-webview` 14.0.1's source, not run: `window.ReactNativeWebView` is only added to the top
page, but a frame can use WebKit's message handler directly. The app gets the address of the frame that sent
a message, so frames of other origins were already refused. A `sandbox`ed frame loaded from the site's own
address would pass that check. So plugin messages also need a key, which is set as
`window.nextshellKey` in the top page only, and which such a frame can't read.

### Tested

On 23 December 2026:

- Unit tests of the messages, of the app's side (errors, kept events, the limit, several pages) and of the
  site's side (answers, no answer, confirmations).
- Playwright: a browser is offered no plugin, and the demo's page calls one and confirms an event, with the
  test playing the app.
- The demo app with its battery plugin builds in Release and installs on the iPhone 14 Pro.

By hand on the iPhone, the same day: the demo's battery plugin works. Charger changes show up after the app
was in the background, and those made while the Battery page was closed show up when it opens again. In
Safari, Settings has no Battery row.

**Not tested on the iPhone:** a page that iOS ended, two pages at once, sign-out dropping events, the frame
key, and an app without plugins. Android was not built.

## Speech plugin

Phase 3 of [plugins and speech](plans/plugins-and-speech.md), with phase 4 in it, built on 23 December 2026. How to
use it is in [speech.md](speech.md).

### A timer while locked, with the test app

Before building, on the iPhone 14 Pro (iOS 26.6), charging. A ringing timer stood in for a call.

| Time         | What happened                                                                     |
| ------------ | --------------------------------------------------------------------------------- |
| 0:03 to 1:58 | Locked. Listened without a pause                                                  |
| 1:58         | The timer rang and took the microphone. iOS suspended the app a few seconds later |
| 3:13         | The timer was stopped. iOS woke the app, still locked                             |
| 3:13         | One try to listen again failed, "Session activation failed", and iOS suspended it |
| 4:29         | The app was opened, and listened again at once                                    |

- So a restart while locked can at least be tried. The plugin keeps the app awake for it, for as long as iOS
  allows, and tries every 2 seconds instead of once.
- **The audio session now mixes with other apps.** Apple's error for a session that doesn't, started from the
  background, is one likely reason for the failure. The log doesn't have the error's code, so this is a guess.
- Final text came every 4.2 seconds on average. 1000 kept events would last about 70 minutes, so the speech
  plugin keeps 10,000.

### Decisions

- **`definePlugin` got `onSignOut`, `onConfirm` and `maxKept`.** The app also reports a sign-out when it opens
  signed out. Otherwise text stored by one account could reach the next.
- **Events that aren't kept don't go to pages while the app is in the background.** Hours of volume levels
  would reach a sleeping page all at once.
- **No second engine.** `isSupported` says no on older phones and for other languages, and the site uses the
  browser's own recognition. So phase 4's fallback and comparison were dropped.
- **`getSession` instead of `resume`.** Kept events already bring a page what it missed.
- **`download` is a method of its own**, because it can take longer than the 60 seconds a call may take.
- **Every interruption, device change and language change starts a new analyzer.** The engine reports times by the
  clock, and the session counts from its own start, so they stay right without adding up audio. There are
  reports of an analyzer failing on gaps in its audio.
- **The logic is TypeScript, and Swift only listens.** So restarts, gaps and sign-outs are tested with a fake
  engine.
- **One file for each piece of text**, written before it is sent and deleted once confirmed.
- **Muting isn't a gap**, and lets go of the microphone.
- **Signing out cancels.** Words still being worked out are dropped too.
- The plugin only asks for the microphone. We found nothing from Apple on whether `SpeechAnalyzer` also
  needs the one for speech recognition, so that has to show on the iPhone. The config plugin still wants a reason for it, because the browser's
  recognition needs one in the app.

### Tested

On 23 December 2026:

- Unit tests with a fake engine: restarts, gaps, calls, muting, languages, late confirmations, downloads,
  stored text, and signing out at different moments.
- Playwright: a browser isn't offered speech, and a page joins a running session and adds waiting text once and
  in order, with the test playing the app.
- The demo app builds in Release, and the packed package has the right files.

By hand on the iPhone, the same day: with the phone locked, a timer rang and was stopped from the lock screen.
The plugin listened again before the phone was unlocked, and the page showed the stretch it had missed. So what
was changed after the first timer test works.

**Not tested on the iPhone, or not reported:** 60 minutes locked, a real call, AirPods, a download, a language
change, sign-out, closing the app, battery and heat.

## Live Activities

Both phases of [the Dynamic Island and Lock Screen](plans/live-activity.md), built on 23 December 2026. Phase 2 is
under [Buttons and images](#buttons-and-images).

### Decisions

- **One layout for every design.** `expo-widgets` turns a layout function into text and runs it in the widget
  extension. Ours draws whatever description it gets, so a site can change its design without a new app.
- **The app gives each activity its ID, and the site remembers what it belongs to.** Nothing is stored in the app,
  and `getActive` still works after it was closed.
- **Strict about mistakes, but not about what is new.** A wrong value fails with its place, such as
  `content.lockScreen.row[1].size`, because it would otherwise only show as an empty island. Unknown extra
  settings are ignored, but an unknown kind of piece fails.
- **At most 3900 bytes**, counted as they are sent. `expo-widgets` puts the content's JSON in a string, so each
  quote takes two bytes and less fits than Apple's 4 KB suggests.
- **No `isSupported`.** `expo-widgets` can't tell whether the user has turned Live Activities off until one
  starts, so `start` fails instead.
- **A timer gets a fixed width** unless the site sets one, because iOS makes it as wide as it can.
- **A tap opens a page through a link** such as `shop:///?page=%2Forders`. From Expo Router's source, such a link
  returns to the shell's screen, and the shell then opens the page. Any app can open such a link, so only
  pages of the site are accepted. Signed out, it is ignored.
- **All activities end on sign-out**, because they may show something of that account.

### Signing with a free Apple ID

App groups work with a free Apple ID. But `xcodebuild` with the team only on the command line made profiles
with an empty list of groups, and failed twice with "doesn't match the entitlements file's value". It worked once
the team and the app group capability were written into the Xcode project of both targets.

### Tested

- Unit tests: every kind of piece and mistake, the size, activities from before the app was closed, sign-out, and
  links to other sites.
- The layout, compiled by Expo's Babel preset, in the script `expo-widgets` runs on the phone. Both the source and
  the packed package gave the expected pieces.
- Playwright: a browser is offered nothing, and the demo's page starts, changes and ends an activity, with the test
  playing the app.
- The demo app builds in Release with the widget extension, and is installed on the iPhone 14 Pro.

By hand on the iPhone, the same day, all of these passed: the demo's activity in the island, held open and on the
Lock Screen, its countdown while locked, the "Add one" button, a tap that opens the page, both ways to end it, and
sign-out.

**Not tested on the iPhone, or not reported:** closing the app while an activity shows, two activities at once,
light and dark colors, Live Activities turned off in Settings, and an iPhone without an island.

### Buttons and images

Phase 2, built on 23 December 2026. How to use it is in [live-activity.md](live-activity.md).

- **Actions are kept by the button's `id`, beside the pieces.** A button on the Lock Screen and in the island then
  only takes up bytes once.
- **An action travels inside the activity**, and the layout hands it back as the button's `target`. Keeping it in
  the app's memory would take no bytes, but iOS can end the app while an activity still shows.
- **`callPlugin` finds plugins without the shell**, by the name `definePlugin` was given. The app may be in the
  background without a screen.
- **What comes next only shows if the call worked**, so the Lock Screen never says that something stopped when it
  didn't. The `press` event has the error.
- **An action can end the activity.** Otherwise "Recording stopped" would stay until a page wakes up.
- **Speech's `stop` keeps the app awake** until the last words are in. The microphone is off by then, and iOS could
  suspend the app. In Swift this is one more call, to what already keeps it awake after an interruption.
- **An image is a full address, of any site**, because many sites keep theirs elsewhere. The plugin doesn't know
  the site's own address either.
- **Images are stored under short names, with their folder once** in the activity. The full path of a file takes
  more than 100 bytes, for each image.
- **At most 1200 by 480 pixels in all.** Apple says that an image larger than the activity may keep it from starting,
  without a number. This is 400 by 160 points with 3 pixels each, so a guess.
- **Image files are deleted at launch if no activity shows**, and on sign-out. An ended activity that is still on
  the Lock Screen then could lose its image.
- **An update that waits for an image is dropped once a newer one is there**, and anything still waiting is dropped on
  sign-out.
- From `expo-widgets` 58.0.35's source, not run: a tap is passed on inside the app at once. If iOS has to start the
  app for it, nothing listens yet and it is lost.

Tested on 23 December 2026:

- Unit tests: actions that work, fail, are tapped twice, or are overtaken by a sign-out. Images that are shared, fail,
  or arrive late. Every new kind of mistake in the content, and the demo's two designs.
- The layout, compiled by Expo's Babel preset, in the script `expo-widgets` runs on the phone. The source and the
  packed package gave the same images and button targets.
- Playwright, with the test playing the app: a recording starts an activity, its button's `press` updates the page, a
  tap for another page stays in the app, and stopping on the page ends the activity.
- The demo app builds in Release, with both parts signed for the app group, and is installed on the iPhone 14 Pro.

By hand on the iPhone, the same day, phase 2 was reported to work: stopping a recording from the Lock Screen, the page
and the last words afterwards, and the image in the baking activity.

**Not reported separately:** larger images and the pixel limit, failed downloads, a button whose call fails, a tap while
the app is closed, and sign-out during a call or a download. Apart from the pixel limit and the closed app, unit tests
cover these.

**Known gap in the demo:** muting a recording doesn't change its activity, which still says "Recording" and counts on.

### Views, and buttons that open the app

Added in 0.5.0, for a site whose Mute has to work from the Lock Screen.

- **Views travel in the activity**, and the layout hands all of them back in a button's `target`. So nothing has to be
  remembered in the app, as with actions.
- **A button that opens a page is a link**, because iOS runs a Live Activity's buttons without opening the app. The link
  names the activity and the button. An activity only has an ID once it has started, so `start` updates it once more.
- **Speech can be muted without letting go of the microphone.** The analyzer gets silence, not nothing, because it
  counts time by the audio it is given.

**Not tested on the iPhone:** any of this.

## Scrolling

`decelerationRate="normal"` must be set on the webview. When it is missing, the native default is 0,
not iOS's 0.998, and scrolling stops as if it hit a wall. Found by hand on an iPhone in all modes.

## Not tested

- Android: not built or run. No Android SDK on the development machine.
- Links to other sites. The demo has none.
- How much memory many open pages use.
- iOS killing the spare. The Debug page can only crash itself.
