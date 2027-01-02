import type { PronunciationAccent } from "@/utils/pronunciation";
import { isAppRuntime } from "./platform";

let androidTts: PlusAndroidTts | null = null;
let androidTtsAccent: PronunciationAccent | null = null;

interface PlusAndroidTts {
  speak: (text: string, accent: PronunciationAccent) => void;
  stop: () => void;
}

function estimateSpeechMs(text: string): number {
  return Math.min(4500, 280 + text.length * 85);
}

function localeForAccent(accent: PronunciationAccent): "us" | "uk" {
  return accent === "uk" ? "uk" : "us";
}

/**
 * Android 系统 TextToSpeech（WebView speechSynthesis 不可用时的 App 末级兜底）。
 * 依赖 5+ Runtime，仅在真机 App 环境调用。
 */
export function speakAndroidSystemTts(
  text: string,
  onEnded?: () => void,
  accent: PronunciationAccent = "us"
): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      onEnded?.();
      resolve();
    };

    if (!isAppRuntime() || typeof plus === "undefined" || !plus.android) {
      finish();
      return;
    }

    const doSpeak = (tts: PlusAndroidTts) => {
      try {
        tts.speak(text, accent);
        setTimeout(finish, estimateSpeechMs(text));
      } catch (e) {
        console.info("[audio-tts] android speak threw", e);
        finish();
      }
    };

    const ready = () => {
      if (!androidTts) {
        finish();
        return;
      }
      doSpeak(androidTts);
    };

    if (androidTts && androidTtsAccent === accent) {
      ready();
      return;
    }

    if (androidTts && androidTtsAccent !== accent) {
      androidTts = null;
      androidTtsAccent = null;
    }

    try {
      createAndroidTts(accent, (ok, tts) => {
        if (ok && tts) {
          androidTts = tts;
          androidTtsAccent = accent;
          doSpeak(tts);
        } else {
          finish();
        }
      });
    } catch (e) {
      console.info("[audio-tts] android TTS init threw", e);
      finish();
    }
  });
}

export function cancelAndroidSystemTts(): void {
  try {
    androidTts?.stop();
  } catch {
    /* ignore */
  }
}

function createAndroidTts(
  accent: PronunciationAccent,
  onReady: (ok: boolean, tts: PlusAndroidTts | null) => void
): void {
  const main = plus.android.runtimeMainActivity();
  const TextToSpeech = plus.android.importClass("android.speech.tts.TextToSpeech") as unknown as {
    new (context: unknown, listener: unknown): {
      setLanguage: (locale: unknown) => number;
      speak: (text: string, queue: number, params: unknown, utteranceId: string) => number;
      stop: () => void;
    };
    SUCCESS: number;
    QUEUE_FLUSH: number;
  };
  const Locale = plus.android.importClass("java.util.Locale") as unknown as { US: unknown; UK: unknown };

  const engine = new TextToSpeech(
    main,
    plus.android.implements("android.speech.tts.TextToSpeech$OnInitListener", {
      onInit: (status: number) => {
        const ok = status === TextToSpeech.SUCCESS;
        if (!ok) {
          onReady(false, null);
          return;
        }
        try {
          const loc = localeForAccent(accent) === "uk" ? Locale.UK : Locale.US;
          engine.setLanguage(loc);
          onReady(true, {
            speak(text: string, speakAccent: PronunciationAccent) {
              const useLoc = localeForAccent(speakAccent) === "uk" ? Locale.UK : Locale.US;
              engine.setLanguage(useLoc);
              engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "minimalist_vocab");
            },
            stop() {
              engine.stop();
            },
          });
        } catch {
          onReady(false, null);
        }
      },
    })
  );
}