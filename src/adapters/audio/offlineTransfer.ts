/** 离线包网络传输：带进度、超时、可取消、失败重试的字节流下载 */

export interface FetchBytesOptions {
  onProgress?: (loaded: number, total: number | null, ratio: number | null) => void;
  signal?: AbortSignal;
  /** 网络错误时的额外重试次数（默认 2） */
  retries?: number;
  /** 单次请求超时（毫秒，默认 60s） */
  timeoutMs?: number;
}

export class FetchAbortedError extends Error {
  constructor() {
    super("ABORTED");
    this.name = "AbortError";
  }
}

function isAbortError(e: unknown): boolean {
  return (
    (e as { name?: string } | null)?.name === "AbortError" ||
    (e as { name?: string } | null)?.name === "FetchAbortedError" ||
    e instanceof FetchAbortedError
  );
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new FetchAbortedError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new FetchAbortedError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function fetchOnce(url: string, opts: FetchBytesOptions): Promise<Uint8Array> {
  if (typeof fetch !== "function") {
    throw new Error("FETCH_UNAVAILABLE");
  }
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutMs = opts.timeoutMs ?? 60000;
  let timedOut = false;
  const timer =
    controller && timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;
  const onAbort = () => controller?.abort();
  opts.signal?.addEventListener("abort", onAbort, { once: true });

  try {
    if (opts.signal?.aborted) throw new FetchAbortedError();
    const res = await fetch(url, { signal: controller?.signal });
    if (!res.ok) {
      throw new Error(`HTTP_${res.status}`);
    }
    const totalHeader = Number(res.headers?.get?.("content-length") ?? NaN);
    const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : null;

    const body = res.body as
      | { getReader?: () => { read: () => Promise<{ done: boolean; value?: Uint8Array }>; cancel?: () => Promise<void> } }
      | null
      | undefined;
    const reader = body && typeof body.getReader === "function" ? body.getReader() : null;

    if (!reader) {
      const buf = new Uint8Array(await res.arrayBuffer());
      opts.onProgress?.(buf.length, buf.length, 1);
      return buf;
    }

    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      if (opts.signal?.aborted) {
        await reader.cancel?.();
        throw new FetchAbortedError();
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.length) {
        chunks.push(value);
        loaded += value.length;
        opts.onProgress?.(loaded, total, total ? Math.min(1, loaded / total) : null);
      }
    }
    const out = new Uint8Array(loaded);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return out;
  } catch (e) {
    if (opts.signal?.aborted || isAbortError(e)) {
      throw new FetchAbortedError();
    }
    if (timedOut) {
      throw new Error("TIMEOUT");
    }
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
    opts.signal?.removeEventListener("abort", onAbort);
  }
}

/**
 * 下载二进制资源并上报进度；网络类错误按指数退避重试，取消/HTTP 4xx 不重试。
 */
export async function fetchBytesWithProgress(
  url: string,
  opts: FetchBytesOptions = {}
): Promise<Uint8Array> {
  const retries = opts.retries ?? 2;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fetchOnce(url, opts);
    } catch (e) {
      lastErr = e;
      if (e instanceof FetchAbortedError || opts.signal?.aborted) {
        throw new FetchAbortedError();
      }
      const msg = e instanceof Error ? e.message : String(e);
      // 明确的服务端错误不重试（404 等）
      if (/^HTTP_4\d\d$/.test(msg)) throw e;
      if (attempt < retries) {
        await sleep(500 * Math.pow(2, attempt), opts.signal);
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("FETCH_FAILED");
}

/** 计算 SHA-256（十六进制小写）；非安全上下文没有 crypto.subtle 时返回 null（跳过校验不阻断） */
export async function sha256Hex(bytes: Uint8Array): Promise<string | null> {
  const subtle = typeof globalThis !== "undefined" ? globalThis.crypto?.subtle : undefined;
  if (!subtle || typeof subtle.digest !== "function") return null;
  try {
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const digest = await subtle.digest("SHA-256", copy.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}
