# nextshell plan

nextshell is an Expo app shell that makes an existing Next.js App Router site feel like a native iOS
and Android app. Someone with a Next.js site installs the web package, writes one config file and
runs it.

Priorities, in order: how it feels on a real phone, simple setup, small codebase.

Test results and the reasons behind decisions are in [decisions.md](../decisions.md).

## Status

| Milestone         | Status                               |
| ----------------- | ------------------------------------ |
| 1. Prove the idea | Done                                 |
| 2. Core           | Done                                 |
| 3. Feel           | Done                                 |
| 4. Release-ready  | Built, waiting for a check by hand   |
| 5. Real sites     | Fixes tried, options not yet by hand |

**Decided on 23 December 2026: every web page opens as a real iOS screen, using a preloaded webview
(mode C).** This replaces the earlier decision that day to use one webview per tab (mode A). After
trying the app next to a real native screen, swiping back inside a webview didn't feel like iOS, and
the webview has no setting to change that.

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

## Milestone 2: core (done)

**Finished on 23 December 2026.** Every web page opens as a native screen with a preloaded webview.
It was tested by hand on the iPhone and approved, including the header buttons, `router.back()` and a
link to a tab that has an open page.

Checked one by one by hand before that change:

- [x] Native header with a title and back button. The title changes on tap, before the page loads
- [x] Zoom is off in the app. The site can still be zoomed in a normal browser
- [x] `apps/demo-native/shell.config.ts` sets up the app, including its name in `app.config.ts`
- [x] Native tabs, each created on first visit and then kept alive with its page and scroll position
- [x] Routes shown as React Native screens (`open: "native"`)
- [x] The end of each page is clear of the tab bar
- [x] Demo: Settings tab, About as a React Native screen, and a web navbar hidden in the app

Built with that change:

- [x] A stack of screens in each tab, with the tab bar still visible
- [x] Each web page is a native screen, with the webview's own back gesture off
- [x] One spare webview, moved into the new screen and replaced once it has finished sliding in
- [x] The spare prefetches the next page when a finger lands on a link
- [x] Each screen has its own title and header buttons
- [x] Web package: `useRouter`, `useNative()` and `<NativeHeader title actions />`
- [x] Unit and Playwright tests match, and pass
- [x] Text can't be selected, and rows don't light up while scrolling. Both came from trying the app

Carried over, not tested:

- [ ] Links to other sites open in the system browser. The demo has no such link
- [ ] Android back button, and everything else on Android

Mode C worked on the iPhone in milestone 1. Its code is in git at `bebb361`, mainly
`apps/demo-native/src/experiment.tsx` and `apps/demo-native/src/app/screen/[id].tsx`. It is an
experiment without tabs, so use it as a reference and don't copy it back.

What it taught us:

- The spare must load inside the app's window, behind everything else. Off-window webviews don't load
  on iOS.
- Screens call the shell from effects, so those functions must keep the same identity. Otherwise the
  cleanup loops forever.
- Ignore a second tap while a screen is already being pushed.

Settled while building, with reasons in [decisions.md](../decisions.md):

- **What the spare loads first:** the first tab's page, so site owners have nothing to add.
- **Going back from code:** `router.back()` goes back within the page if it can, or closes its screen.
- **A link to a tab that has open pages:** it closes them and shows the tab's first page.

**Done when:** the demo runs on the iPhone from one config file, with tabs, headers and the About
screen working, and swiping back from an order feels the same as from About.

## Milestone 3: feel (done)

**Finished on 23 December 2026.** Every item was tried by hand on the iPhone and approved. The only
complaint, the bar above the keyboard, was fixed and tried again.

Not tested: Android, iOS killing the spare, and memory use with many pages open.

The demo has a Debug page under Settings that crashes a page or answers with a server error.

- [x] Forms as native sheets, each with its own temporary webview
- [x] `broadcast` and `useBroadcast`, so saving in a sheet refreshes the pages behind it
- [x] Demo: New order and Edit order sheets. Saving an edit updates the detail page and the list
- [x] `haptic()`
- [x] Dark mode with no white flash
- [x] Native error screen with Retry
- [x] Splash screen until the first page is ready, with a timeout
- [x] Recovery when the system kills a webview
- [x] Safe areas and the keyboard
- [x] A cap on live webviews, since every open page now has one

**Done when:** each item has been tried by hand on the iPhone.

## Milestone 4: release-ready

- [x] README with a quick start that works from scratch and a config reference
- [x] Guide to adding nextshell to an existing Next.js app
- [x] Guide to testing on an iPhone with a free Apple ID, including the 7-day expiry
- [x] Known limits, and a placeholder for a side-by-side video
- [x] `native:` variant for Tailwind 3 and 4
- [x] Check the web package with Next.js 15 as well as 16
- [x] MIT license file
- [x] CI for lint, types and tests

Built on 23 December 2026. Following the README from a fresh clone ended with the demo running on the
iPhone. What was tested is in [decisions.md](../decisions.md#milestone-4).

Still open:

- [ ] Try the installed app by hand once more
- [ ] Watch CI run. It needs a push
- [ ] Make the repository public, or the `git clone` in the README won't work for others
- [ ] Record the side-by-side video
- [ ] Publish the packages to npm, then replace step 1 of the guide for existing apps

**Done when:** following the README from an empty folder ends with the demo on a phone.

## Milestone 5: real sites

Findings from putting an existing product in the app. Version 0.1 assumed a simple site.

Fixes that any real site needs, built and tried by hand in the demo on 23 December 2026:

- [x] `<NativeSession>`: no tabs when signed out, and every tab starts again after signing out
- [x] The tabs load in advance, and a skeleton stays until the page has painted
- [x] Pages end above the tab bar, instead of 83 points too low
- [x] A `nonce` prop on `<NativeScript>`
- [ ] Try them with the product

Options, built on 23 December 2026 and not yet tried by hand:

- [x] `header: false`, and a back button component for the web
- [x] Tab bar colors, a slot for a custom tab bar, and full-screen pages
- [x] Theme colors reported by the site, so the bars match it
- [x] A `samePage` option on `push()`
- [x] A `broadcast` that can skip the page that sent it
- [x] `<NativeBackdrop>`, and CSS variables to keep sheets above the keyboard
- [x] `<NativeSheetHandle>`, to drag the site's own sheets
- [ ] Try them on the iPhone, including a custom tab bar

Written down in the guides:

- [x] When to use `viewportFit: "cover"`
- [x] Areas that scroll inside a page: let the page scroll, or keep them
- [x] Testing over HTTPS, for the microphone, speech recognition, `crypto.randomUUID()` and Web Locks
- [ ] Follow the HTTPS recipe once from start to finish

**Done when:** the product works in the app without workarounds.

## Every milestone

- Lint, types, unit tests and Playwright browser tests pass
- The site still works in a normal browser
- Speed is judged only with a production site and a Release app
- Results go in `decisions.md`, including what was not tested
- Work is committed locally. Nothing is pushed or published
- Ask before writing custom Swift or Kotlin

## Not in version 0.1

OAuth, push notifications, a native sidebar, offline pages, audio recording and a CLI. We
won't build these, but shouldn't block them either.

## Risks

- **Android is untested.** The development Mac has no Android SDK, so nothing has been built or run
  there.
- **Memory.** Every open page keeps a live webview. iOS may close some of them when memory runs low.
- **Moving a live webview between screens** depends on `react-native-teleport`, a small library.
