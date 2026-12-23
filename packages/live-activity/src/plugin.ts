import { callPlugin, definePlugin } from "@nextshell/native";
import {
  addLinks,
  checkContent,
  checkSize,
  checkStay,
  type ReadyContent,
  type Target,
} from "./content";
import { createImages, type ImageFiles } from "./images";
import type { LiveActivityPlugin } from "./web";

/** Taps from long ago are of no use to a page. */
const MAX_KEPT = 50;

export type Activity = {
  getId(): string;
  update(content: ReadyContent): Promise<void>;
  /** Without a time, it goes away at once. */
  end(until?: Date, content?: ReadyContent): Promise<void>;
};

/** As long as a real ID, which only exists once the activity has started. */
const NO_ID = "0".repeat(36);

/** What the phone has to do, so the rest can be tested without one. */
export type Activities = {
  start(content: ReadyContent, url?: string): Activity;
  /** Those still showing, also from before the app was closed. */
  getAll(): Activity[];
  /** `target` is what the layout has put in the button. */
  onPress(listener: (activity: string, target: string, at: number) => void): void;
  /** Calls back when a button has opened the app through the link from `getButtonUrl`. */
  onOpen(listener: (activity: string, button: string, at: number) => void): void;
};

type Args = Record<string, unknown>;

/** Arguments come from a website. */
const getArgs = (args: unknown): Args =>
  typeof args === "object" && args !== null ? (args as Args) : {};

function getId({ id }: Args) {
  if (typeof id !== "string" || !id) throw new Error("Needs the id that start() returned");
  return id;
}

/**
 * `getPageUrl` turns a page's path into a link that opens it in the app. `getButtonUrl` also says which button
 * it was.
 */
export function createLiveActivity(
  activities: Activities,
  files: ImageFiles,
  getPageUrl: (path: string) => string,
  getButtonUrl: (path: string, activity: string, button: string) => string,
) {
  const images = createImages(files);
  /** Goes up on sign-out. What was begun before it belongs to the account that has left. */
  let signOuts = 0;
  let updates = 0;
  /** The number of each activity's newest update that is still waiting for its images. */
  const newest = new Map<string, number>();
  /** The buttons whose action is running, so a second tap doesn't run it again. */
  const running = new Set<string>();

  const find = (id: string) => activities.getAll().find((activity) => activity.getId() === id);

  /** Checks what the site sent, and downloads its images. */
  async function prepare(value: unknown) {
    const before = signOuts;
    const content = await images.prepare(checkContent(value));
    if (signOuts !== before) throw new Error("Signed out");
    checkSize(link(content, NO_ID));
    return content;
  }

  const link = (content: ReadyContent, id: string) =>
    addLinks(content, (path, button) => getButtonUrl(path, id, button));

  async function show(id: string, content: ReadyContent) {
    // Anything older that still waits for its images is out of date.
    newest.delete(id);
    const activity = find(id);
    if (!activity) throw new Error("This activity has ended");
    await activity.update(content);
  }

  /** The user or iOS may have ended it already, which is what was asked for. */
  const end = async (id: string, stayFor: number, content?: ReadyContent) =>
    find(id)?.end(stayFor ? new Date(Date.now() + stayFor * 1000) : undefined, content);

  const plugin = definePlugin<LiveActivityPlugin>({
    name: "live-activity",
    maxKept: MAX_KEPT,
    methods: {
      async start(args) {
        const { content, path } = getArgs(args);
        if (path !== undefined && typeof path !== "string") {
          throw new Error("path has to be a string");
        }
        const url = path === undefined ? undefined : getPageUrl(path);
        const ready = await prepare(content);
        const activity = activities.start(link(ready, NO_ID), url);
        const id = activity.getId();
        const linked = link(ready, id);
        // Only a started activity has an ID for its links.
        if (linked !== ready) await activity.update(linked);
        return { id };
      },
      async update(args) {
        const id = getId(getArgs(args));
        const update = ++updates;
        newest.set(id, update);
        try {
          const content = link(await prepare(getArgs(args).content), id);
          if (newest.get(id) === update) await show(id, content);
        } finally {
          if (newest.get(id) === update) newest.delete(id);
        }
      },
      async end(args) {
        const id = getId(getArgs(args));
        const { content, stayFor = 0 } = getArgs(args);
        checkStay(stayFor, "stayFor");
        await end(
          id,
          stayFor as number,
          content === undefined ? undefined : link(await prepare(content), id),
        );
      },
      getActive: () => ({ ids: activities.getAll().map((activity) => activity.getId()) }),
    },
    // They may show something of the account that has signed out.
    onSignOut() {
      signOuts++;
      for (const activity of activities.getAll()) {
        activity.end().catch((error) => console.warn("Couldn't end a Live Activity", error));
      }
      images.clear();
    },
  });

  /** The page may be asleep, so the app does what the button says, and tells the page afterwards. */
  async function press(activity: string, target: string, at: number) {
    // The app may have activities of its own.
    if (!find(activity)) return;
    const { id: button, call, content, stayFor }: Target = JSON.parse(target);
    const key = `${activity}/${button}`;
    if (running.has(key)) return;
    const before = signOuts;
    let error: string | undefined;
    if (call) {
      running.add(key);
      try {
        await callPlugin(call.plugin, call.method, call.args);
      } catch (cause) {
        error = cause instanceof Error ? cause.message : String(cause);
      }
      running.delete(key);
    }
    if (signOuts !== before) return;
    // Before anything that waits, because iOS may suspend the app at any time.
    plugin.emit(
      "press",
      { activity, button, at, ...(error !== undefined && { error }) },
      { keep: true },
    );
    if (error !== undefined) return;
    if (stayFor !== undefined) await end(activity, stayFor, content);
    else if (content) await show(activity, content);
  }

  activities.onPress((activity, target, at) => {
    press(activity, target, at).catch((error) =>
      console.warn("Couldn't handle a tap in a Live Activity", error),
    );
  });
  activities.onOpen((activity, button, at) => {
    // Any app can open such a link.
    if (find(activity)) plugin.emit("press", { activity, button, at }, { keep: true });
  });
  // Left over from before the app was closed.
  if (activities.getAll().length === 0) images.clear();
  return plugin;
}
