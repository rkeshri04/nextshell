# Speech

`@nextshell/speech` writes down speech while the app is open, in the background or the phone is locked. It
is a [plugin](plugins.md) for iPhones with iOS 26, and runs on the phone itself with Apple's
`SpeechAnalyzer`. No audio is saved or sent anywhere.

The demo has [a page that uses it](../apps/demo-web/app/speech/page.tsx).

**Recording other people may need their permission.** That depends on where you are, and is up to your site.
Apple also expects a good reason for recording in the background: let the user start each recording, and show
that it is running. [The Dynamic Island plugin](live-activity.md#buttons) can do that, with a button to stop it.

## Add it to the app

Build the packages with `pnpm packages`, as in [the guide for existing apps](existing-app.md), and install
`nextshell-speech-0.5.0.tgz` and `expo-file-system` in the app. Then say why it listens, in `app.config.ts`:

```ts
plugins: [
  [
    "@nextshell/speech",
    {
      microphonePermission: "Records your lectures.",
      speechRecognitionPermission: "Turns your lectures into text.",
    },
  ],
],
```

This also adds the background mode `audio`. Pass the plugin to the shell and build the app again:

```tsx
import { speech } from "@nextshell/speech";

const PLUGINS = [speech];

<Shell config={config} plugins={PLUGINS} />;
```

## Use it on the site

Install the same file in the site, for its types. Nothing else of it ends up in your pages.

```tsx
import type { SpeechPlugin } from "@nextshell/speech/web";

const speech = usePlugin<SpeechPlugin>("speech"); // null in a browser
const { session } = await speech.call("start", { language: "en-US" });
```

| Method        | Argument                       | What it does                                                                                      |
| ------------- | ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `isSupported` | `{ language }`                 | Answers `{ isSupported, needsDownload }`                                                          |
| `download`    | `{ language }`                 | Downloads a language. Answers at once, and `download` events follow                               |
| `start`       | `{ language }`                 | Starts a session and answers `{ session }`, its ID. Only one can run                              |
| `setMuted`    | `{ isMuted, keepMicrophone? }` | Lets go of the microphone within the session, or listens again. [See below](#muting-while-locked) |
| `setLanguage` | `{ language }`                 | Changes the language. About a second may not be heard                                             |
| `stop`        |                                | Lets go of the microphone, and answers once the last words are in                                 |
| `getSession`  |                                | The running session, or `null`: ID, language, muted, seconds and problem                          |

| Event      | Data                                                    | Kept until handled |
| ---------- | ------------------------------------------------------- | ------------------ |
| `text`     | Words with `start` and `end`, and whether they're final | Final ones         |
| `gap`      | A stretch that wasn't heard, and the `reason`           | Yes                |
| `level`    | How loud it is, from 0 to 1                             | No                 |
| `problem`  | Why nothing is being heard now, or `null`               | No                 |
| `download` | `progress` up to 1, or an `error`                       | No                 |

Times are in seconds from the start of the session, also after a call. A language can be used once its
`download` event says 1.

### Which engine to use when

- **Plugin there, and `isSupported`:** use it. If `needsDownload`, call `download` first.
- **Anything else**, such as a browser, an older iPhone or another language: use the browser's own speech
  recognition. It stops when the page is no longer on screen.

Don't use both at once. They would compete for the microphone.

### Save the text once and in order

Text that comes in while the page is asleep waits in the app, and is also stored on the phone. The page gets
it when it is shown again.

- **Resolve the handler only once the text is safe.** The app then deletes its copy.
- **The same text can come twice.** `session` and `index` together identify it, so save it under those.
- **Sort by `start`**, not by when it arrived.
- Text that isn't final is replaced by the next `text` event. Show it, but don't save it.

```ts
speech.on("text", async (text) => {
  if (!text.isFinal) return showPartial(text.text);
  await save(`${text.session}-${text.index}`, text); // Sorted by `start` when shown.
});
speech.on("gap", (gap) => save(`${gap.session}-${gap.index}`, gap));
```

### A sleeping page isn't a gap

A page in the background gets no events, while the plugin goes on listening. So don't conclude from silence
or from a timer that something was missed. Only a `gap` event means that.

When the page is shown again, ask for the session. It may have changed, or been started by another page:

```ts
document.addEventListener("visibilitychange", async () => {
  if (!document.hidden) setSession(await speech.call("getSession"));
});
```

### Muting while locked

Without the microphone, iOS soon suspends the app, and may refuse the microphone when a button on the Lock Screen
turns it on again. With `keepMicrophone: true` the app stays awake: it keeps the microphone but replaces what it
hears with silence, before anything is written down. iOS goes on showing its microphone dot.

### Signing out

Signing out stops the session at once. Text that no page has handled is dropped, also from the phone. The
site has to report it with [`<NativeSession>`](existing-app.md#7-if-people-sign-in). Call `stop` and save
before signing out if the last words matter.

## Calls and other microphones

- **When a microphone comes or goes**, such as AirPods, it starts again by itself.
- **During a call** it can't listen. Afterwards it tries again, also while the phone is locked. iOS can
  refuse that, and then it goes on once the app is opened. [What was tested](decisions.md#speech-plugin).
- Audio from other apps can play while it listens.
- If iOS ends the app, the session is over. Its final text is still there.
