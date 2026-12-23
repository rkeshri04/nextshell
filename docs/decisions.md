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

## Native header

On iOS 26 and later, Expo Router's header is see-through by default and the page starts underneath
it. We set `headerTransparent: false`. Automatic insets would keep the glass look, but could shift
the page when the spare moves into its screen. Revisit in milestone 2.

## Scrolling

`decelerationRate="normal"` must be set on the webview. When it is missing, the native default is 0,
not iOS's 0.998, and scrolling stops as if it hit a wall. Found by hand on an iPhone in all modes.

## Not tested

- Android: not built or run. No Android SDK on the development machine.
