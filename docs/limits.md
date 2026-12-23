# Known limits

These apply to version 0.5.

## Not tested

- **Android.** The code is there, but it has never been built or run.
- Memory use with many pages open. The app keeps at most about 6 pages alive and reloads the others when
  you return to them, but 6 is a guess. Every tab's first page counts, so with many tabs fewer opened pages
  stay alive.
- iOS ending the page that is loaded in advance. The next page should then open in a new webview.
- iPad.
- Plugins with a page that iOS ended, or with two pages at once. Only unit tests cover these.

## Pages

- **Swiping a sheet down loses what was typed**, without a warning.
- A page that has to load again, because iOS ended it or too many were open, loses what was typed and
  its history within the page. It returns to the same address and scroll position.
- Only the page's own scrolling is restored, not that of boxes inside it. Such boxes can also
  [feel stuck](existing-app.md#areas-that-scroll-inside-the-page).
- At an `http://` address there is no microphone, speech recognition, `crypto.randomUUID()` or Web Locks. This
  only matters for testing. [Use HTTPS](iphone.md#test-over-https).
- A connection that drops halfway through a page isn't detected, so the page can stay incomplete. No
  connection, a server error, and a page that takes over 30 seconds do show an error screen.
- Only links and `router.push()` from `@nextshell/web` open a screen.
- Text can't be selected in the app, except in text fields. A site can allow it with
  `user-select: text`.
- `<NativeScript>` is an inline script. A strict Content Security Policy has to allow it, such as through
  its `nonce` prop.
- The app loads the first tab's page once more at launch and after each opened page, to have a webview
  ready. It also loads every other tab's first page at launch. This counts in the site's analytics and
  server load.
- Pages end above the tab bar, so they don't show through it.

## The app

- React Native screens can't send or receive broadcasts, and don't get the colors from `<NativeTheme>`.
- On iOS 26 the tab bar is see-through. It takes `tint`, and shows `bar` behind it, but its other icons stay
  light or dark with the phone, not with the site.
- A full-screen page still ends below the status bar and above the home indicator.
- When you swipe back from a full-screen page, the tab bar comes back once the swipe has finished.
- iOS ignores `background` on the splash screen itself, unless the splash screen has an image.
- With the phone on its side, a site has to keep clear of the camera itself, with
  `env(safe-area-inset-left)` and `env(safe-area-inset-right)`. These need `viewportFit: "cover"`.
- Tab and header icons are SF Symbols, which only iOS has.

## Plugins

- Events that wait for a page are kept in memory, so closing the app, or iOS ending it, loses them. They are
  also dropped on sign-out.
- A kept event is dropped once one page has handled it, even if another page didn't get it.
- A plugin runs only as long as the app does. Carrying on in the background needs a plugin that asks iOS
  for it.
- A plugin only learns about a sign-out from `<NativeSession>`. A site that switches accounts without
  reporting one in between gives the next account what was still waiting.

## Speech

- Only on iPhones with iOS 26, and only in the languages Apple offers there.
- After a call with the phone locked, iOS can refuse the microphone until the app is opened.
- Changing the microphone or the language misses about a second.
- Muting with `keepMicrophone` hasn't been tried on an iPhone. iOS shows its microphone dot meanwhile.
- iOS limits how many languages one app can have. Past that, a download fails with iOS's message.
- [What hasn't been tested](decisions.md#speech-plugin), such as a full hour.

## Dynamic Island and Lock Screen

- Only on iPhones. Without an island, they only show it on the Lock Screen.
- Designs are made of [native pieces](live-activity.md#pieces), not HTML, and fit in about 3.9 KB.
- Buttons need iOS 17.
- Views and buttons that open a page haven't been tried on an iPhone.
- iOS ends an activity after 8 hours, and only lets the app start one while it is open.
- A tap on a button that has to start the app first is probably lost.
- An activity outlives a closed app, so its timer can go on for something that has stopped.
- An image can be at most 1 MB and 576,000 pixels. The pixel limit is a guess, because Apple gives no number.
- Images need a public address, and are kept until the app restarts, even if the site changes them.
- [What was tested](decisions.md#live-activities), and what wasn't.

## Not included

OAuth in the app, push notifications, a native sidebar, offline pages, saving audio and a command-line
tool.
