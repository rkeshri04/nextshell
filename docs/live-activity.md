# Dynamic Island and Lock Screen

`@nextshell/live-activity` lets your site show something in the iPhone's Dynamic Island and on the Lock
Screen, such as a timer or an order on its way. Apple calls this a Live Activity. It is a
[plugin](plugins.md), and the site sends the design, so changing it needs no new app.

The demo has two: [something in the oven](../apps/demo-web/app/live-activity/page.tsx) and [a recording that
can be stopped from the Lock Screen](../apps/demo-web/app/speech/page.tsx). Their designs are in
[one file](../apps/demo-web/lib/live-activity.ts).

## Add it to the app

Build the packages with `pnpm packages`, as in [the guide for existing apps](existing-app.md). Then, in the app:

```sh
npx expo install expo-widgets @expo/ui expo-file-system
npm install ../nextshell/dist/nextshell-live-activity-0.5.0.tgz
```

`expo-widgets` adds a second, small program to the app, a widget extension, which draws the activity. Add it to
`plugins` in `app.config.ts`. `id` is the app's bundle identifier, and the app also needs a `scheme`:

```ts
["expo-widgets", { bundleIdentifier: `${id}.widgets`, groupIdentifier: `group.${id}` }],
```

Pass the plugin to the shell:

```tsx
import { liveActivity } from "@nextshell/live-activity";

const PLUGINS = [liveActivity];

<Shell config={config} plugins={PLUGINS} />;
```

### Sign it

The app and the extension share files through an app group. A free Apple ID can sign that, but both have to be
set up in Xcode, once:

1. Run `npx expo prebuild --platform ios`, and open the `.xcworkspace` file in `ios` with Xcode.
2. Select the project at the top left, then the app's target, then **Signing & Capabilities**. Choose your team.
3. Check that **App Groups** is listed with your group ticked. Otherwise add it with **+ Capability**.
4. Do the same for the target `ExpoWidgetsTarget`, with the same team and group.

