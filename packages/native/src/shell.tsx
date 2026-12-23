import type { WebToNative } from "@nextshell/protocol";
import { type Href, router, SplashScreen, Stack, useFocusEffect, useNavigation } from "expo-router";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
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
import { getBackground, resolveRoute, type ShellConfig } from "./config";
import { ErrorScreen } from "./error-screen";
import { playHaptic } from "./haptics";
import { PageScreen } from "./page-screen";
import {
  closePage,
  closeSheets,
  createPage,
  failPage,
  findTabByTopPage,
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
import { WebPage, type WebPageHandle } from "./web-page";

/** Someone waiting longer than this should see that the app is running. */
const SPLASH_TIMEOUT_MS = 5000;

// Before anything renders. Otherwise the splash screen goes away with the first empty screen.
SplashScreen.preventAutoHideAsync();

export function Shell({ config }: { config: ShellConfig }) {
  const { tabs, url } = config;
  const backgroundColor = getBackground(config)[useColorScheme() === "dark" ? "dark" : "light"];
  const navigation = useNavigation();
  const webPages = useRef(new Map<number, WebPageHandle>()).current;
  const nextId = useRef(tabs.length);
  const tabUrl = (index: number) => new URL(tabs[index]?.path ?? "/", url).href;

  const [stacks, setStacks] = useState<Stacks>(() =>
    tabs.map(({ path, title }, i) => [
      createPage(i, title, i === 0 ? new URL(path, url).href : undefined),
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

  /** The spare waits on the first tab's page. A link there opens the tab, so no screen needs it. */
  function prepareSpare() {
    if (latestSpare.current) return;
    setSpare(createPage(nextId.current++, "", tabUrl(0)));
  }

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
  function openPage(tab: number, path: string, title: string, isSheet: boolean) {
    const spare = latestSpare.current;
    const spareWebPage = spare && webPages.get(spare.id);
    if (spare && spareWebPage?.isReady()) {
      spareWebPage.send({ type: "open", path });
      setSpare(undefined);
      change((all) =>
        // Not the spare's address, in case the page has to load again before it has opened.
        pushPage(all, tab, {
          ...createPage(spare.id, title, new URL(path, url).href),
          isCovered: true,
          isSheet,
        }),
      );
    } else {
      const page = createPage(nextId.current++, title, new URL(path, url).href);
      change((all) => pushPage(all, tab, { ...page, isSheet }));
    }
  }

  /** Pages from before signing in or out could show the wrong account, so none of them stay. */
  function handleSession(id: number, signedIn: boolean) {
    const before = latestIsSignedIn.current;
    if (signedIn === before) return;
    latestIsSignedIn.current = signedIn;
    setIsSignedIn(signedIn);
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
      case "haptic":
        return playHaptic(message.style);
      case "broadcast": {
        // The spare too, because it has already loaded a page. Unloaded pages load afresh later.
        for (const [otherId, webPage] of webPages) if (otherId !== id) webPage.send(message);
      }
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
    const destination = resolveRoute(config, path);
    if (destination.type === "sheet") return openPage(tab, path, title, true);
    change((all) => closeSheets(all, tab));
    switch (destination.type) {
      case "push":
        return openPage(tab, path, title, false);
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
        backgroundColor={backgroundColor}
        isCovered={page.isCovered}
        onMessage={(message) => handleMessage(page.id, message)}
        onPainted={() => handlePainted(page.id)}
        onFail={() => handleFail(page.id)}
        onKilled={() => handleKilled(page.id)}
      />
    );

  function renderScreenContent(page: Page, isTop: boolean) {
    if (page.hasFailed) {
      const retry = () => change((all) => updatePage(all, page.id, { hasFailed: false }));
      return <ErrorScreen onRetry={retry} />;
    }
    // A page that loads in another tab or below another page stays behind the tabs until it is
    // ready, because its screen is outside the window and nothing would load there.
    const isInScreen = !page.isInBackground && (isTop || !page.isCovered);
    return isInScreen && <PortalHost name={String(page.id)} style={styles.fill} />;
  }

  const pages = stacks.flat();
  // In the order they were created, so a webview keeps its place when it becomes a screen.
  const portals = (spare ? [...pages, spare] : pages).sort((a, b) => a.id - b.id);

  return (
    <PortalProvider>
      {/* Each page has its own header. */}
      <Stack.Screen options={{ headerShown: false }} />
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
      <Tabs.Host
        navStateRequest={selection}
        // Without this, a late update from here could undo a tab the user has just tapped.
        rejectStaleNavStateUpdates
        tabBarHidden={isSignedIn === false}
        onTabSelected={handleTabSelected}
      >
        {tabs.map(({ title, path, icon }, index) => (
          <Tabs.Screen
            key={path}
            screenKey={path}
            title={title}
            ios={{ icon: { type: "sfSymbol", name: icon } }}
          >
            {/* Pages end above the tab bar. If they went on behind it, iOS would only add space to
                those that scroll, and the bar would cover the end of a page that fills the screen. */}
            <SafeAreaView edges={{ bottom: true }} style={{ backgroundColor }}>
              <ScreenStack style={styles.fill} nativeContainerStyle={{ backgroundColor }}>
                {stacks[index]?.map((page, depth, stack) => (
                  <PageScreen
                    key={page.id}
                    page={page}
                    backgroundColor={backgroundColor}
                    onAction={(label) => webPages.get(page.id)?.send({ type: "action", label })}
                    onAppear={depth > 0 ? prepareSpare : undefined}
                    onClose={(count) => change((all) => closePage(all, page.id, count))}
                  >
                    {renderScreenContent(page, depth === stack.length - 1)}
                  </PageScreen>
                ))}
              </ScreenStack>
            </SafeAreaView>
          </Tabs.Screen>
        ))}
      </Tabs.Host>
    </PortalProvider>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
