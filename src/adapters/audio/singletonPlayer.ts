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
  /** H5 当前挂载的 ended/error 监听引用，stop 时显式移除，避免打断后旧回调滞留 */
  private htmlEndedHandler: (() => void) | null = null;
  private htmlErrorHandler: (() => void) | null = null;
  /** 当前 audio 元素使用的 blob: ObjectURL，换曲/停止时 revoke，防止长时间学习累积内存 */
  private htmlObjectUrl: string | null = null;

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

  /** 释放并清空当前记录的 H5 blob: ObjectURL（http/data 地址不处理） */
  private releaseHtmlObjectUrl(): void {
    const url = this.htmlObjectUrl;
    this.htmlObjectUrl = null;
    if (
      url &&
      url.startsWith("blob:") &&
      typeof URL !== "undefined" &&
      typeof URL.revokeObjectURL === "function"
    ) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
    }
  }

  stop(): void {
    cancelTts();
    if (isH5Runtime() && this.html) {
      try {
        this.html.pause();
        if (this.htmlEndedHandler) {
          this.html.removeEventListener("ended", this.htmlEndedHandler);
          this.htmlEndedHandler = null;
        }
        if (this.htmlErrorHandler) {
          this.html.removeEventListener("error", this.htmlErrorHandler);
          this.htmlErrorHandler = null;
        }
        this.html.currentTime = 0;
        this.html.removeAttribute("src");
        this.html.load();
      } catch {
        /* ignore */
      }
      this.releaseHtmlObjectUrl();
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
        // 本曲独占的 blob 地址：终态/换曲时精确释放，不影响新曲的 URL
        const objectUrl = src.startsWith("blob:") ? src : null;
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
          if (this.htmlEndedHandler === onEnded) this.htmlEndedHandler = null;
          if (this.htmlErrorHandler === onError) this.htmlErrorHandler = null;
          if (objectUrl && this.htmlObjectUrl === objectUrl) {
            this.htmlObjectUrl = null;
            if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
              try {
                URL.revokeObjectURL(objectUrl);
              } catch {
                /* ignore */
              }
            }
          }
        };
        this.htmlEndedHandler = onEnded;
        this.htmlErrorHandler = onError;
        el.addEventListener("ended", onEnded);
        el.addEventListener("error", onError);
        try {
          el.playbackRate = opts?.rate ?? 1;
          // 降速时保持音高，避免 0.75–0.95× 听起来闷、发颤
          const pitchEl = el as HTMLAudioElement & {
            preservesPitch?: boolean;
            webkitPreservesPitch?: boolean;
            mozPreservesPitch?: boolean;
          };
          pitchEl.preservesPitch = true;
          pitchEl.webkitPreservesPitch = true;
          pitchEl.mozPreservesPitch = true;
        } catch {
          /* ignore */
        }
        el.src = src;
        this.htmlObjectUrl = objectUrl;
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