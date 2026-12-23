"use client";

import type { HapticStyle } from "@nextshell/protocol";
import { postToNative } from "./bridge";

/** Plays one of the system's haptics in the app. Does nothing in a browser. */
export const haptic = (style: HapticStyle = "selection") => postToNative({ type: "haptic", style });
