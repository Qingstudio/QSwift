import type { PronunciationAccent } from "@/utils/pronunciation";
import { ttsLangForAccent } from "@/utils/pronunciation";
import { cancelAndroidSystemTts, speakAndroidSystemTts } from "./androidTts";
import { isAppRuntime, isH5Runtime } from "./platform";

export type SpeakWordOpts = {
  onEnded?: () => void;
  accent?: PronunciationAccent;
  /** 0.1–2.0，默认 0.95 */
  rate?: number;
};

function logTts(msg: string, detail?: unknown): void {
  console.info(`[audio-tts] ${msg}`, detail ?? "");
}

/** 极弱占位哔声（ARBITRATION C07：仅无 TTS 时） */
function playBeepPlaceholder(): void {
  if (typeof window === "undefined") return;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 440;
    gain.gain.value = 0.03;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
    osc.onended = () => void ctx.close();
  } catch {
    /* ignore */
  }
}

export function speakWord(text: string, opts?: SpeakWordOpts): Promise<void> {
  const onEnded = opts?.onEnded;
  const lang = ttsLangForAccent(opts?.accent ?? "us");

  return new Promise((resolve) => {
    const finish = () => {
      onEnded?.();
      resolve();
    };

    if (isH5Runtime() && typeof window !== "undefined" && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang;
        utter.rate = opts?.rate ?? 0.95;
        utter.onend = () => finish();
        utter.onerror = () => {
          logTts("speechSynthesis error");
          playBeepPlaceholder();
          finish();
        };
        window.speechSynthesis.speak(utter);
        return;
      } catch (e) {
        logTts("speechSynthesis threw", e);
      }
    }

    if (isAppRuntime() && typeof uni !== "undefined") {
      try {
        const g = globalThis as unknown as {
          speechSynthesis?: SpeechSynthesis;
        };
        if (g.speechSynthesis) {
          g.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = lang;
          utter.rate = opts?.rate ?? 0.95;
          utter.onend = () => finish();
          utter.onerror = () => {
            logTts("app WebView speechSynthesis error, try android TTS");
            void speakAndroidSystemTts(text, finish, opts?.accent ?? "us");
          };
          g.speechSynthesis.speak(utter);
          return;
        }
      } catch (e) {
        logTts("app WebView speech threw", e);
      }

      void speakAndroidSystemTts(text, finish, opts?.accent ?? "us");
      return;
    }

    logTts(`TTS fallback speak: ${text}`);
    playBeepPlaceholder();
    finish();
  });
}

export function cancelTts(): void {
  if (typeof window !== "undefined" && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
  const g = globalThis as { speechSynthesis?: SpeechSynthesis };
  if (g.speechSynthesis) {
    try {
      g.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
  cancelAndroidSystemTts();
}