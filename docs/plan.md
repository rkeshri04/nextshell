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

**Decided on 23 December 2026: every web page opens as a real iOS screen, using a preloaded webview
(mode C).** This replaces the earlier decision that day to use one webview per tab (mode A). After
trying the app next to a real native screen, swiping back inside a webview didn't feel like iOS, and
the webview has no setting to change that. The code still uses mode A.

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
clearly better, so we first chose mode A. That was reversed during milestone 2 because of how swiping
back feels.

Fixed along the way:

- Pages started underneath the native header.
- Scrolling stopped as if it hit a wall. Confirmed fixed by hand on the iPhone.
- The experiment's screen cleanup looped forever, which froze mode B.

Not run: preloading through Expo Router. From source, it isn't expected to work on iOS, because a
preloaded screen has no window and the webview is only created once it has one.

## How pages open

The original brief's model is back:

- Every link to another web page pushes a native screen with its own webview.
- The previous page stays live underneath, so going back needs no reload or scroll restoring.
- A spare webview is loaded in advance and used for the next page.
- The webview's own back gesture is off. iOS's normal screen gesture is used instead, and the header
  moves with it.

Unchanged: native tabs and headers, sheets, React Native screens for chosen routes, haptics,
broadcast, and working as an ordinary website.

What we give up: more memory, more code, and one more native library (`react-native-teleport`).

## Milestone 2: core (in progress)

**Where we are (23 December 2026):** the app on the iPhone has tabs, one config file, native headers
and the About screen, all with one webview per tab. What's left is changing how web pages open.

Checked by hand on the iPhone. All of it must still work after the change:

- [x] Native header with a title and back button. The title changes on tap, before the page loads
- [x] Zoom is off in the app. The site can still be zoomed in a normal browser
- [x] `apps/demo-native/shell.config.ts` sets up the app, including its name in `app.config.ts`
- [x] Native tabs, each created on first visit and then kept alive with its page and scroll position
- [x] Routes shown as React Native screens (`open: "native"`)
- [x] The end of each page is clear of the tab bar
- [x] Demo: Settings tab, About as a React Native screen, and a web navbar hidden in the app

Written and installed, but not checked by hand yet:

- [ ] Web package: `useRouter`, `useNative()` and `<NativeHeader title actions />`
- [ ] The back button on About no longer shows "Se…ings" while the screen slides in
- [ ] Links to other sites open in the system browser. The demo has no such link
- [ ] Android back button, and everything else on Android

Next, in this order:

- [ ] Record the switch to mode C in `decisions.md`. Its "Decision: mode A" and "Swiping back (open)"
      sections are out of date
- [ ] Find out how each tab can have its own stack of screens. The tab bar should stay visible, and
      each tab should keep its open pages. Pushing on the app's main Expo Router stack, as About does,
      covers the tab bar and is shared by all tabs, so it isn't enough
- [ ] Open each web page as a native screen with a new webview, and turn off the webview's own back
      gesture. Try the swipe on the iPhone before going further
- [ ] Add the preloaded webview with `react-native-teleport`: one spare, loaded behind the app, moved
      into the new screen, then replaced once the screen has finished sliding in
- [ ] Prefetch the next page in the spare webview when a finger lands on a link. The page has to tell
      the app, so this needs a message again
- [ ] Give each screen its own title and header buttons
- [ ] Update the message, routing and Playwright tests to match
- [ ] Check by hand on the iPhone: swiping back, tabs, titles, header buttons, scrolling and the end
      of each page

Mode C worked on the iPhone in milestone 1. Its code is in git at `bebb361`, mainly
`apps/demo-native/src/experiment.tsx` and `apps/demo-native/src/app/screen/[id].tsx`. It is an
experiment without tabs, so use it as a reference and don't copy it back.

What it taught us:

- The spare must load inside the app's window, behind everything else. Off-window webviews don't load
  on iOS.
- Screens call the shell from effects, so those functions must keep the same identity. Otherwise the
  cleanup loops forever.
- Ignore a second tap while a screen is already being pushed.

To settle while building:

- **What the spare loads first.** The experiment used an empty `/native-shell` page on the site. That
  is one more setup step for site owners, so look for something simpler first.
- **Going back from code.** `router.back()` on a page should close its screen, and must never show the
  spare's first page.
- **A link to a tab that has open pages.** It currently opens on top of them. iOS apps usually return
  to the tab's first page.

**Done when:** the demo runs on the iPhone from one config file, with tabs, headers and the About
screen working, and swiping back from an order feels the same as from About.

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
- [ ] A cap on live webviews, since every open page now has one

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
- **Memory.** Every open page keeps a live webview. iOS may close some of them when memory runs low.
- **Moving a live webview between screens** depends on `react-native-teleport`, a small library.
