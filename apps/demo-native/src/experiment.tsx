// Milestone 1 only. Compares ways of opening a page:
//   A  one webview, normal in-page navigation
//   B  a new webview for every push
//   C  a preloaded webview, moved into the pushed screen with react-native-teleport
//   P  a preloaded webview inside a screen preloaded by Expo Router
import { type PageHandle, WebPage } from "@nextshell/native";
import type { WebToNative } from "@nextshell/protocol";
import { router } from "expo-router";
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { StyleSheet, View } from "react-native";
import { Portal, PortalProvider } from "react-native-teleport";

export const origin = process.env.EXPO_PUBLIC_WEB_URL ?? "http://localhost:3000";
export const modes = ["A", "B", "C", "P"] as const;
export type Mode = (typeof modes)[number];

/** Milliseconds since the tap. */
export type Trip = {
  mode: Mode;
  path: string;
  spareReady?: boolean;
  received?: number;
  pushStart?: number;
  skeleton?: number;
  content?: number;
  pushEnd?: number;
};

const report = (data: object) =>
  fetch(`${origin}/api/marks`, { method: "POST", body: JSON.stringify(data) }).catch(() => {});

let nextId = 1;

function useExperiment() {
  const [mode, setModeState] = useState<Mode>("C");
  const [pages, setPages] = useState<string[]>([]);
  const [last, setLast] = useState<Trip>();
  const handles = useRef(new Map<string, PageHandle>()).current;
  const spare = useRef<string>(undefined);
  const top = useRef("root");
  const trip = useRef<{ tapAt: number; data: Trip }>(undefined);

  const prepareSpare = useCallback((forMode: Mode) => {
    if (spare.current || forMode === "A" || forMode === "B") return;
    const id = `s${nextId++}`;
    spare.current = id;
    if (forMode === "C") setPages((ids) => [...ids, id]);
    else router.prefetch({ pathname: "/screen/[id]", params: { id, path: "/native-shell" } });
  }, []);

  const setMode = useCallback((next: Mode) => {
    if (router.canDismiss()) router.dismissAll();
    spare.current = undefined;
    trip.current = undefined;
    top.current = "root";
    setPages([]);
    setModeState(next);
  }, []);

  const mark = useCallback(
    (name: "received" | "pushStart" | "skeleton" | "content" | "pushEnd", at = Date.now()) => {
      const current = trip.current;
      if (!current || current.data[name] !== undefined) return;
      current.data[name] = Math.round(at - current.tapAt);
      const { mode, content, pushEnd } = current.data;
      if (content !== undefined && (mode === "A" || pushEnd !== undefined)) {
        trip.current = undefined;
        setLast(current.data);
        report(current.data);
      }
    },
    [],
  );

  const onMessage = useCallback(
    (id: string, message: WebToNative) => {
      switch (message.type) {
        case "ready":
          if (id === "root") prepareSpare(mode);
          break;
        case "intent":
          if (spare.current)
            handles.get(spare.current)?.send({ type: "prefetch", path: message.path });
          break;
        case "mark":
          if (message.name.startsWith("probe")) report({ mode, screen: id, probe: message.name });
          else if (message.name === "tap")
            trip.current = { tapAt: message.at, data: { mode, path: message.path } };
          else if (trip.current?.data.path === message.path)
            mark(message.name as "skeleton" | "content", message.at);
          break;
        case "navigate": {
          if (id !== top.current) return; // A second tap while the first push is under way.
          mark("received");
          const { path, title = "" } = message;
          const preloaded = spare.current;
          spare.current = undefined;
          const screen = preloaded ?? `s${nextId++}`;
          top.current = screen;
          if (preloaded) {
            const handle = handles.get(preloaded);
            if (trip.current) trip.current.data.spareReady = handle?.isReady() ?? false;
            handle?.send({ type: "replace", path });
          }
          const initialPath = preloaded ? "/native-shell" : path;
          router.push({
            pathname: "/screen/[id]",
            params: { id: screen, path: initialPath, title },
          });
        }
      }
    },
    [handles, mark, mode, prepareSpare],
  );

  const page = useCallback(
    (id: string, initialPath: string) => (
      <WebPage
        key={`${mode}-${id}`}
        ref={(handle) => {
          if (handle) handles.set(id, handle);
          return () => {
            handles.delete(id);
          };
        }}
        id={id}
        origin={origin}
        initialPath={initialPath}
        native={mode !== "A"}
        capabilities={mode === "A" ? [] : ["navigate"]}
        onMessage={onMessage}
      />
    ),
    [handles, mode, onMessage],
  );

  /** Taps a link in the list the way a finger would: down, 90 ms, up. */
  const tap = useCallback(
    (path: string) =>
      handles.get("root")?.inject(`(() => {
        const link = document.querySelector('a[href=' + JSON.stringify(${JSON.stringify(path)}) + ']');
        link.dispatchEvent(new TouchEvent("touchstart", { bubbles: true }));
        setTimeout(() => link.click(), 90);
      })();true;`),
    [handles],
  );

  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else handles.get("root")?.inject("history.back();true;");
  }, [handles]);

  // Screens use these in effects, so their identity must not change with every state update.
  const prepare = useCallback(() => prepareSpare(mode), [prepareSpare, mode]);
  const focused = useCallback((id: string) => {
    top.current = id;
  }, []);
  const removed = useCallback((id: string) => {
    setPages((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : ids));
  }, []);

  return useMemo(
    () => ({
      mode,
      setMode,
      pages,
      last,
      page,
      tap,
      back,
      mark,
      prepareSpare: prepare,
      focused,
      removed,
    }),
    [mode, setMode, pages, last, page, tap, back, mark, prepare, focused, removed],
  );
}

const Context = createContext<ReturnType<typeof useExperiment> | null>(null);

export function useShell() {
  const shell = use(Context);
  if (!shell) throw new Error("useShell needs <ExperimentProvider>");
  return shell;
}

export function ExperimentProvider({ children }: { children: ReactNode }) {
  const shell = useExperiment();
  return (
    <Context value={shell}>
      <PortalProvider>
        {/* Spares load here, behind the app. Off-window webviews don't load at all on iOS. */}
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {shell.pages.map((id) => (
            <Portal key={id} hostName={id} style={StyleSheet.absoluteFill}>
              {shell.page(id, "/native-shell")}
            </Portal>
          ))}
        </View>
        {children}
      </PortalProvider>
    </Context>
  );
}

/** Runs each mode five times. Returns when done. */
export function useAutoRun() {
  const shell = useShell();
  const latest = useRef(shell);
  useEffect(() => {
    latest.current = shell;
  });
  return useCallback(async (order: string) => {
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    for (const mode of modes.filter((m) => order.includes(m))) {
      latest.current.setMode(mode);
      await wait(2500);
      for (let i = 0; i < 5; i++) {
        latest.current.tap(`/orders/${1100 - i}`);
        await wait(2000);
        latest.current.back();
        await wait(1000);
      }
    }
  }, []);
}
