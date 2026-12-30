"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { desktop } from "@/lib/desktop";
import { canListen, listenOnce, speaker, whisperOf, type Listening } from "@/lib/listen";
import { useStore } from "@/lib/store";

type Phase = "listening" | "thinking" | "speaking";
const GOODBYE = /^(ok(ay)?,? )?(good ?bye|bye( bye)?|hang up|end (the )?call)[.!]?$/i;
const FRAME_MS = 1500;
const MAX_FRAMES = 4;

/** The moon says whose turn it is: a crescent while it listens, half while it thinks, full while it talks. */
function Moon({ phase, small }: { phase: Phase; small?: boolean }) {
  const shift = phase === "listening" ? 24 : phase === "thinking" ? 52 : 104;
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={`${small ? "size-14" : "size-40"} shrink-0`}>
      <mask id="call-moon">
        <circle cx="50" cy="50" r="48" fill="white" />
        <circle cx="50" cy="50" r="48" fill="black" className="transition-transform duration-500 motion-reduce:transition-none" style={{ transform: `translateX(${shift}px)` }} />
      </mask>
      <circle cx="50" cy="50" r="48" className="fill-muted" />
      <circle cx="50" cy="50" r="48" className="fill-foreground" mask="url(#call-moon)" />
    </svg>
  );
}

/** One picture from the camera, small enough to send with what was said. */
function frame(video: HTMLVideoElement | null) {
  if (!video?.videoWidth) return;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.65);
}

/**
 * A live call: you talk, it answers out loud, then it listens again. With the camera on, a few frames from while you
 * spoke go along with your words. Everything said stays in the thread.
 * ponytail: speech to text, then the chat model, then the device's voice, so it works with any model and costs no
 * extra. A realtime speech model would answer faster and hear tone, but needs a paid key.
 */
