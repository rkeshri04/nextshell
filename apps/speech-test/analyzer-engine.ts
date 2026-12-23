// SpeechAnalyzer, live from the microphone. The native side logs and saves its text.
import { ExpoSpeechRecognitionModule as Speech } from "expo-speech-recognition";
import type { Line } from "./expo-engine.ts";
import native from "./speech-probe.ts";

export async function startAnalyzer(
  language: string,
  listener: {
    partial: (text: string) => void;
    final: (line: Line) => void;
    status: (status: string) => void;
  },
) {
  const permission = await Speech.requestPermissionsAsync();
  if (!permission.granted)
    throw new Error("Allow the microphone and speech recognition in Settings");

  await native.startSession("analyzer");
  const subscription = native.addListener("analyzer", (event) => {
    if (event.type === "result") {
      if (!event.isFinal) return listener.partial(event.text ?? "");
      listener.partial("");
      return listener.final({ time: event.start ?? 0, text: (event.text ?? "").trim() });
    }
    listener.status(
      [event.type, event.reason, event.route, event.message].filter(Boolean).join(" · "),
    );
  });

  try {
    listener.status("Starting");
    await native.startAnalyzer(language);
  } catch (error) {
    native.log("analyzer.startFailed", { message: String(error) });
    subscription.remove();
    await native.endSession();
    throw error;
  }

  return async function stop() {
    await native.stopAnalyzer();
    subscription.remove();
    await native.endSession();
    listener.status("Stopped");
  };
}
