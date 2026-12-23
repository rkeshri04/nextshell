# Plugins

A plugin adds a native feature to the app that your site can use, such as reading the battery. It has a
native half that runs in the app, and the site calls its methods and listens for its events. In a browser,
or in an app without the plugin, the site is told it isn't there.

The demo has a small one: [its types](../apps/demo-web/lib/battery.ts), [the app's
half](../apps/demo-native/src/battery.ts) and [a page that uses it](../apps/demo-web/app/battery/page.tsx).
There are ready-made ones for [writing down speech](speech.md) and for the [Dynamic Island](live-activity.md).

## Write one

### 1. Say what it can do

One type, used by both halves. Put it where the app and the site can both import it, such as in the
plugin's package.

```ts
export type BatteryPlugin = {
  methods: { get(): { level: number } };
  events: { change: { level: number } };
};
```

A method takes at most one argument. Arguments, results and event data travel as JSON, so a `Date` arrives
as a string and functions are lost.

### 2. The native half

```ts
import { definePlugin } from "@nextshell/native";
import { addBatteryLevelListener, getBatteryLevelAsync } from "expo-battery";

export const battery = definePlugin<BatteryPlugin>({
  name: "battery", // Lowercase letters, digits and dashes.
  methods: {
    get: async () => ({ level: await getBatteryLevelAsync() }),
  },
});

addBatteryLevelListener(({ batteryLevel }) => {
  battery.emit("change", { level: batteryLevel });
});
```

A plugin belongs to the app, not to a page. What it starts carries on when pages close or load again.

**Check every argument.** It comes from a website, and arrives as `unknown`:

```ts
start: (args) => {
  const language = (args as { language?: unknown } | undefined)?.language;
  if (typeof language !== "string") throw new Error("start() needs a language");
  return startRecording(language);
},
```

A method that throws, or returns a promise that rejects, gives the site the error's message.

`definePlugin` also takes:

| Option                   | What it does                                                                      |
| ------------------------ | --------------------------------------------------------------------------------- |
| `onSignOut()`            | Runs when nobody is signed in, also when the app opens that way. Drop stored data |
| `onConfirm(event, data)` | Runs when a page has handled a [kept event](#events-that-wait)                    |
| `maxKept`                | How many events are kept. 1000 by default                                         |

The app can call a plugin itself with `callPlugin("battery", "get")` from `@nextshell/native`, also while no
page is awake. It rejects if the method fails. Buttons in [the Dynamic Island](live-activity.md#buttons) use it,
so the site can have them call any plugin of the app.

### 3. Add it to the app

```tsx
<Shell config={config} plugins={[battery]} />;
```

If the plugin uses native code, build the app again. Add whatever it needs to `app.config.ts`, such as the
[reason for a permission](iphone.md#3-ask-for-the-microphone-or-camera).

## Use one on the site

```tsx
"use client";

import { usePlugin } from "@nextshell/web";
import { useEffect, useState } from "react";

export function BatteryLevel() {
  const battery = usePlugin<BatteryPlugin>("battery");
  const [level, setLevel] = useState<number>();

  useEffect(() => {
    if (!battery) return;
    battery.call("get").then(
      (answer) => setLevel(answer.level),
      (error) => console.warn(error),
    );
    // Returns a function that stops listening.
    return battery.on("change", (change) => setLevel(change.level));
  }, [battery]);

  // In a browser, and in an app without the plugin.
  if (!battery) return null;
  return <p>{level}</p>;
}
```

`usePlugin` also returns `null` on the server and while the page hydrates.

### Errors

`call()` rejects with a `PluginError`, whose `code` is one of:

| Code             | Why                                                                  |
| ---------------- | -------------------------------------------------------------------- |
| `failed`         | The method threw. `message` is the error's message                   |
| `unknown-method` | The app's version of the plugin has no such method                   |
| `unknown-plugin` | The app has no such plugin                                           |
| `no-answer`      | Nothing came back within 60 seconds. The method may still be running |

### Calls on load

The app loads the first tab's page a second time, hidden, to have a webview ready, and loads the other
tabs in advance. A call made while such a page loads runs like any other. **Call methods that start
something, such as a recording, from a tap.**

## Events that wait

A page in the background may be asleep, or not open at all. An event sent with `keep` waits for it:

```ts
speech.emit("text", { words }, { keep: true });
```

The app keeps it until a page has handled it: until the handler has returned, or the promise it returned
has resolved. **So resolve only once the data is safe**, not when it is merely on the screen:

```ts
speech.on("text", async (text) => {
  await saveToServer(text); // If this fails, the event comes again.
});
```

- It goes to every page that listens at that moment, and waits for those that start later, until one has
  handled it. Then pages that missed it don't get it anymore.
- **It can arrive more than once**, such as in two pages, or in a page that iOS ended while it was saving.
  Make saving the same data twice harmless.
- It comes again when a page starts to listen, or is shown again. After a failed handler, that is the next
  try.
- A page loaded in advance and not yet seen gets none.
- Events are kept in memory, so closing the app loses them. A plugin that mustn't lose them has to store
  them itself, and can delete each in `onConfirm`.
- Each plugin keeps at most `maxKept`. After that the oldest goes.
- When the user [signs out](existing-app.md#7-if-people-sign-in), all of them are dropped, so the next
  account never sees them. Save what matters before signing out.

Without `keep`, an event only reaches the pages listening at that moment, and none while the app is in the
background. Use that for what is out of date
a moment later, such as a volume meter.

## Who can call a plugin

Only your site's own pages. Messages from other origins are refused, and so are messages from frames
inside a page: the app gives each webview a key that only the top page can read.
