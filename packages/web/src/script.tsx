import { USER_AGENT_TOKEN } from "@nextshell/protocol";

const code = `if(navigator.userAgent.includes("${USER_AGENT_TOKEN}/"))document.documentElement.dataset.native=""`;

/** Put this in `<head>`. It sets `data-native` on `<html>` before first paint, so pages stay static. */
export function NativeScript() {
  // biome-ignore lint/security/noDangerouslySetInnerHtml: a constant string with no user input
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
