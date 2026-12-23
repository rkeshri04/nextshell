"use client";

import { useSyncExternalStore } from "react";
import { isNative } from "./bridge";

const subscribe = () => () => {};

/** Whether the page is running inside the app. False on the server and while hydrating. */
export const useNative = () => useSyncExternalStore(subscribe, isNative, () => false);
