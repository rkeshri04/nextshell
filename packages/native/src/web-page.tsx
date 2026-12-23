import {
  type NativeToWeb,
  PLUGINS_TOKEN,
  PROTOCOL_VERSION,
  parseWebToNative,
  toInjectedScript,
  USER_AGENT_TOKEN,
  type WebToNative,
} from "@nextshell/protocol";
import { type Ref, useEffect, useEffectEvent, useImperativeHandle, useRef, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from "react-native-webview";
import { isSameSite } from "./config";
import { Skeleton } from "./skeleton";
import type { Place } from "./stacks";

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

/** Sent by the script below as soon as a new document starts, before any of it shows. */
const DOCUMENT_STARTED = "nextshell:document-started";
const REPORT_DOCUMENT = `window.ReactNativeWebView.postMessage("${DOCUMENT_STARTED}");true;`;

/** Sent once the document's first text or image is on the screen. */
const DOCUMENT_PAINTED = "nextshell:document-painted";
/** A page without any text or image never reports a paint, so it counts as painted after a while. */
const REPORT_PAINT = `(() => {
  let isReported = false;
  const report = () => {
    if (isReported) return;
    isReported = true;
    window.ReactNativeWebView.postMessage("${DOCUMENT_PAINTED}");
  };
  new PerformanceObserver((list) => {
    if (list.getEntriesByName("first-contentful-paint").length > 0) report();
  }).observe({ type: "paint", buffered: true });
  addEventListener("load", () => setTimeout(report, 1000));
})();true;`;

/** Most pages open sooner, and a skeleton that only flashes makes them feel slower. */
const SKELETON_DELAY_MS = 100;
const TIMEOUT_MS = 30_000;
/** How long a server error gets to show the site's own error page, which has to hydrate first. */
const ERROR_PAGE_MS = 1000;

export type WebPageHandle = {
  /** Messages sent before the page has hydrated are queued. */
  send(message: NativeToWeb): void;
  /** The page has painted and can receive messages. */
  isReady(): boolean;
  /** Goes back within the page, such as after a query change. Returns false if it can't. */
  goBack(): boolean;
  /** The address the page is on now, and how far it is scrolled. */
  place(): Required<Place>;
};

type Props = {
  ref?: Ref<WebPageHandle>;
  /** The names of the app's plugins, so the page knows them before it first draws. */
  pluginNames: string[];
  /** Only the first value is used. Later navigation goes through `send`. */
  initialUrl: string;
  backgroundColor: string;
  /** Hides the page behind a skeleton. */
  isCovered?: boolean;
  /** Whether the page's screen can close. The page can also go back within itself. */
  isClosable: boolean;
  onMessage(message: WebToNative): void;
  /** A new document replaced the last one, and with it everything that one asked for. */
  onDocument(): void;
  /** A new document has painted, so whatever covered the last one is out of date. */
  onPainted(): void;
  /** The page couldn't load, or took too long. */
  onFail(): void;
  /** The system ended the webview's process, usually to free memory. */
  onKilled(): void;
};

const userAgentName = (pluginNames: string[]) => {
  const shell = `${USER_AGENT_TOKEN}/${PROTOCOL_VERSION}`;
  return pluginNames.length > 0 ? `${shell} ${PLUGINS_TOKEN}/${pluginNames.join(",")}` : shell;
};

export function WebPage({
  ref,
  pluginNames,
  initialUrl,
  backgroundColor,
  isCovered = false,
  isClosable,
  onMessage,
  onDocument,
  onPainted,
  onFail,
  onKilled,
}: Props) {
  const webView = useRef<WebView<object>>(null);
  const source = useRef({ uri: initialUrl }).current;
  const ready = useRef(false);
  const painted = useRef(false);
  const queue = useRef<NativeToWeb[]>([]);
  /** Plugin messages have to carry this. A frame inside the page can't read it. */
  const key = useRef(Math.random().toString(36).slice(2)).current;
  /** The plugin events the document has asked for, so others aren't sent to it. */
  const listening = useRef(new Set<string>()).current;
  const location = useRef({ url: initialUrl, canGoBack: false });
  const [hasHistory, setHasHistory] = useState(false);
  const canGoBack = isClosable || hasHistory;
  const scrollY = useRef(0);
  const errorPageTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Outside the window a webview waits before it starts to load, and that shouldn't count.
  const [firstLoad, setFirstLoad] = useState<"waiting" | "loading" | "done">("waiting");
  const [hasSkeleton, setHasSkeleton] = useState(false);
  const [hasServerError, setHasServerError] = useState(false);
  const isBlank = isCovered || firstLoad === "loading" || hasServerError;

  const isOwnSite = (url: string) => isSameSite(source.uri, url);

  const inject = (message: NativeToWeb) =>
    webView.current?.injectJavaScript(toInjectedScript(message));

  useImperativeHandle(ref, () => ({
    send(message) {
      if (message.type === "event" && !listening.has(`${message.plugin}/${message.event}`)) return;
      if (ready.current) inject(message);
      else queue.current.push(message);
    },
    isReady: () => ready.current && painted.current,
    goBack() {
      const { canGoBack } = location.current;
      if (canGoBack) webView.current?.goBack();
      return canGoBack;
    },
    place: () => ({ startUrl: location.current.url, scrollY: scrollY.current }),
  }));

  // For `<NativeBackButton>`. A page that isn't ready is told once it is.
  useEffect(() => {
    if (!ready.current) return;
    webView.current?.injectJavaScript(toInjectedScript({ type: "screen", canGoBack }));
  }, [canGoBack]);

  const handleTimeout = useEffectEvent(onFail);
  useEffect(() => {
    if (!isBlank) return;
    const skeleton = setTimeout(() => setHasSkeleton(true), SKELETON_DELAY_MS);
    const timeout = setTimeout(handleTimeout, TIMEOUT_MS);
    return () => {
      clearTimeout(skeleton);
      clearTimeout(timeout);
      setHasSkeleton(false);
    };
  }, [isBlank]);

  useEffect(() => () => clearTimeout(errorPageTimer.current), []);

  function handleMessage({ nativeEvent }: WebViewMessageEvent) {
    if (!isOwnSite(nativeEvent.url)) return;
    if (nativeEvent.data === DOCUMENT_STARTED) {
      ready.current = false;
      painted.current = false;
      scrollY.current = 0;
      listening.clear();
      onDocument();
      return;
    }
    if (nativeEvent.data === DOCUMENT_PAINTED) {
      painted.current = true;
      setFirstLoad("done");
      onPainted();
      return;
    }
    const message = parseWebToNative(nativeEvent.data);
    // The address alone lets through a sandboxed frame that was loaded from the site.
    if (message && "key" in message && message.key !== key) return;
    if (message?.type === "listen") listening.add(`${message.plugin}/${message.event}`);
    if (message?.type === "scroll") scrollY.current = message.y;
    if (message?.type === "ready") {
      clearTimeout(errorPageTimer.current);
      setHasServerError(false);
      ready.current = true;
      inject({ type: "screen", canGoBack });
      for (const queued of queue.current.splice(0)) inject(queued);
    }
    if (message) onMessage(message);
  }

  function handleNavigation({ url, canGoBack }: WebViewNavigation) {
    if (!isOwnSite(url)) return;
    location.current = { url, canGoBack };
    setHasHistory(canGoBack);
  }

  /** Below 500, such as for a missing page, the site's answer is worth showing. */
  function handleHttpError(statusCode: number) {
    if (statusCode < 500) return;
    setHasServerError(true);
    clearTimeout(errorPageTimer.current);
    errorPageTimer.current = setTimeout(onFail, ERROR_PAGE_MS);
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
        onLoadStart={() => setFirstLoad((state) => (state === "waiting" ? "loading" : state))}
        onError={onFail}
        onHttpError={({ nativeEvent }) => handleHttpError(nativeEvent.statusCode)}
        renderError={() => <View />}
        onContentProcessDidTerminate={onKilled}
        onRenderProcessGone={onKilled} // Android
        applicationNameForUserAgent={userAgentName(pluginNames)}
        injectedJavaScriptBeforeContentLoaded={
          // Only in the page itself, not in its frames.
          `window.nextshellKey="${key}";` +
          REPORT_DOCUMENT +
          REPORT_PAINT +
          DISABLE_ZOOM +
          DISABLE_TEXT_SELECTION
        }
        setBuiltInZoomControls={false} // Android
        // Lets a page in a sheet scroll clear of the home indicator without any CSS from the site.
        contentInsetAdjustmentBehavior="automatic"
        // Native apps have no bar with arrows and a ✓ above the keyboard. `NativeProvider` closes the
        // keyboard instead, on a tap outside the field or a drag down.
        hideKeyboardAccessoryView
        // Left unset, react-native-webview passes 0 to iOS and scrolling loses its momentum.
        decelerationRate="normal"
        style={[styles.fill, { backgroundColor }]}
      />
      {isBlank && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor }]}>
          {hasSkeleton && <Skeleton />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
