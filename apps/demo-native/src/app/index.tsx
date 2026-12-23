import { Shell } from "@nextshell/native";
import config from "../../shell.config";
import { battery } from "../battery";
import { DemoTabBar } from "../tab-bar";

/** Build with `EXPO_PUBLIC_CUSTOM_TABS=1` to try a tab bar made with React Native. */
const hasCustomTabs = process.env.EXPO_PUBLIC_CUSTOM_TABS === "1";

export default function App() {
  return (
    <Shell
      config={config}
      plugins={[battery]}
      renderTabBar={hasCustomTabs ? (props) => <DemoTabBar {...props} /> : undefined}
    />
  );
}
