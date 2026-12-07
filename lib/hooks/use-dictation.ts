"use client";

import { useEffect, useRef, useState } from "react";

/** The browser's speech recognition (Chrome and Edge call it webkitSpeechRecognition). */
interface Recogniser {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecogniserClass = new () => Recogniser;

function recogniserClass(): RecogniserClass | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecogniserClass; webkitSpeechRecognition?: RecogniserClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/**
 * Turns speech into text with the browser's own speech service.
 * `text` is what has been said so far; `interim` is the words still being heard.
 */
export function useDictation() {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [text, setText] = useState("");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string>();
  const recogniser = useRef<Recogniser | null>(null);

  // Checked after mounting, because the server has no window
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser feature check runs once on mount
    setSupported(!!recogniserClass());
    return () => recogniser.current?.stop();
  }, []);

  function start() {
    const Class = recogniserClass();
    if (!Class) return;
    const r = new Class();
    r.lang = "en-NG";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (event) => {
      let finalText = "";
      let heard = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else heard += result[0].transcript;
      }
      if (finalText) setText((t) => `${t} ${finalText}`.trim());
      setInterim(heard);
    };
    r.onerror = (event) => setError(event.error === "not-allowed" ? "The microphone is blocked. Allow it in the browser's address bar." : `Speech recognition stopped (${event.error}).`);
    r.onend = () => {
      setListening(false);
      setInterim("");
    };
    recogniser.current = r;
    setError(undefined);
    setListening(true);
    r.start();
  }

  function stop() {
    recogniser.current?.stop();
  }

  return { supported, listening, text, setText, interim, error, start, stop };
}
