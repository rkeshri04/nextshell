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

### Decision: mode A, one webview per tab

Decided on 23 December 2026. By hand on the iPhone, all three modes felt the same, and A and C took
about as long to show content. The brief said to simplify unless C was clearly better.

- We gain a smaller codebase, lower memory use, and no need for `react-native-teleport`.
- We give up the native slide for each link and a previous page that stays live underneath.
- Mode C worked on the iPhone, so it is a proven fallback. Its code is in git at `bebb361`.

## Milestone 2

Checks by hand were done on an iPhone 14 Pro with a Release app on 23 December 2026.

### Routes

- The first matching rule wins. A tab's path switches to that tab, even when a rule also matches.
  Other pages default to `push`.
- Query-only and hash-only changes never reach the app. Next.js handles them.
- There is no `replace` rule or message. `push` stays in the same webview, so it already keeps
  in-memory state, and Next.js's own `router.replace()` and `<Link replace>` are untouched.
- A link to a tab opens that exact path there, on top of whatever the tab was showing. Next.js adds
  no history entry when the page is already open.

### One config file

`shell.config.ts` is used by the app and by `app.config.ts`. It imports `defineShell` from
`@nextshell/native/config`, which doesn't load React Native. `app.config.ts` has to import it with the
`.ts` extension, and Node loads the file itself. Expo's docs suggest `tsx` for this, but it wasn't
needed on Node 24. Two limits for milestone 4: Node 22 needs 22.18 or later, and Node won't load
TypeScript from a package installed in `node_modules`, so the published package needs built JavaScript.

### Tabs

- Built with `Tabs.Host` and `Tabs.Screen` from `react-native-screens`, inside one Expo Router screen.
  Expo's `NativeTabs` needs a route file for every tab.
- One header sits above all tabs and follows the selected one. Screens opened with `open: "native"`
  cover the tabs.
- The native tab bar owns the selection. `rejectStaleNavStateUpdates` stops a late update from
  JavaScript from undoing a tab the user has just tapped.
- By hand, each tab kept its page and scroll position and showed the right title.

### Space for the tab bar

`contentInsetAdjustmentBehavior="automatic"` makes iOS add the space inside the webview's scrolling,
so sites need no CSS for it. By hand, the last row was clear of the tab bar. On Android a
`SafeAreaView` ends the page above the bar instead (untested).

### Native header

- On iOS 26 and later, Expo Router's header is see-through by default and the page starts underneath
  it. We set `headerTransparent: false`.
- The header follows the webview's own history and doesn't move with the swipe.
- `<NativeHeader>` sends its title and buttons with the page's path. The app remembers the title, so
  it is right straight away when going back. Buttons are removed when the page unmounts, because
  nothing would answer a tap.
- The demo's back button shows no page name. iOS squeezed it to "Se…ings" while About slid in.

### Zoom

Zoom is turned off through the viewport tag, set by the app, so the site can still be zoomed in a
browser. CSS `touch-action` alone let some pinches through.

### Swiping back (open)

It was first accepted, then reported by hand after trying it next to a native screen: on an order, the
page bounces back unless the finger goes far across the screen. About, a native screen, feels right.

From WebKit's source:

- The webview has its own swipe gesture. UIKit decides whether it finishes, and WebKit and
  `react-native-webview` offer no setting for it.
- WebKit turns off the newer gesture that starts anywhere on the page, so only the edge works.
- Our tabs work didn't change any gesture code.

Exactly how UIKit picks the point where it finishes is not public, and we haven't measured it.
Only a real native screen for each page would give the same swipe as About. That is mode B or C from
milestone 1, and would reverse the choice of one webview per tab.

## Scrolling

`decelerationRate="normal"` must be set on the webview. When it is missing, the native default is 0,
not iOS's 0.998, and scrolling stops as if it hit a wall. Found by hand on an iPhone in all modes.

## Not tested

- Android: not built or run. No Android SDK on the development machine.
- Milestone 2's unit and Playwright tests were updated but not run.
- On the iPhone: header buttons from `<NativeHeader>`, `useRouter`, `useNative()`, and links to other
  sites.
