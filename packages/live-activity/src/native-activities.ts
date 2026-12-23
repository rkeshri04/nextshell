import {
  addUserInteractionListener,
  createLiveActivity,
  type LiveActivity,
  type LiveActivityFactory,
} from "expo-widgets";
import { Linking, Platform } from "react-native";
import type { ReadyContent } from "./content";
import { Layout } from "./layout";
import { readButtonUrl } from "./links";
import type { Activities, Activity } from "./plugin";

// Also hands the layout to the widget extension, so this has to run each time the app starts.
const factory: LiveActivityFactory<ReadyContent> | undefined =
  Platform.OS === "ios" ? createLiveActivity("NextshellLiveActivity", Layout) : undefined;

const wrap = (activity: LiveActivity<ReadyContent>): Activity => ({
  getId: () => activity.getId(),
  update: (content) => activity.update(content),
  end: (until, content) => activity.end(until ? { after: until } : "immediate", content),
});

export const nativeActivities: Activities = {
  start(content, url) {
    if (!factory) throw new Error("Live Activities are only on iPhones");
    return wrap(factory.start(content, url));
  },
  getAll: () => factory?.getInstances().map(wrap) ?? [],
  onPress(listener) {
    if (!factory) return;
    addUserInteractionListener(({ source, target, timestamp }) =>
      listener(source, target, timestamp),
    );
  },
  onOpen(listener) {
    if (!factory) return;
    const follow = (url?: string | null) => {
      const pressed = url && readButtonUrl(url);
      if (pressed) listener(pressed.activity, pressed.button, Date.now());
    };
    Linking.getInitialURL().then(follow, () => {});
    Linking.addEventListener("url", ({ url }) => follow(url));
  },
};
