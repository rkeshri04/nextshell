import { NativeBackButton } from "@nextshell/web";

export default function FullScreenPage() {
  return (
    <main>
      <header className="page-header">
        <NativeBackButton />
        <strong>Full screen</strong>
      </header>
      <p className="detail muted">The app shows neither its header nor its tab bar here.</p>
    </main>
  );
}
