import { USER_AGENT_TOKEN } from "@nextshell/protocol";

const code = `if(navigator.userAgent.includes("${USER_AGENT_TOKEN}/"))document.documentElement.dataset.native=""`;

type Props = {
  /** For a site whose Content Security Policy only allows scripts with a nonce. */
  nonce?: string;
};

/** Put this in `<head>`. It sets `data-native` on `<html>` before first paint, so pages stay static. */
export function NativeScript({ nonce }: Props) {
  return (
    <script
      nonce={nonce}
      // Browsers hide the nonce from scripts, so React would find an empty one while hydrating.
      suppressHydrationWarning
      // biome-ignore lint/security/noDangerouslySetInnerHtml: a constant string with no user input
      dangerouslySetInnerHTML={{ __html: code }}
    />
  );
}
