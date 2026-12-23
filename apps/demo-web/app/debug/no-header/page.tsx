"use client";

import { NativeBackButton, useRouter } from "@nextshell/web";

export default function NoHeaderPage() {
  const router = useRouter();
  return (
    <main>
      <header className="page-header">
        <NativeBackButton />
        <strong>The site’s own header</strong>
      </header>
      <ul className="list">
        <li>
          <button
            type="button"
            className="row"
            onClick={() => router.push("/debug", { samePage: true })}
          >
            Open Debug here
          </button>
        </li>
      </ul>
    </main>
  );
}
