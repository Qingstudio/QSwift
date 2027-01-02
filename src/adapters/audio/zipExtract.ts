import { Unzip, UnzipInflate } from "fflate";

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

export interface ExtractZipOptions {
  /** 只解出匹配的条目（其余直接丢弃，减少内存峰值） */
  filter?: (name: string) => boolean;
  /** 已消费的压缩字节 / 总字节，用于解压进度条（0~1） */
  onProgress?: (ratio: number) => void;
  /** 每推送多少字节让出一次事件循环（默认 64KB） */
  chunkSize?: number;
}

export interface ExtractZipResult {
  matched: number;
  skipped: number;
}

/**
 * 流式解压 zip：按小块喂给 fflate 的 Unzip，逐条回调已完整解出的文件，
 * 调用方可在 onEntry 里 await 写入 Cache Storage —— 内存里同时只留少量条目。
 * 纯 JS 实现（fflate，MIT），零原生依赖，H5 / App WebView 通用。
 */
export async function extractZipEntries(
  bytes: Uint8Array,
  onEntry: (entry: ZipEntry) => Promise<void> | void,
  opts: ExtractZipOptions = {}
): Promise<ExtractZipResult> {
  const chunkSize = opts.chunkSize ?? 64 * 1024;
  const filter = opts.filter ?? (() => true);
  let matched = 0;
  let skipped = 0;

  // 解压完成的条目先入队，主循环在每次 push 后按顺序 await 消费
  const queue: ZipEntry[] = [];

  const unzip = new Unzip((file) => {
    if (!filter(file.name)) {
      skipped += 1;
      // 仍需消费流，避免解析中断
      file.ondata = () => {};
      file.start();
      return;
    }
    const acc: { name: string; chunks: Uint8Array[] } = { name: file.name, chunks: [] };
    file.ondata = (err, data, final) => {
      if (err) {
        throw err;
      }
      if (data && data.length) {
        acc.chunks.push(data);
      }
      if (final) {
        queue.push({ name: acc.name, data: concatChunks(acc.chunks) });
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);

  const total = bytes.length || 1;

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const end = Math.min(bytes.length, offset + chunkSize);
    const isLast = end >= bytes.length;
    unzip.push(bytes.subarray(offset, end), isLast);
    while (queue.length > 0) {
      const entry = queue.shift()!;
      matched += 1;
      await onEntry(entry);
    }
    opts.onProgress?.(Math.min(1, end / total));
    // 让出事件循环，避免长任务卡住 UI（取消操作才有机会生效）
    await yieldToLoop();
  }
  if (bytes.length === 0) {
    throw new Error("EMPTY_ZIP");
  }
  return { matched, skipped };
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  if (chunks.length === 1) return chunks[0];
  let size = 0;
  for (const c of chunks) size += c.length;
  const out = new Uint8Array(size);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

function yieldToLoop(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof setTimeout === "function") {
      setTimeout(resolve, 0);
    } else {
      resolve();
    }
  });
}
