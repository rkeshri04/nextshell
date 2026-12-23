import type { WebToNative } from "@nextshell/protocol";
import { type Href, router, Stack, useFocusEffect, useNavigation, useTheme } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { BackHandler, type NativeSyntheticEvent, Platform } from "react-native";
import {
  ScreenStack,
  type TabSelectedEvent,
  Tabs,
  type TabsHostNavStateRequest,
} from "react-native-screens";
import { SafeAreaView } from "react-native-screens/experimental";
import { resolveRoute, type ShellConfig } from "./config";
import { PageScreen } from "./page-screen";
import {
  closePage,
  createPage,
  findTabByTopPage,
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

  function handleMessage(id: number, message: WebToNative) {
    switch (message.type) {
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
      case "push": {
        const page = createPage(nextId.current++, title, new URL(path, url).href);
        return change((all) => pushPage(all, tab, page));
      }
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

  return (
    <>
      {/* Each page has its own header. */}
      <Stack.Screen options={{ headerShown: false }} />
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
                style={{ flex: 1 }}
                nativeContainerStyle={{ backgroundColor: colors.background }}
              >
                {stacks[index]?.map((page) => (
                  <PageScreen
                    key={page.id}
                    page={page}
                    onAction={(label) => webPages.get(page.id)?.send({ type: "action", label })}
                    onClose={(count) => change((all) => closePage(all, page.id, count))}
                  >
                    {page.startUrl && (
                      <WebPage
                        ref={(handle) => {
                          if (handle) webPages.set(page.id, handle);
                          return () => {
                            webPages.delete(page.id);
                          };
                        }}
                        initialUrl={page.startUrl}
                        onMessage={(message) => handleMessage(page.id, message)}
                      />
                    )}
                  </PageScreen>
                ))}
              </ScreenStack>
            </SafeAreaView>
          </Tabs.Screen>
        ))}
      </Tabs.Host>
    </>
  );
}
