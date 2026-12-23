# Plugins, and speech recognition as the first one

Let an app add native features that a website can use, without nextshell knowing about each one.
The first plugin records and transcribes speech, also while the app is minimized or the phone is locked.

Test results and the reasons behind decisions go in [decisions.md](../decisions.md). The rules under
["Every milestone"](from-scratch.md#every-milestone) apply here too.

## Status

| Phase                            | Where             | Status                                   |
| -------------------------------- | ----------------- | ---------------------------------------- |
| 1. Test speech in the background | a throwaway app   | Done: `SpeechAnalyzer`, after short runs |
| 2. Plugin system                 | nextshell         | Built, waiting for a check on the iPhone |
| 3. Speech plugin                 | a new package     | Waits for phase 2                        |
| 4. Apple's newer engine          | the speech plugin | Part of phase 3                          |

Next: try the demo's plugin on the iPhone, which finishes phase 2. The speech plugin (phase 3) comes after
it.

## The problem

A site that transcribes speech with the browser's speech recognition works in the app while it is open.
Minimizing the app or locking the phone stops it.

A site can't fix that: iOS mutes a webview's microphone soon after the app goes to the background.
Developers [report](https://developer.apple.com/forums/thread/727009) that native recording carries on,
which phase 1 checks. What a site can do is start listening again when its page is shown. Safari's
engine [refuses](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/SpeechRecognitionPermissionManager.cpp)
to start for a page that isn't on screen, with the same `not-allowed` error as for a blocked microphone.

nextshell can't help today. The page and the app share a fixed list of messages
(`packages/protocol/src/messages.ts`), and an app can't add its own.

## Decided

- **nextshell gets a general plugin system and knows nothing about speech.** Speech is a separate
  package, so apps that don't need it don't ask for the microphone.
- **The site talks only to our plugin**, never to the engine inside it. The engine can then change
  without changing the site.
- **The engine is `SpeechAnalyzer`**, in Swift of our own. [Phase 1's results](../decisions.md#speech-in-the-background)
  say why. It needs iOS 26.
- **The browser's own speech recognition stays** for normal browsers, and for phones and languages the
  plugin doesn't support.
- **iPhone first.** Android stays untested, as in the rest of nextshell.

### Why this engine

From reading the source of both packages on 23 December 2026:

|                          | `expo-speech-transcriber` 0.1.9      | `expo-speech-recognition` 58.2.0 |
| ------------------------ | ------------------------------------ | -------------------------------- |
| Live transcription       | `SFSpeechRecognizer`                 | `SFSpeechRecognizer`             |
| `SpeechAnalyzer`         | Finished files only, US English only | No                               |
| Choosing the language    | No, live uses the phone's            | Yes                              |
| Times for pieces of text | No                                   | Yes                              |
| Phone calls              | Not handled                          | Stops, and reports `interrupted` |
| Last release             | December 2025                        | December 2026, for Expo SDK 58   |

`expo-speech-recognition` can also run on the device only, and its events follow the browser's speech API.

What it lacks:

- Its docs don't promise that it works in the background.
- It stops on purpose when the audio device changes while the app is minimized, such as when AirPods
  disconnect. The plugin has to start it again.
- It uses Apple's older engine, which may be worse with long lectures.

`SpeechAnalyzer` is Apple's newer engine, for iOS 26 and later. It runs on the device and is meant for
long audio. Not every phone or language has it, so an app has to ask at runtime.

## Phase 1: test speech in the background

**Done on 23 December 2026.**

- Built `apps/speech-test`, which runs both engines and logs what happens, and installed it on the iPhone.
- Listed the languages each engine supports there.
- A short run of each, under 2 minutes: both kept going with the phone locked, and `SpeechAnalyzer`'s text was
  far better. It is the engine to use.
- The longer tests in the table below are **not run**. They wait until everything is built.

A small Expo app with one screen, separate from nextshell. It answers two questions
before anything is built on them, and is deleted afterwards:

1. Does recognition keep running with the phone locked?
2. Which engine writes the better text?

The second engine needs a little Swift, only for this test. **Ask before writing it.**

- [x] Start and stop buttons, the text with its times, and a log of every event that is kept on the phone
- [x] The background mode `audio`, and the reasons for the microphone and speech recognition
- [x] `expo-speech-recognition`, on the device only and continuous, saving its audio to a file
- [x] `SpeechAnalyzer`, live from the microphone
- [x] A list of the languages each engine supports on this iPhone
- [x] `SpeechAnalyzer` on the audio file saved by the first engine, so that both hear exactly the same

Try each engine on its own, with a recorded lecture playing nearby:

| Test                             | What to look for                                        |
| -------------------------------- | ------------------------------------------------------- |
| App open, 10 minutes             | Text quality, to compare with the browser's             |
| Phone locked, 30 minutes         | Missing stretches, and whether it stops by itself       |
| Another app in front, 10 minutes | The same                                                |
| A phone call, then hanging up    | What is reported, and whether it can start again unseen |
| AirPods connected, then removed  | The same, with the phone locked                         |
| Airplane mode                    | Whether it needs the internet                           |
| Phone locked, 60 minutes         | Battery used, and heat                                  |

**Done when:** the results are in `decisions.md`, with one of these outcomes:

- **`expo-speech-recognition` is good enough:** phase 3 uses it, and phase 4 is dropped or put off.
- **It stops in the background, or its text is clearly worse:** phase 3 starts with `SpeechAnalyzer`,
  and phase 4 is part of it.
- **Neither works when locked:** drop phase 3, and consider recording the audio and transcribing it on
  return.

"Good enough" means 30 minutes locked without stopping for good, no missing stretch over 5 seconds
other than calls and device changes, and text no worse than the browser's.

## Phase 2: plugin system

What a plugin author and an app should write. The names may still change:

```ts
// The native half, in the plugin's package
export const speech = definePlugin({
  name: "speech",
  methods: { start, stop },
});

// The app
<Shell config={shell} plugins={[speech]} />

// The site
const speech = usePlugin<SpeechPlugin>("speech"); // null in a browser, or without the plugin
await speech?.call("start", { language: "en-US" });
```

### How it works

- **New messages:** a call from the page, its answer or error, and an event from the plugin. Each names
  its plugin. Older apps and sites ignore unknown messages, so the protocol version stays the same.
- **The page knows which plugins there are** before it first draws, so it never offers something that
  isn't there. An app without the plugin would otherwise leave a call unanswered.
- **A plugin belongs to the app, not to a page.** Every screen is its own webview, and iOS can end any of
  them. Whatever a plugin started carries on, and a page can connect to it again.
- **Events can wait.** A page in the background may be asleep. A plugin can number its events and keep
  them until the page confirms them, and the page gets the rest when it returns.
- **Only the site's own pages can call a plugin.** Messages from other origins are already refused.
  Embedded frames have to be refused too, which needs checking.
- **Arguments are data from a website.** Each plugin checks its own before using them.

### Steps

- [x] Messages in `packages/protocol`, with tests for malformed ones
- [x] `definePlugin` and the `plugins` prop in `packages/native`
- [x] `usePlugin` in `packages/web`, returning `null` in a browser
- [x] Errors for an unknown plugin or method, a failed method, and a call that gets no answer
- [x] Waiting events: numbers, confirmations, and a limit on how many are kept
- [x] Two pages using the same plugin, and a page that iOS ended and that loads again (unit tests only)
- [x] A small plugin in the demo, such as the battery level: one method and one event
- [x] A guide, `docs/plugins.md`, for writing one and for using one
- [x] README and `limits.md`

**Done when:** the demo's plugin works on the iPhone, its events arrive after the app was minimized, the
demo site still works in a browser, and an app without plugins behaves as before.

What was [built and tested](../decisions.md#plugin-system). The first three rows below work on the iPhone.
Still to check are the last two:

| Do this                                                        | Expect                                 |
| -------------------------------------------------------------- | -------------------------------------- |
| Settings, then Battery                                         | The level, and whether it is charging  |
| On that page, plug in or unplug the charger                    | A new row at once                      |
| Minimize the app, plug in or unplug, and return                | A new row for the change               |
| Go back to Settings, plug in or unplug, and open Battery again | A row for the change made while closed |
| Open the demo in Safari                                        | No Battery row in Settings             |

## Phase 3: speech plugin

A package of its own, `@nextshell/speech`, with a native half, a web half and an Expo config plugin.

### What the site can use

| Kind   | Name          | Meaning                                                                  |
| ------ | ------------- | ------------------------------------------------------------------------ |
| Method | `isSupported` | Whether this phone can transcribe a language, and if it needs a download |
| Method | `start`       | Starts a session in a language, and returns its ID                       |
| Method | `setMuted`    | Stops and starts listening within the session                            |
| Method | `setLanguage` | Changes the language within the session                                  |
| Method | `stop`        | Ends the session once its last words are in                              |
| Method | `resume`      | Connects a page to a running session, from the last event it has         |
| Event  | `text`        | Words that may still change, or final ones, with start and end times     |
| Event  | `level`       | How loud it is, for a meter. Not kept while the page is asleep           |
| Event  | `gap`         | A stretch that wasn't heard, and why                                     |
| Event  | `problem`     | Why nothing is being heard now, or that it works again                   |

### Steps

- [ ] The engine behind a small interface of our own, so it can be replaced
- [ ] The config plugin: background mode `audio`, and required reasons for both permissions
- [ ] Sessions that outlive the page that started them. Only one runs at a time
- [ ] Starting again by itself after a phone call, a device change, or an engine that ended
- [ ] Final text kept on the phone until the site confirms it, so it survives iOS ending the app
- [ ] The time of each piece of text counted from the start of the session, across restarts
- [ ] The microphone released at once on stop, and when the user signs out. Plugins aren't told about
      sign-outs yet
- [ ] Tests with a fake engine: restarts, gaps, late confirmations, and a page that connects again
- [ ] A page in the demo that records and shows the text
- [ ] In the guide: which engine to use when, how to avoid counting a sleeping page as a gap while the
      plugin records, and adding the waiting text once and in order

**Done when:** in the demo, 60 minutes with the phone locked, including one phone call, gives a full
transcript apart from the call. Closing the app from the app switcher loses nothing that was final.

## Phase 4: Apple's newer engine

Only if phase 1 or real use shows that the first engine isn't good enough. **Ask before writing Swift.**

- [ ] `SpeechAnalyzer` behind the plugin's engine interface
- [ ] Downloading a language the first time, with progress the site can show
- [ ] The first engine as the fallback, for older phones, older iOS versions and missing languages
- [ ] Phase 1's tests again, now inside the plugin

**Done when:** it does better than the first engine on the same recordings, and the site didn't change.

## Risks

- **Background recording may not last.** Nothing we found confirms it for either engine. Phase 1 comes
  first for this reason.
- **App Review.** Apple expects a good reason for recording in the background. The user has to start each
  recording, and iOS shows that the microphone is on.
- **Consent.** Recording a lecture may need permission. That is up to the site, but the guide should say so.
- **Battery and heat** over a long lecture. Unknown until phase 1.
- **A third-party engine** can break with a new Expo version. The interface around it limits the damage.
- **Free Apple IDs:** a test app stops opening after 7 days.

## Not in this plan

- Android
- Recording without transcribing, playback, and uploading audio
- Telling speakers apart
- Other plugins, such as notifications or Face ID. Phase 2 should make them possible
