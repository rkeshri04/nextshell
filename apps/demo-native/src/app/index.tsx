import { liveActivity } from "@nextshell/live-activity";
import { Shell } from "@nextshell/native";
import { speech } from "@nextshell/speech";
import config from "../../shell.config";
import { battery } from "../battery";
import { DemoTabBar } from "../tab-bar";

/** Build with `EXPO_PUBLIC_CUSTOM_TABS=1` to try a tab bar made with React Native. */
const hasCustomTabs = process.env.EXPO_PUBLIC_CUSTOM_TABS === "1";

const PLUGINS = [battery, speech, liveActivity];

export default function App() {
  return (
    <Shell
      config={config}
      plugins={PLUGINS}
      renderTabBar={hasCustomTabs ? (props) => <DemoTabBar {...props} /> : undefined}
    />
  );
}
