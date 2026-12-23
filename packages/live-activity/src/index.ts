import { getPageUrl } from "@nextshell/native";
import { nativeActivities } from "./native-activities";
import { createLiveActivity } from "./plugin";

export type * from "./web";

/** Pass it to `<Shell plugins>`. */
export const liveActivity = createLiveActivity(nativeActivities, getPageUrl);
