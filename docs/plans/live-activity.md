# Dynamic Island and Lock Screen

Let a site show something in the iPhone's Dynamic Island and on the Lock Screen, and design it itself. Apple
calls one such thing a Live Activity. iPhones without an island only show it on the Lock Screen.

Test results and the reasons behind decisions go in [decisions.md](../decisions.md). The rules under
["Every milestone"](from-scratch.md#every-milestone) apply here too.

## Status

| Phase                                        | Status |
| -------------------------------------------- | ------ |
| 1. A plugin that shows what the site designs | Done   |
| 2. Buttons while asleep, images and guides   | Done   |

## Decided

- **A package of its own, `@nextshell/live-activity`**, made with the [plugin system](../plugins.md). Apps that
  don't need it get no widget extension.
- **Built on Expo's `expo-widgets`**, so without Swift of our own. If that turns out not to be enough, ask first.
- **The site sends the design as data.** `expo-widgets` wants each layout written in the app. Ours has one
  layout that draws whatever description it gets, so a site can change its design without a new app.
- **iPhone first.** Android stays untested.
- **No push notifications for now.** A free Apple ID doesn't include them. It does include app groups, which
  `expo-widgets` needs.

## What iOS doesn't allow

- HTML and CSS. A design is made of native pieces, in the places Apple gives them.
- More than 4 KB for one activity, or more than 8 hours. After that iOS ends it.
- Starting one while the app is in the background, in general.
- Changing one while iOS has suspended the app. Timers and timed progress carry on by themselves.
- Loading anything from the internet inside it.

## Phase 1: a plugin that shows what the site designs

| Kind   | Name        | Meaning                                                                |
| ------ | ----------- | ---------------------------------------------------------------------- |
| Method | `start`     | Shows an activity and returns its ID. Can name a page to open on a tap |
| Method | `update`    | Replaces what it shows                                                 |
| Method | `end`       | Takes it away, at once or after a while on the Lock Screen             |
| Method | `getActive` | The IDs of those still showing, also after the app was closed          |
| Event  | `press`     | A button was tapped. Kept until a page has handled it                  |

- [x] The pieces: text, icon, timer, progress, button, row, column and spacer, with colors, fonts and sizes
- [x] One layout that draws them in the island's places and on the Lock Screen
- [x] Checks on everything the site sends, with errors that say what is wrong and where, also for the 4 KB
- [x] All activities end on sign-out
- [x] A tap opens the site's page. This needs links into the app in `packages/native`
- [x] Unit tests, and a Playwright test of the demo page
- [x] A page in the demo that starts, changes and ends one
- [x] The demo built in Release and installed on the iPhone

**Done when:** on the iPhone, the demo's activity shows in the island and on the Lock Screen, its timer runs while
locked, a button reaches the page, and a tap opens the right page.

**Done on 23 December 2026**, and tried by hand on the iPhone.
[What was built and tested](../decisions.md#live-activities).

## Phase 2: buttons while asleep, images and guides

- [x] A button that calls another plugin's method in the app, such as speech's `stop`, because the page may be
      asleep. It can also say what the activity shows next
- [x] Images from the site, which the app downloads first
- [x] The demo's speech page shows its recording in the island, with a button to stop it
- [x] A guide, `docs/live-activity.md`, and the README, `limits.md` and `existing-app.md`, with
      [how to sign it](../decisions.md#signing-with-a-free-apple-id)
- [x] What phase 1 showed to be missing. Nothing was reported
- [x] Tried by hand on the iPhone. [What was built and tested](../decisions.md#buttons-and-images)

**Done when:** a recording started in the demo can be stopped from the locked phone, and someone can follow the
guide with their own site.

**Done on 23 December 2026.** Following the guide with another site hasn't been reported.

## Risks

- **`expo-widgets` is young**, and its layouts run in a small separate engine. An update of Expo can break ours,
  which is one file.
- **An activity outlives the app.** If the user closes the app, a timer keeps counting until the app opens again
  or iOS ends it.
- **iOS decides the sizes.** Too much content is cut off, and only trying it on the iPhone shows that.

## Not in this plan

- Push notifications, Home Screen widgets, the Apple Watch and CarPlay
- Android's live notifications
