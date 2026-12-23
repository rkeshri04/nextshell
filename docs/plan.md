# nextshell plan

nextshell is an Expo app shell that makes an existing Next.js App Router site feel like a native iOS
and Android app. Someone with a Next.js site installs the web package, writes one config file and
runs it.

Priorities, in order: how it feels on a real phone, simple setup, small codebase.

Test results and the reasons behind decisions are in [decisions.md](decisions.md).

## Status

| Milestone         | Status      |
| ----------------- | ----------- |
| 1. Prove the idea | Done        |
| 2. Core           | In progress |
| 3. Feel           | Not started |
| 4. Release-ready  | Not started |

**Decided on 23 December 2026:** one webview per tab (mode A). The rest of this plan follows from it.

## Milestone 1: prove the idea (done)

- [x] pnpm monorepo with strict TypeScript, linting and tests
- [x] Order list, and a detail page with a 400 ms delay and a loading state
- [x] Versioned messages between page and app, validated on both sides
- [x] Debug switch between three ways of opening a page, with timings
- [x] Release build on an iPhone, compared by hand

Median time from tap to full content, including the 400 ms delay:

| Mode                               | Content | Taps |
| ---------------------------------- | ------- | ---- |
| A: one webview, in-page navigation | 574 ms  | 13   |
| B: a new webview for every page    | 718 ms  | 7    |
| C: a preloaded webview             | 562 ms  | 6    |

By hand, all three modes felt the same. The brief said to use one webview per tab unless C was
clearly better, so we chose mode A.

Fixed along the way:

- Pages started underneath the native header.
- Scrolling stopped as if it hit a wall. Confirmed fixed by hand on the iPhone.
- The experiment's screen cleanup looped forever, which froze mode B.

Not run: preloading through Expo Router, which only matters if we return to mode C.

## What changes from the original brief

| Original brief                                  | With one webview per tab                                           |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| Every link pushes a screen with its own webview | Links navigate inside the tab's webview                            |
| The previous page stays live underneath         | The site restores the previous page and its scroll position        |
| A spare webview preloads the next page          | The page prefetches the next route when a finger lands on a link   |
| The webview's own back gesture is off           | It is on, because it is now how you swipe back                     |
| `/native-shell` page and `intent` message       | Removed                                                            |
| Cap on live webviews                            | Probably not needed, since there is one per tab plus an open sheet |

Unchanged: native tabs and headers, sheets, React Native screens for chosen routes, haptics,
broadcast, and working as an ordinary website.

What we give up: pages change in place instead of sliding in as native screens.

## Milestone 2: core (in progress)

**Where we are (23 December 2026):** the iPhone app is one webview with a native header. There are no
tabs yet. Swiping back, the header and turning off zoom were checked by hand on the iPhone and work.

Done:

- [x] Remove the experiment: the mode switch, timings, spare webview and `react-native-teleport`
- [x] iOS swipe back follows the page history, using Apple's own gesture
- [x] Native header with a title and back button. The title changes on tap, before the page loads
- [x] Zoom is off in the app. The site can still be zoomed in a normal browser
- [x] Links to other sites open in the system browser (not tried on the iPhone)
- [x] `defineShell` config and route matching, with unit tests. **Not connected to the app yet**
  - The first matching rule wins
  - A tab's path switches to that tab, even when a rule also matches
  - Other same-site paths default to `push`
  - Query-only and hash-only changes stay on the page. The web package handles these itself

Next, in this order:

- [ ] Connect the `defineShell` config to the app. It still uses a fixed URL and the title "Orders"
- [ ] Native tabs, each with one webview created on first visit and then kept alive. Build them from
      the config with `react-native-screens`, because Expo's `NativeTabs` needs a file for every tab
- [ ] Routes shown as React Native screens (`open: "native"`)
- [ ] Web package: `useRouter`, `useNative()` and `<NativeHeader title actions />`
- [ ] Demo: Settings tab, About as a React Native screen, and a web navbar hidden in the app
- [ ] Keep the end of each page clear of the tab bar
- [ ] Android back button: written, but untested

Settled:

- **`replace` is gone** as a route rule and as a message. `push` stays in the same webview, so it
  already keeps in-memory state. Next.js's own `router.replace()` and `<Link replace>` still work.
- **Swipe back stays as it is.** iOS decides how far a swipe must go, and the webview has no setting
  for it.

**Done when:** the demo runs on the iPhone from one config file, with tabs, headers, back navigation
and the About screen working.

## Milestone 3: feel

- [ ] Forms as native sheets, each with its own temporary webview
- [ ] `broadcast` and `useBroadcast`, so saving in a sheet refreshes the pages behind it
- [ ] Demo: New order and Edit order sheets. Saving an edit updates the detail page and the list
- [ ] `haptic()`
- [ ] Dark mode with no white flash
- [ ] Native error screen with Retry
- [ ] Splash screen until the first page is ready, with a timeout
- [ ] Recovery when the system kills a webview
- [ ] Safe areas and the keyboard
- [ ] Decide whether a webview cap is still needed

**Done when:** each item has been tried by hand on the iPhone.

## Milestone 4: release-ready

- [ ] README with a quick start that works from scratch and a config reference
- [ ] Guide to adding nextshell to an existing Next.js app
- [ ] Guide to testing on an iPhone with a free Apple ID, including the 7-day expiry
- [ ] Known limits, and a placeholder for a side-by-side video
- [ ] `native:` variant for Tailwind 3 and 4
- [ ] Check the web package with Next.js 15 as well as 16
- [ ] MIT license file
- [ ] CI for lint, types and tests

**Done when:** following the README from an empty folder ends with the demo on a phone.

## Every milestone

- Lint, types, unit tests and Playwright browser tests pass
- The site still works in a normal browser
- Speed is judged only with a production site and a Release app
- Results go in `decisions.md`, including what was not tested
- Work is committed locally. Nothing is pushed or published
- Ask before writing custom Swift or Kotlin

## Not in version 0.1

Login and OAuth, push notifications, a native sidebar, offline pages, audio recording and a CLI. We
won't build these, but shouldn't block them either.

## Risks

- **Android is untested.** The development Mac has no Android SDK, so nothing has been built or run
  there.
- **The header doesn't move with the swipe.** The webview's back gesture animates the page, not the
  native header above it. This was accepted after trying it on the iPhone. Check it again with tabs.
