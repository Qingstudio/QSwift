import { isH5Runtime } from "./platform";
import { cancelTts } from "./tts";

export type Mp3PlayOpts = {
  onEnded?: () => void;
  /** 播放倍速（音标课堂通关 0.8x 等），默认 1 */
  rate?: number;
};

export type InnerAudioFactory = () => UniApp.InnerAudioContext;

export type HtmlAudioFactory = () => HTMLAudioElement;

const defaultInnerFactory: InnerAudioFactory = () => {
  if (typeof uni === "undefined" || typeof uni.createInnerAudioContext !== "function") {
    throw new Error("INNER_AUDIO_UNAVAILABLE");
  }
  return uni.createInnerAudioContext();
};

const defaultHtmlFactory: HtmlAudioFactory = () => new Audio();

/**
 * 全局单例播放器：切词仅 stop + 换 src（SPEC §4.4）
 */
export class SingletonPlayer {
  private inner: UniApp.InnerAudioContext | null = null;
  private html: HTMLAudioElement | null = null;
  private innerCreateCount = 0;

  constructor(
    private readonly innerFactory: InnerAudioFactory = defaultInnerFactory,
    private readonly htmlFactory: HtmlAudioFactory = defaultHtmlFactory
  ) {}

  get innerInstanceCreateCount(): number {
    return this.innerCreateCount;
  }

  private ensureInner(): UniApp.InnerAudioContext {
    if (!this.inner) {
      this.inner = this.innerFactory();
      this.innerCreateCount += 1;
    }
    return this.inner;
  }

  private ensureHtml(): HTMLAudioElement {
    if (!this.html) {
      this.html = this.htmlFactory();
    }
    return this.html;
  }

  stop(): void {
    cancelTts();
    if (isH5Runtime() && this.html) {
      try {
        this.html.pause();
        this.html.currentTime = 0;
        this.html.removeAttribute("src");
        this.html.load();
      } catch {
        /* ignore */
      }
    }
    if (this.inner) {
      try {
        this.detachInnerHandlers(this.inner);
        this.inner.stop();
      } catch {
        /* ignore */
      }
    }
  }

  private detachInnerHandlers(ctx: UniApp.InnerAudioContext): void {
    try {
      const detachable = ctx as unknown as {
        offEnded?: () => void;
        offError?: () => void;
        offPlay?: () => void;
        offStop?: () => void;
      };
      detachable.offEnded?.();
      detachable.offError?.();
      detachable.offPlay?.();
      detachable.offStop?.();
    } catch {
      /* ignore */
    }
  }

  playMp3(src: string, opts?: Mp3PlayOpts): Promise<boolean> {
    return new Promise((resolve) => {
      this.stop();

      if (isH5Runtime()) {
        const el = this.ensureHtml();
        const onEnded = () => {
          cleanup();
          opts?.onEnded?.();
          resolve(true);
        };
        const onError = () => {
          cleanup();
          resolve(false);
        };
        const cleanup = () => {
          el.removeEventListener("ended", onEnded);
          el.removeEventListener("error", onError);
        };
        el.addEventListener("ended", onEnded);
        el.addEventListener("error", onError);
        try {
          el.playbackRate = opts?.rate ?? 1;
        } catch {
          /* ignore */
        }
        el.src = src;
        const p = el.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {
            cleanup();
            resolve(false);
          });
        }
        return;
      }

      try {
        const ctx = this.ensureInner();
        this.detachInnerHandlers(ctx);
        let settled = false;
        const settle = (ok: boolean) => {
          if (settled) return;
          settled = true;
          clearTimeout(watchdog);
          this.detachInnerHandlers(ctx);
          if (ok) {
            opts?.onEnded?.();
          }
          resolve(ok);
        };
        const endedHandler = () => settle(true);
        const errorHandler = () => settle(false);
        /** 部分 Android 机型 onEnded 不稳定，避免领读/验收卡住 */
        const watchdog = setTimeout(() => {
          try {
            ctx.stop();
          } catch {
            /* ignore */
          }
          settle(true);
        }, 12000);
        ctx.onEnded(endedHandler);
        ctx.onError(errorHandler);
        try {
          ctx.stop();
        } catch {
          /* ignore */
        }
        /** 同一词连读两遍须重置 src，否则部分 Android 只播一次 */
        const prev = ctx.src;
        if (prev) {
          ctx.src = "";
        }
        ctx.src = src;
        try {
          ctx.playbackRate = opts?.rate ?? 1;
        } catch {
          /* ignore */
        }
        const startPlay = () => {
          try {
            ctx.play();
          } catch {
            settle(false);
          }
        };
        if (prev && prev === src) {
          setTimeout(startPlay, 48);
        } else {
          startPlay();
        }
      } catch {
        resolve(false);
      }
    });
  }

  /** 测试用：销毁引用，不调用 destroy（生产禁止 per 词 destroy） */
  resetForTests(): void {
    this.stop();
    this.inner = null;
    this.html = null;
    this.innerCreateCount = 0;
  }
}