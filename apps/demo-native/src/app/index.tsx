import { Shell } from "@nextshell/native";
import config from "../../shell.config";

export default function App() {
  return <Shell config={config} />;
}
