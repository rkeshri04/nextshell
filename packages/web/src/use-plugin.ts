"use client";

import type { AnyPluginType, PluginType } from "@nextshell/protocol";
import { useSyncExternalStore } from "react";
import { getPlugin, type PluginHandle } from "./plugins";

const subscribe = () => () => {};

/**
 * A plugin of the app. Null in a browser, in an app without it, on the server and while hydrating.
 * Stays the same object, so it can be an effect's dependency.
 */
export const usePlugin = <T extends PluginType = AnyPluginType>(name: string) =>
  useSyncExternalStore(
    subscribe,
    () => getPlugin(name),
    () => null,
  ) as PluginHandle<T> | null;
