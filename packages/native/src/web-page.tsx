import {
  type NativeToWeb,
  PROTOCOL_VERSION,
  parseWebToNative,
  toInjectedScript,
  USER_AGENT_TOKEN,
  type WebToNative,
} from "@nextshell/protocol";
import { type Ref, useImperativeHandle, useRef } from "react";
import { Platform, StyleSheet, useColorScheme } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

export type PageHandle = {
  /** Messages sent before the page has hydrated are queued. */
  send(message: NativeToWeb): void;
  isReady(): boolean;
  /** For debugging. Only pass constant or JSON-escaped scripts. */
  inject(script: string): void;
};

type Props = {
  ref?: Ref<PageHandle>;
  id: string;
  origin: string;
  /** Only the first value is used. Later navigation goes through `send`. */
  initialPath: string;
  capabilities: string[];
  /** False makes this a plain website wrapper: no native mode, and the webview's own back gesture. */
  native?: boolean;
  onMessage(id: string, message: WebToNative): void;
};

export function WebPage({
  ref,
  id,
  origin,
  initialPath,
  capabilities,
  native = true,
  onMessage,
}: Props) {
  const webView = useRef<WebView<object>>(null);
  const source = useRef({ uri: origin + initialPath }).current;
  const ready = useRef(false);
  const queue = useRef<NativeToWeb[]>([]);
  const backgroundColor = useColorScheme() === "dark" ? "#000" : "#fff";

  const inject = (message: NativeToWeb) =>
    webView.current?.injectJavaScript(toInjectedScript(message));

  useImperativeHandle(ref, () => ({
    send(message) {
      if (ready.current) inject(message);
      else queue.current.push(message);
    },
    isReady: () => ready.current,
    inject: (script) => webView.current?.injectJavaScript(script),
  }));

  function handleMessage({ nativeEvent }: WebViewMessageEvent) {
    if (!URL.canParse(nativeEvent.url) || new URL(nativeEvent.url).origin !== origin) return;
    const message = parseWebToNative(nativeEvent.data);
    if (!message) return;
    if (message.type === "ready") {
      inject({
        type: "init",
        protocol: PROTOCOL_VERSION,
        platform: Platform.OS === "android" ? "android" : "ios",
        screenId: id,
        capabilities,
      });
      ready.current = true;
      for (const queued of queue.current.splice(0)) inject(queued);
    }
    onMessage(id, message);
  }

  return (
    <WebView<object>
      ref={webView}
      source={source}
      originWhitelist={[origin]}
      onMessage={handleMessage}
      applicationNameForUserAgent={native ? `${USER_AGENT_TOKEN}/${PROTOCOL_VERSION}` : undefined}
      allowsBackForwardNavigationGestures={!native}
      contentInsetAdjustmentBehavior="never"
      // Left unset, react-native-webview passes 0 to iOS and scrolling loses its momentum.
      decelerationRate="normal"
      style={[styles.webView, { backgroundColor }]}
    />
  );
}

const styles = StyleSheet.create({ webView: { flex: 1 } });
