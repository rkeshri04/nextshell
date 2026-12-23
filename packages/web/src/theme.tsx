"use client";

import type { SiteColors } from "@nextshell/protocol";
import { useEffect } from "react";
import { isNative, postToNative } from "./bridge";
import { isDarkColor, toHex } from "./color";

type Props = {
  /** Behind the page. Also decides whether the app's bars look light or dark. */
  background?: string;
  /** Behind the header, the tab bar and the status bar. Defaults to `background`. */
  bar?: string;
  /** The header's title. */
  text?: string;
  /** The header's buttons and the selected tab. */
  tint?: string;
};

/** Paints a color over another one and reads the result, whatever format the site wrote it in. */
function resolveColor(color: string, under = "#ffffff"): string | undefined {
  if (!CSS.supports("color", color)) return undefined;
  const probe = document.createElement("span");
  probe.style.color = color;
  document.body.append(probe);
  const computed = getComputedStyle(probe).color;
  probe.remove();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d");
  if (!context) return undefined;
  for (const layer of [under, computed]) {
    context.fillStyle = layer;
    context.fillRect(0, 0, 1, 1);
  }
  return toHex(context.getImageData(0, 0, 1, 1).data);
}

function readColors({ background, bar, text, tint }: Props): SiteColors {
  const page = background && resolveColor(background);
  const resolve = (color?: string) => (color ? resolveColor(color, page || undefined) : undefined);
  return {
    background: page || undefined,
    bar: resolve(bar),
    text: resolve(text),
    tint: resolve(tint),
  };
}

/**
 * Gives the app's bars the site's colors. Takes any CSS color, including `var(--name)`, and follows the
 * site when it switches between light and dark. Renders nothing, and does nothing in a browser.
 */
export function NativeTheme({ background, bar, text, tint }: Props) {
  useEffect(() => {
    if (!isNative()) return;
    let last = "";
    function report() {
      const colors = readColors({ background, bar, text, tint });
      const isDark = colors.background ? isDarkColor(colors.background) : undefined;
      const current = JSON.stringify(colors);
      if (current !== last) postToNative({ type: "theme", colors, isDark });
      last = current;
    }
    report();
    // Sites switch theme with the system's setting, or with an attribute on one of these elements.
    const systemTheme = matchMedia("(prefers-color-scheme: dark)");
    systemTheme.addEventListener("change", report);
    const observer = new MutationObserver(report);
    for (const element of [document.documentElement, document.body]) {
      observer.observe(element, { attributes: true });
    }
    return () => {
      systemTheme.removeEventListener("change", report);
      observer.disconnect();
    };
  }, [background, bar, text, tint]);

  return null;
}
