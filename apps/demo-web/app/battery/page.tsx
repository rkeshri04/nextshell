"use client";

import { usePlugin } from "@nextshell/web";
import { useEffect, useState } from "react";
import type { Battery, BatteryChange, BatteryPlugin } from "../../lib/battery";

const describe = ({ level, isCharging }: Battery) =>
  `${Math.round(level * 100)}%${isCharging ? ", charging" : ""}`;

export default function BatteryPage() {
  const battery = usePlugin<BatteryPlugin>("battery");
  const [now, setNow] = useState<Battery>();
  const [changes, setChanges] = useState<BatteryChange[]>([]);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!battery) return;
    battery.call("get").then(setNow, ({ message }) => setError(message));
    return battery.on("change", (change) => {
      setNow(change);
      setChanges((earlier) => [change, ...earlier]);
    });
  }, [battery]);

  if (!battery) return <p className="detail muted">The battery can only be read in the app.</p>;
  return (
    <main>
      <p className="detail">{error ?? (now ? describe(now) : "Asking the app…")}</p>
      <p className="detail muted">
        Changes, such as plugging in the charger. Those from while this page was closed show up too.
      </p>
      <ul className="list">
        {changes.map((change) => (
          <li className="row" key={change.at}>
            {describe(change)}
            <span className="muted">{new Date(change.at).toLocaleTimeString()}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
