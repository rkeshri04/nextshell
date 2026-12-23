import { Button, HStack, Image, Link, ProgressView, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  activityBackgroundTint,
  aspectRatio,
  background,
  buttonStyle,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  multilineTextAlignment,
  opacity,
  padding,
  progressViewStyle,
  resizable,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import type { LiveActivityEnvironment, LiveActivityLayout } from "expo-widgets";
import type { ReactElement } from "react";
import type { ReadyContent } from "./content";
import type { Box, Colors, Font, Piece } from "./web";

/**
 * Draws whatever content the site has sent. `expo-widgets` turns this function into text and runs it in
 * the widget extension, so it can't use anything from outside itself except the imports above.
 */
export function Layout(
  ready: ReadyContent,
  environment: LiveActivityEnvironment,
): LiveActivityLayout {
  "widget";
  const { folder } = ready;
  const content = "views" in ready ? ready.views[ready.view] : ready;
  // Never so, because the app has checked it.
  if (!content) return { banner: <Spacer /> };
  const { actions } = content;
  const DAY = 24 * 60 * 60 * 1000;

  function pickColor(colors: Colors, isIsland: boolean) {
    if (typeof colors === "string") return colors;
    return isIsland || environment.colorScheme === "dark" ? colors.dark : colors.light;
  }

  /** In this order, a background covers the padding, and the corners cut off the background. */
  function getBoxModifiers(box: Box, isIsland: boolean) {
    const { padding: space, width, height, fill, radius } = box;
    const modifiers = [];
    if (typeof space === "number") modifiers.push(padding({ all: space }));
    else if (space) modifiers.push(padding({ horizontal: space.x ?? 0, vertical: space.y ?? 0 }));
    if (width !== undefined || height !== undefined) modifiers.push(frame({ width, height }));
    if (fill) modifiers.push(frame({ maxWidth: Infinity }));
    if (box.background) modifiers.push(background(pickColor(box.background, isIsland)));
    if (radius !== undefined) modifiers.push(cornerRadius(radius));
    if (box.opacity !== undefined) modifiers.push(opacity(box.opacity));
    return modifiers;
  }

  function getFontModifiers({ size, weight, design, color }: Font, isIsland: boolean) {
    const modifiers = [font({ size: size ?? 15, weight, design })];
    if (color) modifiers.push(foregroundStyle(pickColor(color, isIsland)));
    return modifiers;
  }

  /** What the app gets when the button is tapped. This way it needn't remember anything itself. */
  function getTarget(id: string) {
    const { call, content: next, view, stayFor } = actions?.[id] ?? {};
    // All views go along, so the next one's buttons can switch back.
    const shown = view !== undefined && "views" in ready ? { view, views: ready.views } : next;
    return JSON.stringify({
      id,
      call,
      content: shown && Object.assign({}, shown, { folder }),
      stayFor,
    });
  }

  function draw(piece: Piece, isIsland: boolean): ReactElement {
    if (typeof piece === "string") {
      return <Text modifiers={getFontModifiers({}, isIsland)}>{piece}</Text>;
    }
    if ("spacer" in piece) return <Spacer />;

    if ("image" in piece) {
      const { image, width, height, radius = 0, padding: space, opacity: alpha, fill } = piece;
      const around = { padding: space, opacity: alpha, fill, background: piece.background };
      return (
        <Image
          uiImage={`${folder}${image}`}
          modifiers={[
            resizable(),
            aspectRatio({ contentMode: "fill" }),
            frame({ width, height }),
            // Also cuts off what doesn't fit.
            cornerRadius(radius),
            ...getBoxModifiers(around, isIsland),
          ]}
        />
      );
    }

    const box = getBoxModifiers(piece, isIsland);

    if ("text" in piece) {
      const lines = piece.lines ? [lineLimit(piece.lines)] : [];
      return (
        <Text modifiers={[...getFontModifiers(piece, isIsland), ...lines, ...box]}>
          {piece.text}
        </Text>
      );
    }

    if ("symbol" in piece) {
      return (
        <Image
          systemName={piece.symbol as "star"}
          modifiers={[...getFontModifiers(piece, isIsland), ...box]}
        />
      );
    }

    if ("timer" in piece) {
      const { timer, size = 15 } = piece;
      const countsDown = "to" in timer;
      const [lower, upper] = countsDown
        ? [timer.to - DAY, timer.to]
        : [timer.from, timer.from + DAY];
      // iOS makes a timer as wide as it can get, which would stretch the island. This fits minutes and
      // seconds, and hours get smaller.
      const hasWidth = piece.width !== undefined || piece.fill;
      const width = hasWidth ? [] : [frame({ width: Math.ceil(size * 3), alignment: "center" })];
      return (
        <Text
          timerInterval={{ lower: new Date(lower), upper: new Date(upper) }}
          countsDown={countsDown}
          pauseTime={timer.pausedAt === undefined ? undefined : new Date(timer.pausedAt)}
          modifiers={[
            ...getFontModifiers(piece, isIsland),
            monospacedDigit(),
            lineLimit(1),
            minimumScaleFactor(0.5),
            multilineTextAlignment("center"),
            ...width,
            ...box,
          ]}
        />
      );
    }

    if ("progress" in piece) {
      const { progress, shape, color } = piece;
      const modifiers = [
        progressViewStyle(shape === "circle" ? "circular" : "linear"),
        // Otherwise a timed one also shows the time that is left.
        labelsHidden(),
        ...(color ? [tint(pickColor(color, isIsland))] : []),
        ...box,
      ];
      if (typeof progress === "number") {
        return <ProgressView value={progress} modifiers={modifiers} />;
      }
      return (
        <ProgressView
          timerInterval={{ lower: new Date(progress.from), upper: new Date(progress.to) }}
          countsDown={false}
          modifiers={modifiers}
        />
      );
    }

    if ("button" in piece) {
      const { button, id, opens, look = "tinted", color } = piece;
      const styles = { plain: "plain", tinted: "bordered", filled: "borderedProminent" } as const;
      const modifiers = [
        buttonStyle(styles[look]),
        ...(color ? [tint(pickColor(color, isIsland))] : []),
        ...box,
      ];
      if (opens !== undefined) {
        return (
          <Link destination={opens} modifiers={modifiers}>
            {draw(button, isIsland)}
          </Link>
        );
      }
      return (
        <Button target={getTarget(id)} modifiers={modifiers}>
          {draw(button, isIsland)}
        </Button>
      );
    }

    if ("row" in piece) {
      return (
        <HStack spacing={piece.gap ?? 8} alignment={piece.align ?? "center"} modifiers={box}>
          {piece.row.map((child) => draw(child, isIsland))}
        </HStack>
      );
    }

    const sides = { left: "leading", center: "center", right: "trailing" } as const;
    return (
      <VStack spacing={piece.gap ?? 4} alignment={sides[piece.align ?? "left"]} modifiers={box}>
        {piece.column.map((child) => draw(child, isIsland))}
      </VStack>
    );
  }

  const island = (piece?: Piece) => (piece === undefined ? undefined : draw(piece, true));
  const { lockScreen, compactLeading, compactTrailing, minimal, expanded = {} } = content;

  return {
    banner: (
      <VStack
        modifiers={[
          padding({ all: 16 }),
          ...(content.background
            ? [activityBackgroundTint(pickColor(content.background, false))]
            : []),
        ]}
      >
        {draw(lockScreen, false)}
      </VStack>
    ),
    compactLeading: island(compactLeading),
    compactTrailing: island(compactTrailing),
    minimal: island(minimal ?? compactLeading),
    expandedLeading: island(expanded.leading),
    expandedCenter: island(expanded.center),
    expandedTrailing: island(expanded.trailing),
    expandedBottom: island(expanded.bottom),
  };
}
