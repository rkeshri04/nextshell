import { type NativeModule, requireNativeModule } from "expo";

export type AnalyzerEvent = {
  type: string;
  text?: string;
  start?: number;
  end?: number;
  isFinal?: boolean;
  message?: string;
  reason?: string;
  route?: string;
};

export type Languages = {
  recognizer: { id: string; onDevice: boolean }[];
  analyzer: { available: boolean; supported?: string[]; installed?: string[] };
};

type Events = {
  analyzer: (event: AnalyzerEvent) => void;
  log: (event: { type: string; at: number }) => void;
};

declare class SpeechProbeModule extends NativeModule<Events> {
  startSession(engine: "expo" | "analyzer"): Promise<string>;
  endSession(): Promise<void>;
  log(type: string, data: Record<string, unknown>): void;
  watchFile(uri: string): void;
  appendText(folder: string, name: string, line: string): void;
  startAnalyzer(language: string): Promise<void>;
  stopAnalyzer(): Promise<void>;
  transcribeFiles(folder: string, language: string): Promise<string>;
  lastRecording(): string | null;
  languages(): Promise<Languages>;
}

export default requireNativeModule<SpeechProbeModule>("SpeechProbe");