export function Call({
  camera,
  onAsk,
  onEnd,
  onConnect,
}: {
  camera: boolean;
  /** Sends one turn, streams the answer, resolves with the whole answer (or why there isn't one). */
  onAsk: (said: string, images: string[] | undefined, onText: (delta: string) => void, stop: AbortController) => Promise<string>;
  onEnd: () => void;
  onConnect: () => void;
}) {
  const whisper = useStore((s) => whisperOf(s.connections));
  const able = canListen(whisper);
  const [phase, setPhase] = useState<Phase>("listening");
  const [heard, setHeard] = useState("");
  const [answer, setAnswer] = useState("");
  const [muted, setMuted] = useState(false);
  const [cam, setCam] = useState(camera);
  const [front, setFront] = useState(true);
  const [secs, setSecs] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const live = useRef({ onAsk, onEnd, whisper, muted, cam });
  const turn = useRef<Listening>(undefined);
  const cut = useRef<() => void>(undefined);
  useEffect(() => {
    live.current = { onAsk, onEnd, whisper, muted, cam };
  });

  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // The camera, only while it's switched on.
  useEffect(() => {
    if (!cam || !able) return;
    let stream: MediaStream | undefined;
    let gone = false;
    const el = video.current;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: front ? "user" : "environment", width: { ideal: 1280 } } }).then(
      (s) => {
        if (gone) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (el) el.srcObject = s;
      },
      () => {
        if (gone) return;
        toast.error("Couldn't open the camera. Allow it, or check that no other app is using it. The call goes on without it.");
        setCam(false);
      },
    );
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
      if (el) el.srcObject = null;
    };
  }, [cam, front, able]);

  // The conversation, turn by turn, until the call ends.
  useEffect(() => {
    if (!able) return;
    let over = false;
    const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const run = async () => {
      while (!over) {
        if (live.current.muted) {
          await rest(150);
          continue;
        }
        const frames: string[] = [];
        const snap = () => {
          const f = live.current.cam && frame(video.current);
          if (f && frames.push(f) > MAX_FRAMES) frames.shift();
        };
        const camera = setInterval(snap, FRAME_MS);
        let said = "";
        try {
          turn.current = listenOnce(live.current.whisper, { start: () => setPhase("listening"), heard: () => setPhase("thinking"), partial: (t) => (setHeard(t), setAnswer("")) });
          said = await turn.current.said;
        } catch (e) {
          if (over) return;
          toast.error((e as Error).message);
          return live.current.onEnd();
        } finally {
          clearInterval(camera);
        }
        if (over) return;
        // Silence sometimes comes back as "..." and that went out as a message.
        if (!/[\p{L}\p{N}]/u.test(said)) {
          await rest(200); // nothing said yet: keep listening
          continue;
        }
        if (GOODBYE.test(said)) return live.current.onEnd();
        snap();
        setHeard(said);
        setAnswer("");
        setPhase("thinking");
        const stop = new AbortController();
        const voice = speaker(() => setPhase("speaking"));
        let wrote = "";
        cut.current = () => (stop.abort(), voice.cancel());
        const full = await live.current.onAsk(
          said,
          frames.length ? frames : undefined,
          (d) => {
            if (stop.signal.aborted) return;
            wrote += d;
            setAnswer((a) => a + d);
            voice.add(d);
          },
          stop,
        );
        if (!stop.signal.aborted) {
          // Nothing was streamed, or it broke off partway: say what came back (the reason) instead of going quiet.
          if (!wrote || full.startsWith("I couldn't answer")) {
            setAnswer(full);
            voice.add(wrote ? `\n${full}` : full);
          }
          voice.end();
        }
        await voice.done;
        cut.current = undefined;
      }
    };
    void run();
    return () => {
      over = true;
      turn.current?.stop();
      cut.current?.();
    };
  }, [able]);

  if (!able)
    return (
      <section aria-label="Call" className="grid min-h-0 flex-1 place-content-center gap-4 p-6 text-center">
        <p className="max-w-md text-lg">{desktop() ? "To hear you, the desktop app needs a Groq key (free) or an OpenAI key." : "This browser can't turn speech into text. Use Chrome or Edge, or add a Groq key (free)."}</p>
        <div className="flex justify-center gap-2">
          <Button size="lg" onClick={onConnect}>
            Add a key
          </Button>
          <Button size="lg" variant="outline" onClick={onEnd}>
            Back to the thread
          </Button>
        </div>
      </section>
    );

  const answering = phase !== "listening";
  const status = answering ? (phase === "thinking" ? "Thinking" : "Talking") : muted ? "You're muted" : "Listening";
  const said = answer.replace(/^\s*[-*]?\s*(?:TASK|JOB|REPEAT|REMEMBER):.*$/gim, "").trim();
  return (
    <section aria-label="Call" className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-y-auto px-4 py-6">
        {cam ? (
          <video ref={video} autoPlay playsInline muted aria-label="Your camera" className={`max-h-[50vh] w-full max-w-2xl rounded-xl bg-muted object-contain ${front ? "-scale-x-100" : ""}`} />
        ) : (
          <Moon phase={phase} />
        )}
        <div className={`flex w-full max-w-2xl gap-4 ${cam ? "items-start" : "flex-col items-center text-center"}`}>
          {cam && <Moon phase={phase} small />}
          <div className="grid min-w-0 gap-2">
            <p className="text-sm text-muted-foreground tabular-nums">
              <span role="status">{status}</span> {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
            </p>
            {heard && (
              <p aria-label="You said" className="text-muted-foreground">
                {heard}
              </p>
            )}
            {said && (
              <p aria-label="Stjarna said" className="text-xl leading-relaxed text-balance">
                {said}
              </p>
            )}
            {!heard && !said && <p className="text-xl">{cam ? "Show it something and ask." : "Say something."}</p>}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap justify-center gap-2 border-t p-4">
        <Button
          size="lg"
          variant="outline"
          onClick={() => {
            setMuted(!muted);
            if (!muted) turn.current?.stop();
          }}
        >
          {muted ? "Unmute" : "Mute"}
        </Button>
        <Button size="lg" variant="outline" onClick={() => setCam(!cam)}>
          {cam ? "Camera off" : "Camera on"}
        </Button>
        {cam && (
          <Button size="lg" variant="outline" className="md:hidden" onClick={() => setFront(!front)}>
            Flip camera
          </Button>
        )}
        <Button size="lg" variant="outline" disabled={!answering} onClick={() => cut.current?.()}>
          Interrupt
        </Button>
        <Button size="lg" variant="destructive" onClick={onEnd}>
          End call
        </Button>
      </div>
    </section>
  );
}
