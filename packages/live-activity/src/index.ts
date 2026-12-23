import { getPageUrl } from "@nextshell/native";
import { addButton } from "./links";
import { nativeActivities } from "./native-activities";
import { nativeImages } from "./native-images";
import { createLiveActivity } from "./plugin";

export type * from "./web";

/** Pass it to `<Shell plugins>`. */
export const liveActivity = createLiveActivity(
  nativeActivities,
  nativeImages,
  getPageUrl,
  (path, activity, button) => addButton(getPageUrl(path), activity, button),
);
