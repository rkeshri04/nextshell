import type { HeaderAction, WebToNative } from "@nextshell/protocol";
import { type Href, router, Stack, useFocusEffect } from "expo-router";
import { type ComponentProps, useCallback, useRef, useState } from "react";
import { BackHandler, type NativeSyntheticEvent, Platform } from "react-native";
import { type TabSelectedEvent, Tabs, type TabsHostNavStateRequest } from "react-native-screens";
import { SafeAreaView } from "react-native-screens/experimental";
import { resolveRoute, type ShellConfig } from "./config";
import { type PageLocation, WebPage, type WebPageHandle } from "./web-page";

type ToolbarIcon = ComponentProps<typeof Stack.Toolbar.Button>["icon"];

const backIcon: ToolbarIcon =
  Platform.OS === "ios"
    ? "chevron.backward"
    : require("expo-router/assets/react-navigation/elements/back-icon.png");

type TabState = PageLocation & {
  /** The first page to load. The tab has no webview until this is set, on the first visit. */
  startUrl?: string;
  /** Titles by pathname, so going back restores the right one straight away. */
  titles: Record<string, string>;
  /** Header actions by pathname. */
  actions: Record<string, HeaderAction[]>;
};

export function Shell({ config }: { config: ShellConfig }) {
  const { tabs, url } = config;
  const pages = useRef<(WebPageHandle | null)[]>([]);
  const [states, setStates] = useState(() =>
    tabs.map(
      ({ path }, i): TabState => ({
        startUrl: i === 0 ? new URL(path, url).href : undefined,
        pathname: path,
        canGoBack: false,
        titles: {},
        actions: {},
      }),
    ),
  );
  /** The native tab bar owns the selection. `baseProvenance` is the last change it reported. */
  const [selection, setSelection] = useState<TabsHostNavStateRequest>({
    selectedScreenKey: tabs[0].path,
    baseProvenance: 0,
  });
  const selectedIndex = tabs.findIndex(({ path }) => path === selection.selectedScreenKey);
  const selected = states[selectedIndex];
  const canGoBack = selected?.canGoBack ?? false;

  const goBack = useCallback(() => pages.current[selectedIndex]?.goBack(), [selectedIndex]);

  useFocusEffect(
    useCallback(() => {
      if (!canGoBack) return;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        goBack();
        return true;
      });
      return () => subscription.remove();
    }, [canGoBack, goBack]),
  );

  function updateTab(index: number, update: (state: TabState) => Partial<TabState>) {
    setStates((all) =>
      all.map((state, i) => (i === index ? { ...state, ...update(state) } : state)),
    );
  }

  function handleTabSelected({ nativeEvent }: NativeSyntheticEvent<TabSelectedEvent>) {
    const { selectedScreenKey, provenance } = nativeEvent;
    setSelection({ selectedScreenKey, baseProvenance: provenance });
    const index = tabs.findIndex(({ path }) => path === selectedScreenKey);
    updateTab(index, ({ startUrl }) => ({
      startUrl: startUrl ?? new URL(selectedScreenKey, url).href,
    }));
  }

  /** Opens a page in a tab's webview, creating the webview if this is the first visit. */
  function openInTab(index: number, path: string, title?: string) {
    const target = new URL(path, url);
    updateTab(index, ({ startUrl, titles }) => ({
      startUrl: startUrl ?? target.href,
      pathname: target.pathname,
      titles: title ? { ...titles, [target.pathname]: title } : titles,
    }));
    pages.current[index]?.send({ type: "push", path });
  }

  function handleMessage(fromIndex: number, message: WebToNative) {
    if (message.type === "navigate") navigate(fromIndex, message.path, message.title);
    if (message.type === "header") {
      const { path, title, actions } = message;
      updateTab(fromIndex, (state) => ({
        titles: title ? { ...state.titles, [path]: title } : state.titles,
        actions: { ...state.actions, [path]: actions },
      }));
    }
  }

  function navigate(fromIndex: number, path: string, title?: string) {
    const destination = resolveRoute(config, path);
    switch (destination.type) {
      case "push":
        return openInTab(fromIndex, path, title);
      case "native":
        return router.push(path as Href);
      case "tab": {
        const { index } = destination;
        openInTab(index, path);
        setSelection((last) => ({ ...last, selectedScreenKey: tabs[index]?.path ?? "" }));
      }
    }
  }

  return (
    <>
      {/* A see-through header (the iOS 26+ default) lets the page start underneath it. */}
      <Stack.Screen
        options={{
          title: selected?.titles[selected.pathname] ?? tabs[selectedIndex]?.title,
          headerTransparent: false,
        }}
      />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button
          icon={backIcon}
          accessibilityLabel="Back"
          hidden={!canGoBack}
          onPress={goBack}
        />
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        {selected?.actions[selected.pathname]?.map(({ label, icon }) => (
          <Stack.Toolbar.Button
            key={label}
            icon={Platform.OS === "ios" ? (icon as ToolbarIcon) : undefined}
            onPress={() => pages.current[selectedIndex]?.send({ type: "action", label })}
          >
            {label}
          </Stack.Toolbar.Button>
        ))}
      </Stack.Toolbar>
      <Tabs.Host
        navStateRequest={selection}
        // Without this, a late update from here could undo a tab the user has just tapped.
        rejectStaleNavStateUpdates
        onTabSelected={handleTabSelected}
      >
        {tabs.map(({ title, path, icon }, index) => {
          const startUrl = states[index]?.startUrl;
          return (
            <Tabs.Screen
              key={path}
              screenKey={path}
              title={title}
              ios={{ icon: { type: "sfSymbol", name: icon } }}
            >
              {/* On iOS the page scrolls behind the tab bar and the webview adds the space itself. */}
              <SafeAreaView edges={{ bottom: Platform.OS === "android" }}>
                {startUrl && (
                  <WebPage
                    ref={(page) => {
                      pages.current[index] = page;
                    }}
                    initialUrl={startUrl}
                    onLocationChange={(location) => updateTab(index, () => location)}
                    onMessage={(message) => handleMessage(index, message)}
                  />
                )}
              </SafeAreaView>
            </Tabs.Screen>
          );
        })}
      </Tabs.Host>
    </>
  );
}
