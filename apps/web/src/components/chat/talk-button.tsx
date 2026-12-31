"use client";

import { AudioLines } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { canListen, listenOnce, speakable, whisperOf } from "@/lib/listen";
import { utterance } from "@/lib/voice";
import { useStore } from "@/lib/store";

/**
 * Talk: hands-free conversation. You speak, it sends; the reply is read aloud; then it listens again. Uses the
 * browser's own speech services; in the desktop app it records and transcribes with the user's OpenAI/Groq key
 * instead (shown only where one of these works).
 */
export function TalkButton({ busy, replyId, replyText, onSay }: { busy: boolean; replyId?: string; replyText: () => string; onSay: (text: string) => void }) {
  const [on, setOn] = useState(false);
  const [phase, setPhase] = useState<"listening" | "thinking" | "speaking">("listening");
  const rec = useRef<{ stop(): void } | undefined>(undefined);
  const spoken = useRef(replyId);
  const say = useRef(onSay);
  const text = useRef(replyText);
  const whisper = useStore((s) => whisperOf(s.connections));
  const key = useRef(whisper);
  useEffect(() => {
    say.current = onSay;
    text.current = replyText;
    key.current = whisper;
  }, [onSay, replyText, whisper]);
  const supported = canListen(whisper);

  useEffect(() => {
    if (!on || !supported) return; // also stops listening if the Whisper key is removed mid-talk
    let stopped = false;
    const listen = () => {
      if (stopped) return;
      const turn = listenOnce(key.current, { start: () => setPhase("listening"), heard: () => setPhase("thinking") });
      rec.current = turn;
      turn.said.then(
        (said) => {
          if (stopped) return;
          if (said) {
            setPhase("thinking");
            say.current(said);
          } else setTimeout(listen, 250); // nothing said yet: keep listening
        },
        (e: Error) => {
          if (stopped) return;
          toast.error(e.message);
          setOn(false);
        },
      );
    };
    if (busy) {
      // The AI is answering: wait for it.
    } else if (replyId && replyId !== spoken.current) {
      // The new reply, read aloud; then listen again.
      spoken.current = replyId;
      const u = utterance(speakable(text.current()));
      u.onstart = () => setPhase("speaking");
      u.onend = u.onerror = () => listen();
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } else listen();
    return () => {
      stopped = true;
      rec.current?.stop();
    };
  }, [on, supported, busy, replyId]);

  useEffect(() => {
    if (on) return;
    rec.current?.stop();
    speechSynthesis?.cancel?.();
  }, [on]);
  // Leaving the screen ends it, also in the middle of a sentence.
  useEffect(() => () => void (on && speechSynthesis?.cancel?.()), [on]);

  if (!supported) return null;
  return (
    <Button
      type="button"
      variant={on ? "secondary" : "ghost"}
      size={on ? "sm" : "icon-sm"}
      aria-pressed={on}
      aria-label={on ? "Stop talking" : "Talk (hands-free)"}
      title="Talk: speak, hear the reply, keep going"
      onClick={() => {
        spoken.current = replyId; // don't read out what was already there
        setOn((v) => !v);
      }}
    >
      <AudioLines className={on ? "animate-pulse" : undefined} />
      {on && <span className="text-xs">{busy || phase === "thinking" ? "Thinking…" : phase === "speaking" ? "Speaking…" : "Listening…"}</span>}
    </Button>
  );
}
