import { NativeHeader, NativeSession } from "@nextshell/web";
import { signIn } from "./actions";

export default function LoginPage() {
  return (
    <main>
      <NativeSession signedIn={false} />
      <NativeHeader title="Sign in" />
      <form className="form" action={signIn}>
        <p className="muted">The demo has no accounts, so there is nothing to fill in.</p>
        <button type="submit" className="button">
          Sign in
        </button>
      </form>
    </main>
  );
}
