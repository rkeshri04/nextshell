"use client";

import { Link, useNative, usePlugin } from "@nextshell/web";
import { signOut } from "../login/actions";

const settings = [
  "Notifications",
  "Currency",
  "Language",
  "Time zone",
  "Tax",
  "Shipping",
  "Payments",
  "Receipts",
  "Staff",
  "Printers",
  "Locations",
  "Privacy",
  "Exports",
  "Integrations",
];

export default function SettingsPage() {
  const native = useNative();
  const battery = usePlugin("battery");
  const speech = usePlugin("speech");
  const liveActivity = usePlugin("live-activity");
  return (
    <main>
      <ul className="list">
        {settings.map((name) => (
          <li className="row" key={name}>
            {name}
          </li>
        ))}
        <li>
          <Link className="row" href="/">
            All orders
          </Link>
        </li>
        <li>
          <Link className="row" href="/about">
            About
          </Link>
        </li>
        {battery && (
          <li>
            <Link className="row" href="/battery">
              Battery
            </Link>
          </li>
        )}
        {speech && (
          <li>
            <Link className="row" href="/speech">
              Speech
            </Link>
          </li>
        )}
        {liveActivity && (
          <li>
            <Link className="row" href="/live-activity">
              Dynamic Island
            </Link>
          </li>
        )}
        <li>
          <Link className="row" href="/debug">
            Debug
          </Link>
        </li>
        <li>
          <button type="button" className="row" onClick={() => signOut()}>
            Sign out
          </button>
        </li>
        <li className="row">
          Opened in
          <span className="muted">{native ? "The app" : "A browser"}</span>
        </li>
      </ul>
    </main>
  );
}
