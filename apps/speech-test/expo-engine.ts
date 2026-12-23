// expo-speech-recognition, on the device only and continuous, saving its audio. It is started again
// whenever it ends by itself, and each end is logged, to show whether it can start again unseen.
import { ExpoSpeechRecognitionModule as Speech } from "expo-speech-recognition";
import { AppState } from "react-native";
import native from "./speech-probe.ts";

export type Line = { time: number; text: string };

type Listener = {
  partial: (text: string) => void;
  final: (line: Line) => void;
  status: (status: string) => void;
};

let run: {
  folder: string;
  language: string;
  restart: boolean;
  startedAt: number;
  part: number;
  partStartedAt: number;
  running: boolean;
  failures: number;
  lastResultAt: number;
  volumeEvents: number;
  timer?: ReturnType<typeof setTimeout>;
  onStopped?: () => void;
} | null = null;

function begin() {
  if (!run) return;
  run.part += 1;
  run.running = true;
  run.partStartedAt = Date.now();
  native.log("expo.starting", { part: run.part });
  Speech.start({
    lang: run.language,
    interimResults: true,
    continuous: true,
    requiresOnDeviceRecognition: true,
    addsPunctuation: true,
    recordingOptions: {
      persist: true,
      outputDirectory: `file://${encodeURI(run.folder)}`,
      outputFileName: `audio-${run.part}.wav`,
      // Setting a rate makes the file 16-bit, and keeps its format when the microphone changes.
      outputSampleRate: 48000,
      outputEncoding: "pcmFormatInt16",
    },
    volumeChangeEventOptions: { enabled: true, intervalMillis: 1000 },
  });
}

export async function startExpo(language: string, restart: boolean, listener: Listener) {
  const permission = await Speech.requestPermissionsAsync();
  if (!permission.granted)
    throw new Error("Allow the microphone and speech recognition in Settings");

  const folder = await native.startSession("expo");
  run = {
    folder,
    language,
    restart,
    startedAt: Date.now(),
    part: 0,
    partStartedAt: 0,
    running: false,
    failures: 0,
    lastResultAt: 0,
    volumeEvents: 0,
  };

  const subscriptions = [
    Speech.addListener("start", () => {
      native.log("expo.start", {});
      listener.status("Listening");
    }),
    Speech.addListener("audiostart", (event) => {
      native.log("expo.audiostart", { uri: event.uri });
      if (event.uri) native.watchFile(event.uri);
    }),
    Speech.addListener("audioend", (event) => native.log("expo.audioend", { uri: event.uri })),
    Speech.addListener("speechstart", () => native.log("expo.speechstart", {})),
    Speech.addListener("nomatch", () => native.log("expo.nomatch", {})),
    // Once a second while audio arrives. Logged as a count with each result, not one by one.
    Speech.addListener("volumechange", () => {
      if (run) run.volumeEvents += 1;
    }),
    Speech.addListener("result", (event) => {
      if (!run) return;
      const result = event.results[0];
      if (!result) return;
      run.failures = 0;
      const first = result.segments[0];
      const last = result.segments.at(-1);
      native.log("expo.result", {
        part: run.part,
        isFinal: event.isFinal,
        text: result.transcript,
        startMs: first?.startTimeMillis ?? null,
        endMs: last?.endTimeMillis ?? null,
        volumeEvents: run.volumeEvents,
      });
      if (!event.isFinal) {
        listener.partial(result.transcript);
        return;
      }
      // Counted from the start of the session. The engine counts from the start of its audio file.
      const time =
        (run.partStartedAt - run.startedAt) / 1000 + (first?.startTimeMillis ?? 0) / 1000;
      const line = { time, text: result.transcript.trim() };
      native.appendText(run.folder, "transcript.txt", `[${clock(time)}] ${line.text}`);
      listener.partial("");
      listener.final(line);
    }),
    Speech.addListener("error", (event) => {
      native.log("expo.error", { error: event.error, message: event.message });
      listener.status(`${event.error}: ${event.message}`);
      if (run) run.failures += 1;
    }),
    Speech.addListener("end", () => {
      if (!run) return;
      run.running = false;
      native.log("expo.end", { byUser: Boolean(run.onStopped) });
      if (run.onStopped) return run.onStopped();
      if (!run.restart) return listener.status("Ended by itself");
      // At once the first time, because iOS may suspend the app soon after the microphone closes.
      clearTimeout(run.timer);
      if (run.failures <= 1) begin();
      else run.timer = setTimeout(begin, Math.min(run.failures, 10) * 1000);
    }),
    AppState.addEventListener("change", (state) => {
      if (state === "active" && run && run.restart && !run.running && !run.onStopped) {
        clearTimeout(run.timer);
        begin();
      }
    }),
  ];

  begin();

  return async function stop() {
    if (!run) return;
    clearTimeout(run.timer);
    await new Promise<void>((resolve) => {
      if (!run) return resolve();
      run.onStopped = resolve;
      if (!run.running) return resolve();
      Speech.stop();
      setTimeout(resolve, 5000);
    });
    for (const subscription of subscriptions) subscription.remove();
    run = null;
    await native.endSession();
    listener.status("Stopped");
  };
}

export function clock(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
