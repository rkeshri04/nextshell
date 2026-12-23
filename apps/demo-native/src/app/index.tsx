import { Shell } from "@nextshell/native";

const url = process.env.EXPO_PUBLIC_WEB_URL ?? "http://localhost:3000";

export default function App() {
  return <Shell url={url} title="Orders" />;
}
