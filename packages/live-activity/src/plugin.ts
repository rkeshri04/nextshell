import { definePlugin } from "@nextshell/native";
import { checkContent } from "./content";
import type { LiveActivityContent, LiveActivityPlugin } from "./web";

/** iOS removes an ended activity from the Lock Screen after this. */
const MAX_STAY = 4 * 60 * 60;
/** Taps from long ago are of no use to a page. */
const MAX_KEPT = 50;

export type Activity = {
  getId(): string;
  update(content: LiveActivityContent): Promise<void>;
  /** Without a time, it goes away at once. */
  end(until?: Date, content?: LiveActivityContent): Promise<void>;
};

/** What the phone has to do, so the rest can be tested without one. */
export type Activities = {
  start(content: LiveActivityContent, url?: string): Activity;
  /** Those still showing, also from before the app was closed. */
  getAll(): Activity[];
  onPress(listener: (activity: string, button: string, at: number) => void): void;
};

type Args = Record<string, unknown>;

/** Arguments come from a website. */
const getArgs = (args: unknown): Args =>
  typeof args === "object" && args !== null ? (args as Args) : {};

function getId({ id }: Args) {
  if (typeof id !== "string" || !id) throw new Error("Needs the id that start() returned");
  return id;
}

/** `getPageUrl` turns a page's path into a link that opens it in the app. */
export function createLiveActivity(activities: Activities, getPageUrl: (path: string) => string) {
  const find = (id: string) => activities.getAll().find((activity) => activity.getId() === id);

  const plugin = definePlugin<LiveActivityPlugin>({
    name: "live-activity",
    maxKept: MAX_KEPT,
    methods: {
      start(args) {
        const { content, path } = getArgs(args);
        if (path !== undefined && typeof path !== "string") {
          throw new Error("path has to be a string");
        }
        const url = path === undefined ? undefined : getPageUrl(path);
        return { id: activities.start(checkContent(content), url).getId() };
      },
      async update(args) {
        const id = getId(getArgs(args));
        const content = checkContent(getArgs(args).content);
        const activity = find(id);
        if (!activity) throw new Error("This activity has ended");
        await activity.update(content);
      },
      async end(args) {
        const id = getId(getArgs(args));
        const { content, stayFor = 0 } = getArgs(args);
        if (typeof stayFor !== "number" || !(stayFor >= 0 && stayFor <= MAX_STAY)) {
          throw new Error(`stayFor has to be a number of seconds from 0 to ${MAX_STAY}`);
        }
        const last = content === undefined ? undefined : checkContent(content);
        // The user or iOS may have ended it already, which is what was asked for.
        await find(id)?.end(stayFor ? new Date(Date.now() + stayFor * 1000) : undefined, last);
      },
      getActive: () => ({ ids: activities.getAll().map((activity) => activity.getId()) }),
    },
    // They may show something of the account that has signed out.
    onSignOut() {
      for (const activity of activities.getAll()) {
        activity.end().catch((error) => console.warn("Couldn't end a Live Activity", error));
      }
    },
  });

  activities.onPress((activity, button, at) => {
    // The app may have activities of its own.
    if (find(activity)) plugin.emit("press", { activity, button, at }, { keep: true });
  });
  return plugin;
}
