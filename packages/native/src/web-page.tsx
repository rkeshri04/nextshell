import {
  type NativeToWeb,
  PROTOCOL_VERSION,
  parseWebToNative,
  toInjectedScript,
  USER_AGENT_TOKEN,
  type WebToNative,
} from "@nextshell/protocol";
import { type Ref, useImperativeHandle, useRef } from "react";
import { Linking, StyleSheet, useColorScheme } from "react-native";
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from "react-native-webview";
import { isSameSite } from "./config";

/**
 * Turns off zooming through the viewport tag, which WebKit enforces itself. CSS `touch-action` let
 * some pinches through. Next.js can replace the tag, so this watches for changes. Set here, so the
 * site stays zoomable in a normal browser.
 */
const DISABLE_ZOOM = `(() => {
  const limits = ", maximum-scale=1, user-scalable=no";
  const apply = () => {
    for (const tag of document.querySelectorAll('meta[name="viewport"]')) {
      if (!tag.content.endsWith(limits)) tag.content += limits;
    }
  };
  new MutationObserver(apply).observe(document, {
    childList: true,
    subtree: true,
    attributeFilter: ["content"],
  });
  apply();
})();true;`;

export type WebPageHandle = {
  /** Messages sent before the page has hydrated are queued. */
  send(message: NativeToWeb): void;
  goBack(): void;
};

export type PageLocation = { pathname: string; canGoBack: boolean };

type Props = {
  ref?: Ref<WebPageHandle>;
  /** Only the first value is used. Later navigation goes through `send`. */
  initialUrl: string;
  /** Called on every navigation, including in-page ones and swiping back. */
  onLocationChange(location: PageLocation): void;
  onMessage(message: WebToNative): void;
};

export function WebPage({ ref, initialUrl, onLocationChange, onMessage }: Props) {
  const webView = useRef<WebView<object>>(null);
  const source = useRef({ uri: initialUrl }).current;
  const ready = useRef(false);
  const queue = useRef<NativeToWeb[]>([]);
  const backgroundColor = useColorScheme() === "dark" ? "#000" : "#fff";

  const isOwnSite = (url: string) => isSameSite(source.uri, url);

  const inject = (message: NativeToWeb) =>
    webView.current?.injectJavaScript(toInjectedScript(message));

  useImperativeHandle(ref, () => ({
    send(message) {
      if (ready.current) inject(message);
      else queue.current.push(message);
    },
    goBack: () => webView.current?.goBack(),
  }));

  function handleMessage({ nativeEvent }: WebViewMessageEvent) {
    if (!isOwnSite(nativeEvent.url)) return;
    const message = parseWebToNative(nativeEvent.data);
    if (message?.type === "ready") {
      ready.current = true;
      for (const queued of queue.current.splice(0)) inject(queued);
    }
    if (message) onMessage(message);
  }

  function handleNavigation({ url, canGoBack }: WebViewNavigation) {
    if (isOwnSite(url)) onLocationChange({ pathname: new URL(url).pathname, canGoBack });
  }

  /** Other sites open in the system browser, unless they are embedded in the page. */
  function shouldLoad({ url, isTopFrame }: { url: string; isTopFrame: boolean }) {
    if (!isTopFrame || isOwnSite(url) || url === "about:blank") return true;
    Linking.openURL(url).catch(() => console.warn(`No app can open ${url}`));
    return false;
  }

  return (
    <WebView<object>
      ref={webView}
      source={source}
      // `shouldLoad` decides. The whitelist only compares prefixes, so it would let
      // https://shop.example.evil.example through.
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={shouldLoad}
      onNavigationStateChange={handleNavigation}
      onMessage={handleMessage}
      applicationNameForUserAgent={`${USER_AGENT_TOKEN}/${PROTOCOL_VERSION}`}
      allowsBackForwardNavigationGestures
      injectedJavaScriptBeforeContentLoaded={DISABLE_ZOOM}
      setBuiltInZoomControls={false} // Android
      // Lets the page scroll clear of the tab bar without any CSS from the site.
      contentInsetAdjustmentBehavior="automatic"
      // Left unset, react-native-webview passes 0 to iOS and scrolling loses its momentum.
      decelerationRate="normal"
      style={[styles.webView, { backgroundColor }]}
    />
  );
}

const styles = StyleSheet.create({ webView: { flex: 1 } });
