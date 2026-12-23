import type { NativeToWeb, WebToNative } from "@nextshell/protocol";
import {
  type Href,
  router,
  SplashScreen,
  Stack,
  ThemeProvider,
  useFocusEffect,
  useNavigation,
} from "expo-router";
import { type ReactNode, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import {
  AppState,
  BackHandler,
  type NativeSyntheticEvent,
  StyleSheet,
  useColorScheme,
  View,
} from "react-native";
import {
  ScreenStack,
  type TabSelectedEvent,
  Tabs,
  type TabsHostNavStateRequest,
} from "react-native-screens";
import { SafeAreaView } from "react-native-screens/experimental";
import { Portal, PortalHost, PortalProvider } from "react-native-teleport";
import { getBackground, type PageBars, resolveRoute, type ShellConfig } from "./config";
import { Dim } from "./dim";
import { ErrorScreen } from "./error-screen";
import { playHaptic } from "./haptics";
import { onLinkedPage } from "./links";
import { PageScreen } from "./page-screen";
import { handlePluginMessage, type ShellPlugin } from "./plugins";
import {
  closePage,
  closeSheets,
  createPage,
  failPage,
  findTabByTopPage,
  hasFullScreenPage,
  isFullScreen,
  killPage,
  loadNearbyPages,
  type Page,
  popToFirstPage,
  pushPage,
  reloadOtherPages,
  resetTabs,
  type Stacks,
  unloadDistantPages,
  updatePage,
} from "./stacks";
import type { TabBarProps } from "./tab-bar";
import { type SiteTheme, useShellTheme } from "./theme";
import { WebPage, type WebPageHandle } from "./web-page";

/** Someone waiting longer than this should see that the app is running. */
const SPLASH_TIMEOUT_MS = 5000;

const NO_PLUGINS: ShellPlugin[] = [];

// Before anything renders. Otherwise the splash screen goes away with the first empty screen.
SplashScreen.preventAutoHideAsync();

type Props = {
  config: ShellConfig;
  /** Native features the site can use with `usePlugin`, made with `definePlugin`. */
  plugins?: ShellPlugin[];
  /**
   * Replaces the native tab bar. Called only while the tab bar should show, so return a component
   * instead of using hooks in it.
   */
  renderTabBar?(props: TabBarProps): ReactNode;
};

export function Shell({ config, plugins = NO_PLUGINS, renderTabBar }: Props) {
  const { tabs, url } = config;
  const [siteTheme, setSiteTheme] = useState<SiteTheme>({ colors: {} });
  const systemBackground = getBackground(config)[useColorScheme() === "dark" ? "dark" : "light"];
  const { theme, edgeColor } = useShellTheme(siteTheme, systemBackground);
  const backgroundColor = theme.colors.background;
  const navigation = useNavigation();
  const webPages = useRef(new Map<number, WebPageHandle>()).current;
  const nextId = useRef(tabs.length);
  const tabUrl = (index: number) => new URL(tabs[index]?.path ?? "/", url).href;

  const [stacks, setStacks] = useState<Stacks>(() =>
    tabs.map(({ title, header = config.header ?? true }, i) => [
      { ...createPage(i, title, i === 0 ? tabUrl(0) : undefined), isHeaderHidden: !header },
    ]),
  );
  /** Always up to date, so a second message in the same moment sees what the first one did. */
  const latest = useRef(stacks);
  const latestTab = useRef(0);

  /** Where a page is now. Behind its cover, a page can still be somewhere else. */
  const placeOf = useCallback(
    (page?: Page) => (page && !page.isCovered && webPages.get(page.id)?.place()) || {},
    [webPages],
  );

  const change = useCallback(
    (update: (stacks: Stacks) => Stacks) => {
      let next = update(latest.current);
      // In the background, iOS would soon kill new webviews again.
      if (AppState.currentState !== "background") next = loadNearbyPages(next, latestTab.current);
      latest.current = unloadDistantPages(next, latestTab.current, placeOf);
      setStacks(latest.current);
    },
    [placeOf],
  );

  /** A webview that has already loaded the site, for the next page to open in. */
  const [spare, setSpareState] = useState<Page>();
  const latestSpare = useRef(spare);
  const setSpare = (page?: Page) => {
    latestSpare.current = page;
    setSpareState(page);
  };

  /** Undefined until the site says so with `<NativeSession>`. Many sites have no accounts. */
  const [isSignedIn, setIsSignedIn] = useState<boolean>();
  const latestIsSignedIn = useRef(isSignedIn);

  /** The native tab bar owns the selection. `baseProvenance` is the last change it reported. */
  const [selection, setSelection] = useState<TabsHostNavStateRequest>({
    selectedScreenKey: tabs[0].path,
    baseProvenance: 0,
  });
  const selectedIndex = tabs.findIndex(({ path }) => path === selection.selectedScreenKey);

  /** Loads the pages of this tab that went away while another one was showing. */
  function showTab(index: number) {
    latestTab.current = index;
    change((all) => all);
  }

  function selectTab(index: number) {
    showTab(index);
    setSelection((last) => ({ ...last, selectedScreenKey: tabs[index]?.path ?? "" }));
  }

  /** Goes back within the page, or closes it. Returns false on a tab's first page. */
  const goBack = useCallback(
    (tab: number) => {
      const stack = latest.current[tab] ?? [];
      const top = stack.at(-1);
      if (!top) return false;
      if (webPages.get(top.id)?.goBack()) return true;
      if (stack.length === 1) return false;
      change((all) => closePage(all, top.id));
      return true;
    },
    [change, webPages],
  );

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener("hardwareBackPress", () =>
        goBack(selectedIndex),
      );
      return () => subscription.remove();
    }, [goBack, selectedIndex]),
  );

  /** Moves a tab's first page to its screen, and loads it if that hasn't happened in advance. */
  function visitTab(index: number, startUrl = tabUrl(index)) {
    const first = latest.current[index]?.[0];
    if (!first || (first.startUrl && !first.isInBackground)) return;
    change((all) =>
      updatePage(all, first.id, {
        startUrl: first.startUrl ?? startUrl,
        isInBackground: false,
        // Nobody saw it fail, so it tries again.
        hasFailed: false,
      }),
    );
  }

  /** One at a time, so the page the user is looking at stays quick. */
  function preloadNextTab() {
    // Signed out, a tab would only load the sign-in page.
    if (latestIsSignedIn.current === false) return;
    const index = latest.current.findIndex(([first]) => !first?.startUrl);
    if (index === -1) return;
    change((all) => updatePage(all, index, { startUrl: tabUrl(index), isInBackground: true }));
  }

  function handleTabSelected({ nativeEvent }: NativeSyntheticEvent<TabSelectedEvent>) {
    const { selectedScreenKey, provenance } = nativeEvent;
    setSelection({ selectedScreenKey, baseProvenance: provenance });
    const index = tabs.findIndex(({ path }) => path === selectedScreenKey);
    visitTab(index);
    showTab(index);
  }

  /** Does what the native tab bar does by itself. */
  function handleCustomTabSelected(index: number) {
    if (index !== selectedIndex) {
      visitTab(index);
      selectTab(index);
    } else if ((latest.current[index]?.length ?? 0) > 1) {
      change((all) => popToFirstPage(all, index));
    } else {
      webPages.get(index)?.send({ type: "scroll", y: 0 });
    }
  }

  /** The spare waits on the first tab's page. A link there opens the tab, so no screen needs it. */
  function prepareSpare() {
    if (latestSpare.current) return;
    setSpare(createPage(nextId.current++, "", tabUrl(0)));
  }

  // A plugin's events go to every page that listens. Each `WebPage` leaves out the others.
  useEffect(() => {
    const stops = plugins.map((plugin) =>
      plugin.connect((event) => {
        // Sleeping pages would get these all at once when they wake up, long out of date.
        if (event.seq === undefined && AppState.currentState === "background") return;
        for (const [id, webPage] of webPages) {
          // The spare would confirm a kept event that no one has seen.
          if (event.seq === undefined || id !== latestSpare.current?.id) webPage.send(event);
        }
      }),
    );
    return () => {
      for (const stop of stops) stop();
    };
  }, [plugins, webPages]);

  // Also hidden as soon as the first page is ready or has failed.
  useEffect(() => {
    const timer = setTimeout(SplashScreen.hide, SPLASH_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  /** Coming back to the app, loads what iOS killed in the meantime. */
  const handleActive = useEffectEvent(() => {
    change((all) => all);
    // Not while the app is still starting, when the first page should load alone.
    if ([...webPages.values()].some((webPage) => webPage.isReady())) prepareSpare();
  });
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") handleActive();
    });
    return () => subscription.remove();
  }, []);

  /** A broken spare isn't replaced right away, because the next one would probably break too. */
  function dropSpare(id: number) {
    if (latestSpare.current?.id !== id) return false;
    setSpare(undefined);
    return true;
  }

  function handleFail(id: number) {
    if (id === 0) SplashScreen.hide();
    if (!dropSpare(id)) change((all) => failPage(all, id, placeOf(findPage(id))));
  }

  function handleKilled(id: number) {
    if (!dropSpare(id)) change((all) => killPage(all, id, placeOf(findPage(id)), Date.now()));
  }

  const findPage = (id: number) => latest.current.flat().find((page) => page.id === id);

  /** Uses the spare if it has loaded. Otherwise a new webview is faster than waiting for it. */
  function openPage(
    tab: number,
    path: string,
    title: string,
    options: PageBars & { isSheet: boolean },
  ) {
    const spare = latestSpare.current;
    const spareWebPage = spare && webPages.get(spare.id);
    if (spare && spareWebPage?.isReady()) {
      spareWebPage.send({ type: "open", path });
      setSpare(undefined);
      change((all) =>
        // Not the spare's address, in case the page has to load again before it has opened.
        pushPage(all, tab, {
          ...createPage(spare.id, title, new URL(path, url).href),
          ...options,
          isCovered: true,
        }),
      );
    } else {
      const page = createPage(nextId.current++, title, new URL(path, url).href);
      change((all) => pushPage(all, tab, { ...page, ...options }));
    }
  }

  /** Pages from before signing in or out could show the wrong account, so none of them stay. */
  function handleSession(id: number, signedIn: boolean) {
    const before = latestIsSignedIn.current;
    if (signedIn === before) return;
    latestIsSignedIn.current = signedIn;
    setIsSignedIn(signedIn);
    // Also when the app opens signed out, because a plugin can have stored something earlier.
    if (!signedIn) for (const plugin of plugins) plugin.signOut();
    if (before === undefined) return;
    setSpare(undefined);
    if (signedIn) {
      change((all) => reloadOtherPages(all, id));
      visitTab(latestTab.current);
      prepareSpare();
    } else {
      if (router.canDismiss()) router.dismissAll();
      change((all) => resetTabs(all, tabUrl(0)));
      selectTab(0);
    }
  }

  function handleMessage(id: number, message: WebToNative) {
    switch (message.type) {
      case "ready": {
        // A page that was reloaded stays covered until it is back where it was.
        const y = findPage(id)?.scrollY;
        if (y !== undefined) webPages.get(id)?.send({ type: "scroll", y });
        if (id === 0) SplashScreen.hide();
        // First the spare, then the other tabs. Later spares wait until a screen has slid in.
        if (id === latestTab.current && !latestSpare.current) prepareSpare();
        else preloadNextTab();
        return;
      }
      case "opened":
        return change((all) => updatePage(all, id, { isCovered: false, scrollY: undefined }));
      case "prefetch": {
        const webPage = latestSpare.current && webPages.get(latestSpare.current.id);
        const { path } = message;
        const { type } = resolveRoute(config, path);
        if (webPage?.isReady() && (type === "push" || type === "sheet")) {
          webPage.send({ type: "prefetch", path });
        }
        return;
      }
      case "navigate":
        return navigate(id, message.path, message.title);
      case "back": {
        const tab = findTabByTopPage(latest.current, id);
        if (tab !== -1) goBack(tab);
        return;
      }
      case "header": {
        const { title, actions } = message;
        return change((all) => updatePage(all, id, { header: { title, actions } }));
      }
      case "session":
        return handleSession(id, message.signedIn);
      case "theme": {
        const { colors, isDark } = message;
        return setSiteTheme((last) =>
          // Every page reports the same colors, and that shouldn't draw everything again.
          JSON.stringify(last) === JSON.stringify({ colors, isDark }) ? last : { colors, isDark },
        );
      }
      case "fullScreen":
        return change((all) => updatePage(all, id, { wantsFullScreen: message.isFullScreen }));
      case "backdrop":
        return change((all) => updatePage(all, id, { backdrop: message.opacity }));
      case "haptic":
        return playHaptic(message.style);
      case "call":
      case "listen":
      case "confirm": {
        // Looked up again for each reply, which can come after the webview has been replaced.
        const reply = (answer: NativeToWeb) => webPages.get(id)?.send(answer);
        return handlePluginMessage(plugins, message, reply, id === latestSpare.current?.id);
      }
      case "broadcast": {
        // The spare too, because it has already loaded a page. Unloaded pages load afresh later.
        for (const [otherId, webPage] of webPages) if (otherId !== id) webPage.send(message);
      }
    }
  }

  function handleDocument(id: number) {
    const page = findPage(id);
    if (page?.wantsFullScreen || page?.backdrop) {
      change((all) => updatePage(all, id, { wantsFullScreen: false, backdrop: 0 }));
    }
  }

  /** Also happens when Next.js fell back to loading the whole page, which never reports `opened`. */
  function handlePainted(id: number) {
    const page = findPage(id);
    if (page?.isCovered && page.scrollY === undefined) {
      change((all) => updatePage(all, id, { isCovered: false }));
    }
  }

  function navigate(fromId: number, path: string, title = "") {
    const tab = findTabByTopPage(latest.current, fromId);
    // Ignores a second tap while the first one is already opening a screen.
    if (tab === -1 || !navigation.isFocused()) return;
    openPath(tab, path, title);
  }

  /** A link into the app from outside, such as a tap on a Live Activity. */
  const handleLinkedPage = useEffectEvent((path: string) => {
    // Signed out, the site would only answer with its sign-in page, which is already showing.
    if (latestIsSignedIn.current === false) return;
    const tab = latestTab.current;
    const top = latest.current[tab]?.at(-1);
    const isShowing = top && webPages.get(top.id)?.place().startUrl === new URL(path, url).href;
    if (!isShowing) openPath(tab, path);
  });
  useEffect(() => onLinkedPage(url, handleLinkedPage), [url]);

  function openPath(tab: number, path: string, title = "") {
    const destination = resolveRoute(config, path);
    if (destination.type === "sheet") {
      return openPage(tab, path, title, { ...getBars(destination), isSheet: true });
    }
    change((all) => closeSheets(all, tab));
    switch (destination.type) {
      case "push":
        return openPage(tab, path, title, { ...getBars(destination), isSheet: false });
      case "native":
        return router.push(path as Href);
      case "tab":
        return openTab(destination.index, path);
    }
  }

  /** Switches to a tab's first page, which keeps its scroll position if it is already on `path`. */
  function openTab(index: number, path: string) {
    const target = new URL(path, url).href;
    visitTab(index, target);
    const first = webPages.get(index);
    if (first && first.place().startUrl !== target) first.send({ type: "open", path });
    // Without a webview, it loads the right address when it gets one.
    const page = findPage(index);
    if (page?.isUnloaded && page.startUrl !== target) {
      change((all) => updatePage(all, index, { startUrl: target, scrollY: undefined }));
    }
    change((all) => popToFirstPage(all, index));
    selectTab(index);
  }

  const isFirstPage = (page: Page) => page.id < tabs.length;

  const renderWebPage = (page: Page) =>
    page.startUrl &&
    !page.isUnloaded && (
      <WebPage
        key={page.loads}
        ref={(handle) => {
          if (handle) webPages.set(page.id, handle);
          return () => {
            webPages.delete(page.id);
          };
        }}
        initialUrl={page.startUrl}
        pluginNames={plugins.map(({ name }) => name)}
        backgroundColor={backgroundColor}
        isCovered={page.isCovered}
        isClosable={!isFirstPage(page) && page !== spare}
        onMessage={(message) => handleMessage(page.id, message)}
        onDocument={() => handleDocument(page.id)}
        onPainted={() => handlePainted(page.id)}
        onFail={() => handleFail(page.id)}
        onKilled={() => handleKilled(page.id)}
      />
    );

  function renderScreenContent(page: Page, isTop: boolean) {
    if (page.hasFailed) {
      const retry = () => change((all) => updatePage(all, page.id, { hasFailed: false }));
      const close = () => change((all) => closePage(all, page.id));
      const needsBackButton = !isFirstPage(page) && (page.isHeaderHidden || isFullScreen(page));
      return <ErrorScreen onRetry={retry} onBack={needsBackButton ? close : undefined} />;
    }
    // A page that loads in another tab or below another page stays behind the tabs until it is
    // ready, because its screen is outside the window and nothing would load there.
    const isInScreen = !page.isInBackground && (isTop || !page.isCovered);
    return isInScreen && <PortalHost name={String(page.id)} style={styles.fill} />;
  }

  // Only the site's color, because the system's own bar looks better than a plain one.
  const { bar, background } = siteTheme.colors;
  const barColor = bar ?? background;
  const barAppearance = barColor ? { tabBarBackgroundColor: barColor } : undefined;
  const isTabFullScreen = hasFullScreenPage(stacks[selectedIndex] ?? []);
  const isTabBarHidden = isSignedIn === false || isTabFullScreen;

  const backdrop = stacks[selectedIndex]?.at(-1)?.backdrop ?? 0;
  // Dark text would be hard to read on a darkened status bar.
  const hasLightStatusBar = theme.dark || backdrop > 0.3;

  const pages = stacks.flat();
  // In the order they were created, so a webview keeps its place when it becomes a screen.
  const portals = (spare ? [...pages, spare] : pages).sort((a, b) => a.id - b.id);

  return (
    <ThemeProvider value={theme}>
      <PortalProvider>
        {/* Each page has its own header. */}
        <Stack.Screen
          options={{ headerShown: false, statusBarStyle: hasLightStatusBar ? "light" : "dark" }}
        />
        {/* Webviews load here, behind the tabs. Outside the window they wouldn't load on iOS. Once a
          screen has a host with a page's ID, the live webview moves there. */}
        <SafeAreaView
          // Below the status bar, as in a screen. Otherwise the page would shift when it moves.
          edges={{ top: true }}
          style={StyleSheet.absoluteFill}
          aria-hidden
        >
          <View style={styles.fill}>
            {portals.map((page) => (
              <Portal key={page.id} hostName={String(page.id)} style={StyleSheet.absoluteFill}>
                {renderWebPage(page)}
              </Portal>
            ))}
          </View>
        </SafeAreaView>
        <View style={styles.fill}>
          <Tabs.Host
            navStateRequest={selection}
            // Without this, a late update from here could undo a tab the user has just tapped.
            rejectStaleNavStateUpdates
            tabBarHidden={isTabBarHidden || renderTabBar !== undefined}
            ios={{ tabBarTintColor: siteTheme.colors.tint }}
            onTabSelected={handleTabSelected}
          >
            {tabs.map(({ title, path, icon }, index) => (
              <Tabs.Screen
                key={path}
                screenKey={path}
                title={title}
                ios={{
                  icon: { type: "sfSymbol", name: icon },
                  // Before iOS 26. Since then the bar is see-through and shows the color behind it. Its
                  // light or dark style stays the phone's, because setting it could reach the webviews,
                  // and then the site would see the wrong `prefers-color-scheme`.
                  standardAppearance: barAppearance,
                  scrollEdgeAppearance: barAppearance,
                }}
                android={{ standardAppearance: barAppearance }}
              >
                {/* Pages end above the tab bar. If they went on behind it, iOS would only add space to
                those that scroll, and the bar would cover the end of a page that fills the screen. */}
                <View
                  style={[
                    styles.fill,
                    { backgroundColor: isTabBarHidden ? backgroundColor : edgeColor },
                  ]}
                >
                  {/* Only shows in the space below the page. */}
                  <Dim opacity={backdrop} />
                  <SafeAreaView edges={{ bottom: true }}>
                    <ScreenStack style={styles.fill} nativeContainerStyle={{ backgroundColor }}>
                      {stacks[index]?.map((page, depth, stack) => (
                        <PageScreen
                          key={page.id}
                          page={page}
                          backgroundColor={backgroundColor}
                          edgeColor={edgeColor}
                          onAction={(label) =>
                            webPages.get(page.id)?.send({ type: "action", label })
                          }
                          onAppear={depth > 0 ? prepareSpare : undefined}
                          onClose={(count) => change((all) => closePage(all, page.id, count))}
                        >
                          {renderScreenContent(page, depth === stack.length - 1)}
                        </PageScreen>
                      ))}
                    </ScreenStack>
                  </SafeAreaView>
                </View>
              </Tabs.Screen>
            ))}
          </Tabs.Host>
        </View>
        {!isTabBarHidden && renderTabBar && (
          <View aria-hidden={backdrop > 0}>
            {renderTabBar({ tabs, selectedIndex, onSelect: handleCustomTabSelected })}
            <Dim opacity={backdrop} />
          </View>
        )}
      </PortalProvider>
    </ThemeProvider>
  );
}

const getBars = ({ isHeaderHidden, isFullScreen }: PageBars): PageBars => ({
  isHeaderHidden,
  isFullScreen,
});

const styles = StyleSheet.create({ fill: { flex: 1 } });
