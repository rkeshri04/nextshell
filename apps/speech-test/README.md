# Speech test

A throwaway app for phase 1 of [plugins and speech](../../docs/plans/plugins-and-speech.md). It is deleted
once the results are in [decisions.md](../../docs/decisions.md).

- **Start expo** records with `expo-speech-recognition`, on the device only, and saves the audio.
- **Start analyzer** records with `SpeechAnalyzer`. It saves no audio.
- **Analyzer on last recording** runs `SpeechAnalyzer` over the audio of the last **Start expo** session.
- **Restart by itself** starts the first engine again when it ends without **Stop**. The second engine
  keeps its session and only starts the microphone again.

Each session has a folder in the Files app under **On My iPhone → Speech Test**, with `events.jsonl`, the
transcripts and the audio. A heartbeat is logged every 10 seconds, so a longer gap means iOS had suspended
the app. The audio takes about 350 MB an hour.

To install it again, run this here, then build the `ios` folder's workspace in Release:

```sh
npx expo prebuild --platform ios
```
