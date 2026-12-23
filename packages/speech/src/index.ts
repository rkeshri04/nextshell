import { nativeEngine } from "./native-engine";
import { createSpeech } from "./plugin";
import { fileStore } from "./store";

export type * from "./web";

/** Pass it to `<Shell plugins>`. */
export const speech = createSpeech(nativeEngine, fileStore);
