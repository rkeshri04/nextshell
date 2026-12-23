import { useEffect, useRef, useState } from "react";
import {
  PlatformColor,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { startAnalyzer } from "./analyzer-engine.ts";
import { clock, type Line, startExpo } from "./expo-engine.ts";
import native, { type Languages } from "./speech-probe.ts";

export default function App() {
  const [language, setLanguage] = useState("en-US");
  const [restart, setRestart] = useState(true);
  const [engine, setEngine] = useState<"expo" | "analyzer" | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [partial, setPartial] = useState("");
  const [events, setEvents] = useState<string[]>([]);
  const [output, setOutput] = useState("");
  const stop = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const subscription = native.addListener("log", ({ type, at }) => {
      if (type.endsWith("result") || type === "heartbeat") return;
      setEvents((all) => [`${clock(at)} ${type}`, ...all].slice(0, 30));
    });
    // Saved to languages.json as well.
    native.languages().catch((error) => setStatus(String(error)));
    return () => subscription.remove();
  }, []);

  async function attempt(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      setStatus(String(error));
      if (!stop.current) setEngine(null);
    }
    setBusy(false);
  }

  function start(which: "expo" | "analyzer") {
    setEngine(which);
    setLines([]);
    setPartial("");
    setEvents([]);
    setOutput("");
    const listener = {
      partial: setPartial,
      final: (line: Line) => setLines((all) => [...all, line]),
      status: setStatus,
    };
    attempt(async () => {
      stop.current =
        which === "expo"
          ? await startExpo(language, restart, listener)
          : await startAnalyzer(language, listener);
    });
  }

  function end() {
    attempt(async () => {
      await stop.current?.();
      stop.current = null;
      setEngine(null);
    });
  }

  function fromFile() {
    const folder = native.lastRecording();
    if (!folder) return setStatus("Record with expo-speech-recognition first");
    attempt(async () => {
      setStatus("Transcribing the recording…");
      setOutput(await native.transcribeFiles(folder, language));
      setStatus("Done");
    });
  }

  function showLanguages() {
    attempt(async () => {
      setOutput(describe(await native.languages()));
    });
  }

  const idle = !engine && !busy;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.controls}>
        <View style={styles.row}>
          <TextInput
            style={styles.input}
            value={language}
            onChangeText={setLanguage}
            autoCapitalize="none"
            autoCorrect={false}
            editable={idle}
          />
          <Text style={styles.text}>Restart by itself</Text>
          <Switch value={restart} onValueChange={setRestart} disabled={!idle} />
        </View>
        <View style={styles.row}>
          <Button title="Start expo" onPress={() => start("expo")} disabled={!idle} />
          <Button title="Start analyzer" onPress={() => start("analyzer")} disabled={!idle} />
          <Button title="Stop" onPress={end} disabled={!engine || busy} />
        </View>
        <View style={styles.row}>
          <Button title="Analyzer on last recording" onPress={fromFile} disabled={!idle} />
          <Button title="Languages" onPress={showLanguages} disabled={!idle} />
        </View>
        <Text style={styles.status}>
          {engine ? `${engine}: ` : ""}
          {status}
        </Text>
      </View>
      <ScrollView style={styles.scroll}>
        {output ? <Text style={styles.text}>{output}</Text> : null}
        {lines.map((line) => (
          <Text key={`${line.time} ${line.text}`} style={styles.text}>
            [{clock(line.time)}] {line.text}
          </Text>
        ))}
        {partial ? <Text style={styles.partial}>{partial}</Text> : null}
      </ScrollView>
      <ScrollView style={styles.events}>
        {events.map((event, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the list is only shown
          <Text key={index} style={styles.partial}>
            {event}
          </Text>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function Button(props: { title: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      style={({ pressed }) => [styles.button, (pressed || props.disabled) && styles.dim]}
    >
      <Text style={styles.buttonText}>{props.title}</Text>
    </Pressable>
  );
}

function describe({ recognizer, analyzer }: Languages) {
  return [
    `expo-speech-recognition, on the device (${recognizer.filter((l) => l.onDevice).length}):`,
    recognizer
      .filter((l) => l.onDevice)
      .map((l) => l.id)
      .join(", "),
    "",
    `Only over the internet (${recognizer.filter((l) => !l.onDevice).length}):`,
    recognizer
      .filter((l) => !l.onDevice)
      .map((l) => l.id)
      .join(", "),
    "",
    analyzer.available ? "SpeechAnalyzer, supported:" : "SpeechAnalyzer isn't available",
    analyzer.supported?.join(", "),
    "",
    "Downloaded:",
    analyzer.installed?.join(", "),
  ].join("\n");
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PlatformColor("systemBackground") },
  controls: { padding: 12, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: {
    flex: 1,
    padding: 8,
    borderWidth: 1,
    borderRadius: 8,
    borderColor: PlatformColor("separator"),
    color: PlatformColor("label"),
  },
  button: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    backgroundColor: PlatformColor("systemBlue"),
  },
  dim: { opacity: 0.4 },
  buttonText: { color: "white", fontWeight: "600" },
  status: { color: PlatformColor("secondaryLabel") },
  scroll: { flex: 1, paddingHorizontal: 12 },
  events: { maxHeight: 140, paddingHorizontal: 12 },
  text: { color: PlatformColor("label"), fontSize: 16, marginBottom: 6 },
  partial: { color: PlatformColor("secondaryLabel") },
});