Then [build the app again](existing-app.md#4-run-it-on-your-iphone).

> [!IMPORTANT]
> `npx expo prebuild --clean` makes a new Xcode project without the team, so repeat these steps after it.
> Signing otherwise fails with "doesn't match the entitlements file's value".

## Use it on the site

Install the same file in the site, for its types. Nothing else of it ends up in your pages.

```tsx
import type { LiveActivityPlugin } from "@nextshell/live-activity/web";

const liveActivity = usePlugin<LiveActivityPlugin>("live-activity"); // null in a browser

const { id } = await liveActivity.call("start", {
  path: "/orders/7", // The page a tap opens.
  content: {
    lockScreen: { row: ["Order 7", { spacer: true }, { timer: { to: arrival } }] },
    compactLeading: { symbol: "bicycle" },
    compactTrailing: { timer: { to: arrival } },
  },
});
```

| Method      | Argument                     | What it does                                                                                 |
| ----------- | ---------------------------- | -------------------------------------------------------------------------------------------- |
| `start`     | `{ content, path? }`         | Shows an activity and answers `{ id }`. Only while the app is open                           |
| `update`    | `{ id, content }`            | Replaces everything it shows                                                                 |
| `end`       | `{ id, content?, stayFor? }` | Takes it away, or leaves `content` on the Lock Screen for `stayFor` seconds, at most 4 hours |
| `getActive` |                              | Answers `{ ids }`, those still showing, also after the app was closed                        |

**Save the `id`**, such as in `localStorage`. An activity can outlive the page and the app. When the page
is shown again, end what is out of date.

`start` fails if the user has turned Live Activities off for the app. A mistake in the content fails too, and the
message says where, such as `content.lockScreen.row[1].size`.

### Places

| Place                                                 | Where it shows                                                        |
| ----------------------------------------------------- | --------------------------------------------------------------------- |
| `lockScreen`                                          | The Lock Screen. The only one that is required                        |
| `compactLeading`, `compactTrailing`                   | The two sides of the island                                           |
| `minimal`                                             | The island when shared with another app. `compactLeading` if left out |
| `expanded`: `leading`, `center`, `trailing`, `bottom` | The island when held                                                  |

`background` is the color behind `lockScreen`. The island is always black, and hidden while your app is open.

### Pieces

A string is a piece of text. The others are objects:

| Piece                      | What it shows                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `{ text }`                 | Text, at most `lines` lines                                                                                                          |
| `{ symbol }`               | An [SF Symbol](https://developer.apple.com/sf-symbols/)                                                                              |
| `{ image, width, height }` | [An image from the web](#images)                                                                                                     |
| `{ timer: { from } }`      | Time since a moment, or with `to` until one. Runs by itself. `pausedAt` stops it                                                     |
| `{ progress }`             | A bar from 0 to 1, or `{ from, to }` to fill up by itself. `shape: "circle"`                                                         |
| `{ button, id }`           | [A button](#buttons) around another piece. `look` is `plain`, `tinted` or `filled`, and `opens` [a page](#buttons-that-open-the-app) |
| `{ row }`, `{ column }`    | Pieces beside or below each other, with `gap` and `align`                                                                            |
| `{ spacer: true }`         | Pushes the pieces around it apart                                                                                                    |

Moments are milliseconds, as in `Date.now()`. Text, symbols and timers take `size`, `weight`, `design` and
`color`. Every piece but the spacer takes `padding`, `width`, `height`, `fill`, `background`, `radius` and
`opacity`. A color is `#rrggbb`, a name such as `red` or `secondary`, or `{ light, dark }`.

### Buttons

Buttons need iOS 17. The page is usually asleep when someone taps a button, so the app can act by itself. Say how under `actions`, by
the button's `id`:

```ts
{
  lockScreen: { row: ["Recording", { button: "Stop", id: "stop" }] },
  actions: {
    stop: {
      call: { plugin: "speech", method: "stop" },
      content: { lockScreen: "Recording stopped" },
      stayFor: 60,
    },
  },
}
```

| Option    | What it does                                                                                       |
| --------- | -------------------------------------------------------------------------------------------------- |
| `call`    | Calls a method of any [plugin](plugins.md) in the app, with optional `args`                        |
| `content` | What the activity shows next. It can have buttons and actions of its own                           |
| `view`    | Or the name of [a view](#switching-back-and-forth) to show next                                    |
| `stayFor` | Ends the activity. `content` then stays on the Lock Screen for that many seconds. 0 for not at all |

If the call fails, the activity stays as it is. Taps while the call is running are ignored.

The page gets a `press` event with `activity`, `button`, `at`, and an `error` if the call failed. It
[waits until a page has handled it](plugins.md#events-that-wait), so throw if the activity belongs to another
page:

```ts
liveActivity.on("press", async ({ activity, button, error }) => {
  if (activity !== myId) throw new Error("Not this page's"); // Stays for the other page.
  if (button === "stop" && !error) await finishRecording();
});
```

### Switching back and forth

`content` in an action is a chain that ends. For a button that can be tapped any number of times while the page is
asleep, such as Mute, name each state and let the actions switch between them:

```ts
{
  view: "live",
  views: {
    live: {
      lockScreen: { row: ["Recording", { button: "Mute", id: "mute" }] },
      actions: { mute: { call: { plugin: "speech", method: "setMuted", args: { isMuted: true } }, view: "muted" } },
    },
    muted: {
      lockScreen: { row: ["Muted", { button: "Unmute", id: "unmute" }] },
      actions: { unmute: { call: { plugin: "speech", method: "setMuted", args: { isMuted: false } }, view: "live" } },
    },
  },
}
```

This goes in place of `content` in `start` and `update`. All views together have to fit [the size](#size).

### Buttons that open the app

`{ button: "Stop", id: "stop", opens: "/recording" }` opens the app on that page, or leaves the page alone if it is
already showing. The page also gets the `press` event, so it can ask what to do. Such a button has no action.
iOS only allows this on the Lock Screen and in the island when held. Elsewhere, a tap opens the activity's `path`.

### Images

The app downloads an image before the activity shows, because nothing can be loaded inside one.

- **Use the full address**: `new URL("/logo.png", location.origin).href`.
- **At most 1 MB, and 576,000 pixels**, such as 1200 by 480. No SVG. Three pixels for each point look sharp, so a
  `width` of 40 needs an image 120 wide.
- It fills `width` and `height`, and what doesn't fit is cut off.
- It has to be public. The site's cookies aren't sent.
- The app keeps it while it runs. To show another picture, use another address.
- If a download fails, so does the `start`, `update` or `end`.

### Size

iOS allows 4 KB for an activity, and about 3.9 KB of that is yours, with `actions` and everything a button shows
next. `start` and `update` fail above that. An image's address doesn't count, only a short name
for it, and once the folder they are all in.

### Signing out

All activities end, because they may show something of that account. The site has to report it with
[`<NativeSession>`](existing-app.md#7-if-people-sign-in).

## What iOS doesn't allow

- Activities longer than 8 hours.
- Changing one while the app is suspended. Only timers and timed progress go on.
- A button for an app that isn't running: iOS starts the app, but that tap is probably lost. After the user has
  closed the app, a recording's timer also goes on until the app opens again.

[What was tested](decisions.md#live-activities), and what wasn't.
