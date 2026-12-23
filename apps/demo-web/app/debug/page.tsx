"use client";

import { Link, NativeFullScreen } from "@nextshell/web";
import { useState } from "react";

/** Takes memory until iOS ends this page's process, the same way it does when memory runs low. */
function crash() {
  const taken: Uint8Array[] = [];
  const take = () => {
    try {
      taken.push(new Uint8Array(64 * 1024 * 1024).fill(1));
    } catch {
      // The limit for one page can come before the one that ends it, so keep what we have.
    }
    setTimeout(take);
  };
  take();
}

export default function DebugPage() {
  const [isFullScreen, setIsFullScreen] = useState(false);
  return (
    <main>
      {isFullScreen && <NativeFullScreen />}
      <p className="detail muted">Ways to make pages fail, for testing the app by hand.</p>
      <ul className="list">
        <li>
          <button type="button" className="row" onClick={crash}>
            Crash this page
          </button>
        </li>
        <li>
          <Link className="row" href="/debug/error">
            Server error
          </Link>
        </li>
        <li>
          <Link className="row" href="/debug/missing">
            Missing page
          </Link>
        </li>
      </ul>
      <p className="detail muted">Pages with other bars around them.</p>
      <ul className="list">
        <li>
          <Link className="row" href="/debug/no-header">
            Without the app’s header
          </Link>
        </li>
        <li>
          <Link className="row" href="/debug/full-screen">
            Full screen
          </Link>
        </li>
        <li>
          <button type="button" className="row" onClick={() => setIsFullScreen(!isFullScreen)}>
            {isFullScreen ? "Show the bars again" : "Hide the bars on this page"}
          </button>
        </li>
      </ul>
    </main>
  );
}
