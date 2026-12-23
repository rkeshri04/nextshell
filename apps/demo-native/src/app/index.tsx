import { Shell } from "@nextshell/native";
import { speech } from "@nextshell/speech";
import config from "../../shell.config";
import { battery } from "../battery";
import { DemoTabBar } from "../tab-bar";

/** Build with `EXPO_PUBLIC_CUSTOM_TABS=1` to try a tab bar made with React Native. */
const hasCustomTabs = process.env.EXPO_PUBLIC_CUSTOM_TABS === "1";

const PLUGINS = [battery, speech];

export default function App() {
  return (
    <Shell
      config={config}
      plugins={PLUGINS}
      renderTabBar={hasCustomTabs ? (props) => <DemoTabBar {...props} /> : undefined}
    />
  );
}
