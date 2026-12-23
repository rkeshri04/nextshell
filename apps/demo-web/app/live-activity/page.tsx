"use client";

import type { LiveActivityPlugin } from "@nextshell/live-activity/web";
import { usePlugin } from "@nextshell/web";
import { useEffect, useRef, useState } from "react";
import { type Baking, describeBaking } from "../../lib/live-activity";

const MINUTES = 5;
const STORAGE_KEY = "baking";

type Running = Baking & { id: string };

function load(): Running | null {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
}

export default function LiveActivityPage() {
  const liveActivity = usePlugin<LiveActivityPlugin>("live-activity");
  const [running, setRunning] = useState<Running | null>(null);
  const [note, setNote] = useState("");
  /** The time of the last tap, because a tap can arrive twice. */
  const lastPress = useRef(0);

  // Kept by the site, because the activity can outlive the page and the app.
  function save(next: Running | null) {
    if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(STORAGE_KEY);
    setRunning(next);
  }

  useEffect(() => {
    if (!liveActivity) return;
    const showError = ({ message }: Error) => setNote(message);
    const refresh = () => {
      if (document.hidden) return;
      liveActivity.call("getActive").then(({ ids }) => {
        const saved = load();
        const isShowing = saved !== null && ids.includes(saved.id);
        if (saved && !isShowing) localStorage.removeItem(STORAGE_KEY);
        setRunning(isShowing ? saved : null);
      }, showError);
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    const stop = liveActivity.on("press", async ({ activity, button, at }) => {
      const saved = load();
      if (saved?.id !== activity || button !== "add" || at <= lastPress.current) return;
      lastPress.current = at;
      const next = { ...saved, count: saved.count + 1 };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setRunning(next);
      await liveActivity
        .call("update", { id: activity, content: describeBaking(next, location.origin) })
        .catch(showError);
    });
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      stop();
    };
  }, [liveActivity]);

  if (!liveActivity) {
    return <p className="detail muted">Only the app can show something in the Dynamic Island.</p>;
  }

  async function run(action: () => Promise<unknown>) {
    setNote("");
    await action().catch(({ message }) => setNote(message));
  }

  const start = () =>
    run(async () => {
      const from = Date.now();
      const baking = { from, to: from + MINUTES * 60_000, count: 6 };
      const content = describeBaking(baking, location.origin);
      const { id } = await liveActivity.call("start", { content, path: "/live-activity" });
      save({ ...baking, id });
    });

  const change = (now: Running) =>
    run(async () => {
      const next = { ...now, count: now.count + 1 };
      await liveActivity.call("update", {
        id: now.id,
        content: describeBaking(next, location.origin),
      });
      save(next);
    });

  const end = ({ id }: Running, stayFor?: number) =>
    run(async () => {
      const content = { lockScreen: { text: "The rolls are done", weight: "bold" } } as const;
      await liveActivity.call("end", { id, ...(stayFor && { stayFor, content }) });
      save(null);
    });

  return (
    <main>
      <div className="form">
        {running ? (
          <>
            <p>{running.count} rolls in the oven</p>
            <button type="button" className="button" onClick={() => change(running)}>
              Add one
            </button>
            <button type="button" className="button" onClick={() => end(running, 60)}>
              Done, and say so for a minute
            </button>
            <button type="button" className="button" onClick={() => end(running)}>
              Take it away
            </button>
          </>
        ) : (
          <button type="button" className="button" onClick={start}>
            Start baking
          </button>
        )}
        {note && <p role="status">{note}</p>}
      </div>
      <p className="detail muted">
        Go to the Home Screen to see it in the island, hold it to see more, or lock the phone.
      </p>
    </main>
  );
}
