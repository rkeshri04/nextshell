import {
  type NativeToWeb,
  PROTOCOL_VERSION,
  parseWebToNative,
  toInjectedScript,
  USER_AGENT_TOKEN,
  type WebToNative,
} from "@nextshell/protocol";
import { type Ref, useImperativeHandle, useRef } from "react";
import { Linking, StyleSheet, useColorScheme, View } from "react-native";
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

/**
 * Native apps don't let you select their text, except where you type. `:where` keeps these rules weak,
 * so a site can allow it again with its own `user-select: text`. An adopted style sheet leaves the
 * page's HTML alone, which React checks while hydrating.
 */
const DISABLE_TEXT_SELECTION = `(() => {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(\`
    :where(html) { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    :where(input, textarea, [contenteditable]:not([contenteditable="false"])) {
      -webkit-user-select: text; user-select: text; -webkit-touch-callout: default;
    }
  \`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
})();true;`;

export type WebPageHandle = {
  /** Messages sent before the page has hydrated are queued. */
  send(message: NativeToWeb): void;
  isReady(): boolean;
  /** Goes back within the page, such as after a query change. Returns false if it can't. */
  goBack(): boolean;
  /** The address the page is on now. */
  url(): string;
};

type Props = {
  ref?: Ref<WebPageHandle>;
  /** Only the first value is used. Later navigation goes through `send`. */
  initialUrl: string;
  /** Hides the page behind a plain background. */
  isCovered?: boolean;
  onMessage(message: WebToNative): void;
};

export function WebPage({ ref, initialUrl, isCovered, onMessage }: Props) {
  const webView = useRef<WebView<object>>(null);
  const source = useRef({ uri: initialUrl }).current;
  const ready = useRef(false);
  const queue = useRef<NativeToWeb[]>([]);
  const location = useRef({ url: initialUrl, canGoBack: false });
  const backgroundColor = useColorScheme() === "dark" ? "#000" : "#fff";

  const isOwnSite = (url: string) => isSameSite(source.uri, url);

  const inject = (message: NativeToWeb) =>
    webView.current?.injectJavaScript(toInjectedScript(message));

  useImperativeHandle(ref, () => ({
    send(message) {
      if (ready.current) inject(message);
      else queue.current.push(message);
    },
    isReady: () => ready.current,
    goBack() {
      const { canGoBack } = location.current;
      if (canGoBack) webView.current?.goBack();
      return canGoBack;
    },
    url: () => location.current.url,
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
    if (isOwnSite(url)) location.current = { url, canGoBack };
  }

  /** Other sites open in the system browser, unless they are embedded in the page. */
  function shouldLoad({ url, isTopFrame }: { url: string; isTopFrame: boolean }) {
    if (!isTopFrame || isOwnSite(url) || url === "about:blank") return true;
    Linking.openURL(url).catch(() => console.warn(`No app can open ${url}`));
    return false;
  }

  return (
    <View style={styles.fill}>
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
        injectedJavaScriptBeforeContentLoaded={DISABLE_ZOOM + DISABLE_TEXT_SELECTION}
        setBuiltInZoomControls={false} // Android
        // Lets the page scroll clear of the tab bar without any CSS from the site.
        contentInsetAdjustmentBehavior="automatic"
        // Left unset, react-native-webview passes 0 to iOS and scrolling loses its momentum.
        decelerationRate="normal"
        style={[styles.fill, { backgroundColor }]}
      />
      {isCovered && <View style={[StyleSheet.absoluteFill, { backgroundColor }]} />}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
