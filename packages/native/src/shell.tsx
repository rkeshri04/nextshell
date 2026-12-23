import type { WebToNative } from "@nextshell/protocol";
import { type Href, router, Stack, useFocusEffect, useNavigation, useTheme } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { BackHandler, type NativeSyntheticEvent, Platform, StyleSheet, View } from "react-native";
import {
  ScreenStack,
  type TabSelectedEvent,
  Tabs,
  type TabsHostNavStateRequest,
} from "react-native-screens";
import { SafeAreaView } from "react-native-screens/experimental";
import { Portal, PortalHost, PortalProvider } from "react-native-teleport";
import { resolveRoute, type ShellConfig } from "./config";
import { PageScreen } from "./page-screen";
import {
  closePage,
  createPage,
  findTabByTopPage,
  type Page,
  popToFirstPage,
  pushPage,
  type Stacks,
  updatePage,
} from "./stacks";
import { WebPage, type WebPageHandle } from "./web-page";

export function Shell({ config }: { config: ShellConfig }) {
  const { tabs, url } = config;
  const { colors } = useTheme();
  const navigation = useNavigation();
  const webPages = useRef(new Map<number, WebPageHandle>()).current;
  const nextId = useRef(tabs.length);

  const [stacks, setStacks] = useState<Stacks>(() =>
    tabs.map(({ path, title }, i) => [
      createPage(i, title, i === 0 ? new URL(path, url).href : undefined),
    ]),
  );
  /** Always up to date, so a second message in the same moment sees what the first one did. */
  const latest = useRef(stacks);
  const change = useCallback((update: (stacks: Stacks) => Stacks) => {
    latest.current = update(latest.current);
    setStacks(latest.current);
  }, []);

  /** A webview that has already loaded the site, for the next page to open in. */
  const [spare, setSpareState] = useState<Page>();
  const latestSpare = useRef(spare);
  const setSpare = (page?: Page) => {
    latestSpare.current = page;
    setSpareState(page);
  };

  /** The native tab bar owns the selection. `baseProvenance` is the last change it reported. */
  const [selection, setSelection] = useState<TabsHostNavStateRequest>({
    selectedScreenKey: tabs[0].path,
    baseProvenance: 0,
  });
  const selectedIndex = tabs.findIndex(({ path }) => path === selection.selectedScreenKey);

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

  /** Loads a tab's first page, unless it has been loaded before. */
  function visitTab(index: number, startUrl: string) {
    const first = latest.current[index]?.[0];
    if (first && !first.startUrl) change((all) => updatePage(all, first.id, { startUrl }));
  }

  function handleTabSelected({ nativeEvent }: NativeSyntheticEvent<TabSelectedEvent>) {
    const { selectedScreenKey, provenance } = nativeEvent;
    setSelection({ selectedScreenKey, baseProvenance: provenance });
    const index = tabs.findIndex(({ path }) => path === selectedScreenKey);
    visitTab(index, new URL(selectedScreenKey, url).href);
  }

  /** The spare waits on the first tab's page. A link there opens the tab, so no screen needs it. */
  function prepareSpare() {
    if (latestSpare.current) return;
    setSpare(createPage(nextId.current++, "", new URL(tabs[0].path, url).href));
  }

  /** Uses the spare if it has loaded. Otherwise a new webview is faster than waiting for it. */
  function openPage(tab: number, path: string, title: string) {
    const spare = latestSpare.current;
    const spareWebPage = spare && webPages.get(spare.id);
    if (spare && spareWebPage?.isReady()) {
      spareWebPage.send({ type: "open", path });
      setSpare(undefined);
      change((all) =>
        pushPage(all, tab, { ...createPage(spare.id, title, spare.startUrl), isCovered: true }),
      );
    } else {
      const page = createPage(nextId.current++, title, new URL(path, url).href);
      change((all) => pushPage(all, tab, page));
    }
  }

  function handleMessage(id: number, message: WebToNative) {
    switch (message.type) {
      case "ready":
        // Also sent when Next.js fell back to loading the whole page.
        change((all) => updatePage(all, id, { isCovered: false }));
        // Later spares wait until a screen has finished sliding in.
        if (id < tabs.length) prepareSpare();
        return;
      case "opened":
        return change((all) => updatePage(all, id, { isCovered: false }));
      case "prefetch": {
        const webPage = latestSpare.current && webPages.get(latestSpare.current.id);
        const { path } = message;
        if (webPage?.isReady() && resolveRoute(config, path).type === "push") {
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
        change((all) => updatePage(all, id, { header: { title, actions } }));
      }
    }
  }

  function navigate(fromId: number, path: string, title = "") {
    const tab = findTabByTopPage(latest.current, fromId);
    // Ignores a second tap while the first one is already opening a screen.
    if (tab === -1 || !navigation.isFocused()) return;
    const destination = resolveRoute(config, path);
    switch (destination.type) {
      case "push":
        return openPage(tab, path, title);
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
    if (first && first.url() !== target) first.send({ type: "open", path });
    change((all) => popToFirstPage(all, index));
    setSelection((last) => ({ ...last, selectedScreenKey: tabs[index]?.path ?? "" }));
  }

  const renderWebPage = (page: Page) =>
    page.startUrl && (
      <WebPage
        ref={(handle) => {
          if (handle) webPages.set(page.id, handle);
          return () => {
            webPages.delete(page.id);
          };
        }}
        initialUrl={page.startUrl}
        isCovered={page.isCovered}
        onMessage={(message) => handleMessage(page.id, message)}
      />
    );

  const openedPages = stacks.flatMap((stack) => stack.slice(1));
  // In the order they were created, so a webview keeps its place when it becomes a screen.
  const portals = (spare ? [...openedPages, spare] : openedPages).sort((a, b) => a.id - b.id);

  return (
    <PortalProvider>
      {/* Each page has its own header. */}
      <Stack.Screen options={{ headerShown: false }} />
      {/* The spare loads here, behind the tabs. Outside the window it wouldn't load on iOS. Once a
          screen has a host with its ID, the live webview moves there. */}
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
        onTabSelected={handleTabSelected}
      >
        {tabs.map(({ title, path, icon }, index) => (
          <Tabs.Screen
            key={path}
            screenKey={path}
            title={title}
            ios={{ icon: { type: "sfSymbol", name: icon } }}
          >
            {/* On iOS the page scrolls behind the tab bar and the webview adds the space itself. */}
            <SafeAreaView edges={{ bottom: Platform.OS === "android" }}>
              <ScreenStack
                style={styles.fill}
                nativeContainerStyle={{ backgroundColor: colors.background }}
              >
                {stacks[index]?.map((page, depth) => (
                  <PageScreen
                    key={page.id}
                    page={page}
                    onAction={(label) => webPages.get(page.id)?.send({ type: "action", label })}
                    onAppear={depth > 0 ? prepareSpare : undefined}
                    onClose={(count) => change((all) => closePage(all, page.id, count))}
                  >
                    {depth === 0 ? (
                      renderWebPage(page)
                    ) : (
                      <PortalHost name={String(page.id)} style={styles.fill} />
                    )}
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
