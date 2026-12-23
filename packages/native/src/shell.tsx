import type { WebToNative } from "@nextshell/protocol";
import { Stack, useFocusEffect } from "expo-router";
import { type ComponentProps, useCallback, useRef, useState } from "react";
import { BackHandler, Platform } from "react-native";
import { type PageLocation, WebPage, type WebPageHandle } from "./web-page";

const backIcon: ComponentProps<typeof Stack.Toolbar.Button>["icon"] =
  Platform.OS === "ios"
    ? "chevron.backward"
    : require("expo-router/assets/react-navigation/elements/back-icon.png");

type Props = { url: string; title: string };

export function Shell({ url, title }: Props) {
  const page = useRef<WebPageHandle>(null);
  const [{ pathname, canGoBack }, setLocation] = useState<PageLocation>({
    pathname: "/",
    canGoBack: false,
  });
  /** Titles by pathname, so going back restores the right one straight away. */
  const [titles, setTitles] = useState<Record<string, string>>({});

  useFocusEffect(
    useCallback(() => {
      if (!canGoBack) return;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        page.current?.goBack();
        return true;
      });
      return () => subscription.remove();
    }, [canGoBack]),
  );

  function handleMessage(message: WebToNative) {
    if (message.type !== "navigate") return;
    const target = new URL(message.path, url).pathname;
    const nextTitle = message.title;
    if (nextTitle) setTitles((known) => ({ ...known, [target]: nextTitle }));
    setLocation((location) => ({ ...location, pathname: target }));
    page.current?.send({ type: "push", path: message.path });
  }

  return (
    <>
      {/* A see-through header (the iOS 26+ default) lets the page start underneath it. */}
      <Stack.Screen options={{ title: titles[pathname] ?? title, headerTransparent: false }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button
          icon={backIcon}
          accessibilityLabel="Back"
          hidden={!canGoBack}
          onPress={() => page.current?.goBack()}
        />
      </Stack.Toolbar>
      <WebPage
        ref={page}
        initialUrl={url}
        onLocationChange={setLocation}
        onMessage={handleMessage}
      />
    </>
  );
}
