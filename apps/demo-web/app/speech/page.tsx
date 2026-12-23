"use client";

import type { SpeechPlugin, SpeechSession } from "@nextshell/speech/web";
import { usePlugin } from "@nextshell/web";
import { Fragment, useEffect, useState } from "react";
import { clearPieces, formatTime, loadPieces, type Piece, savePiece } from "../../lib/speech";

const LANGUAGES = ["en-US", "de-DE", "es-ES", "fr-FR"];

const REASONS = {
  interrupted: "a call or another app",
  device: "another microphone",
  failed: "an error",
  language: "another language",
};

export default function SpeechPage() {
  const speech = usePlugin<SpeechPlugin>("speech");
  const [session, setSession] = useState<SpeechSession | null>(null);
  const [language, setLanguage] = useState("en-US");
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [partial, setPartial] = useState("");
  const [level, setLevel] = useState(0);
  const [note, setNote] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!speech) return;
    // The session may have been started by an earlier page, or gone on while this one was asleep.
    const refresh = () => {
      if (document.hidden) return;
      speech.call("getSession").then(
        (running) => {
          setSession(running);
          if (running) setLanguage(running.language);
        },
        ({ message }) => setNote(message),
      );
    };
    setPieces(loadPieces());
    refresh();
    document.addEventListener("visibilitychange", refresh);
    const stops = [
      speech.on("text", (text) => {
        setPartial(text.isFinal ? "" : text.text);
        if (text.isFinal) setPieces(savePiece(text));
      }),
      speech.on("gap", (gap) => setPieces(savePiece(gap))),
      speech.on("level", (now) => setLevel(now.level)),
      speech.on("problem", refresh),
      speech.on("download", ({ progress, error }) => {
        if (error) setNote(`The download failed: ${error}`);
        else if (progress < 1) setNote(`Downloading: ${Math.round(progress * 100)}%`);
        else setNote("Downloaded. Start again.");
      }),
    ];
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      for (const stop of stops) stop();
    };
  }, [speech]);

  if (!speech) return <p className="detail muted">Speech can only be written down in the app.</p>;

  /** Runs one of the methods below, one at a time, and shows the session as it is afterwards. */
  async function run(action: () => Promise<unknown>) {
    setIsBusy(true);
    setNote("");
    try {
      await action();
    } catch (error) {
      setNote((error as Error).message);
    }
    setSession((await speech?.call("getSession").catch(() => null)) ?? null);
    setIsBusy(false);
  }

  /** Whether it can be used now. Otherwise says why, and downloads it if that helps. */
  async function hasLanguage(name: string) {
    const support = await speech?.call("isSupported", { language: name });
    if (support?.isSupported && !support.needsDownload) return true;
    setNote(support?.isSupported ? "Downloading…" : "This phone can't write this language down.");
    if (support?.needsDownload) await speech?.call("download", { language: name });
    return false;
  }

  const start = () =>
    run(async () => {
      if (await hasLanguage(language)) await speech.call("start", { language });
    });

  const stop = () =>
    run(async () => {
      await speech.call("stop");
      setPartial("");
      setLevel(0);
    });

  const changeLanguage = (next: string) =>
    run(async () => {
      if (session && !(await hasLanguage(next))) return;
      if (session) await speech.call("setLanguage", { language: next });
      setLanguage(next);
    });

  return (
    <main>
      <div className="form">
        <label>
          Language
          <select
            value={language}
            disabled={isBusy}
            onChange={(event) => changeLanguage(event.target.value)}
          >
            {LANGUAGES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <button type="button" className="button" disabled={isBusy} onClick={session ? stop : start}>
          {session ? "Stop" : "Start"}
        </button>
        {session && (
          <>
            <button
              type="button"
              className="button"
              disabled={isBusy}
              onClick={() =>
                run(async () => {
                  await speech.call("setMuted", { isMuted: !session.isMuted });
                  setLevel(0);
                })
              }
            >
              {session.isMuted ? "Unmute" : "Mute"}
            </button>
            <meter value={level} aria-label="Volume" />
          </>
        )}
        {session?.problem && <p role="status">Not listening: {REASONS[session.problem]}</p>}
        {note && <p role="status">{note}</p>}
      </div>
      <ul className="list">
        {pieces.map((piece, index) => (
          <Fragment key={`${piece.session}-${piece.index}`}>
            {piece.session !== pieces[index - 1]?.session && (
              <li className="row muted">
                {new Date(Number.parseInt(piece.session, 10)).toLocaleString()}
              </li>
            )}
            <li className="row">
              {"reason" in piece ? (
                <em>
                  {(piece.end - piece.start).toFixed(1)} s not heard: {REASONS[piece.reason]}
                </em>
              ) : (
                piece.text
              )}
              <span className="muted">{formatTime(piece.start)}</span>
            </li>
          </Fragment>
        ))}
        {partial && <li className="row muted">{partial}</li>}
        {pieces.length > 0 && (
          <li>
            <button
              type="button"
              className="row"
              onClick={() => {
                clearPieces();
                setPieces([]);
              }}
            >
              Delete all
            </button>
          </li>
        )}
      </ul>
    </main>
  );
}
