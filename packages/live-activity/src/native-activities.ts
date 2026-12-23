import {
  addUserInteractionListener,
  createLiveActivity,
  type LiveActivity,
  type LiveActivityFactory,
} from "expo-widgets";
import { Platform } from "react-native";
import { Layout } from "./layout";
import type { Activities, Activity } from "./plugin";
import type { LiveActivityContent } from "./web";

// Also hands the layout to the widget extension, so this has to run each time the app starts.
const factory: LiveActivityFactory<LiveActivityContent> | undefined =
  Platform.OS === "ios" ? createLiveActivity("NextshellLiveActivity", Layout) : undefined;

const wrap = (activity: LiveActivity<LiveActivityContent>): Activity => ({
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
};
