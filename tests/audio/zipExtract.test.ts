import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { extractZipEntries, type ZipEntry } from "../../src/adapters/audio/zipExtract";

function makeZip(withDeflate: boolean): Uint8Array {
  return zipSync(
    {
      "a_111111.mp3": strToU8("mp3-a-payload"),
      "b_222222.mp3": strToU8("mp3-b-payload-longer-than-one-chunk"),
      "readme.txt": strToU8("ignored"),
    },
    { level: withDeflate ? 6 : 0 }
  );
}

describe("extractZipEntries", () => {
  it("流式解压按分块产出所有 mp3 条目（store 模式）", async () => {
    const entries: ZipEntry[] = [];
    const res = await extractZipEntries(
      makeZip(false),
      (entry) => {
        entries.push(entry);
      },
      { filter: (n) => n.endsWith(".mp3"), chunkSize: 16 }
    );
    expect(res.matched).toBe(2);
    expect(res.skipped).toBe(1);
    expect(entries.map((e) => e.name)).toEqual(["a_111111.mp3", "b_222222.mp3"]);
    const text = (e: ZipEntry) => new TextDecoder().decode(e.data);
    expect(text(entries[0])).toBe("mp3-a-payload");
    expect(text(entries[1])).toBe("mp3-b-payload-longer-than-one-chunk");
  });

  it("deflate 压缩条目同样可解出且内容一致", async () => {
    const entries: ZipEntry[] = [];
    await extractZipEntries(
      makeZip(true),
      (entry) => {
        entries.push(entry);
      },
      { filter: (n) => n.endsWith(".mp3"), chunkSize: 24 }
    );
    expect(entries).toHaveLength(2);
    expect(new TextDecoder().decode(entries[1].data)).toBe(
      "mp3-b-payload-longer-than-one-chunk"
    );
  });

  it("过滤非音频条目并上报解压进度（结尾到达 1）", async () => {
    const seen: string[] = [];
    let lastProgress = 0;
    const res = await extractZipEntries(
      makeZip(false),
      async (entry) => {
        // 模拟逐条异步写入缓存
        await Promise.resolve();
        seen.push(entry.name);
      },
      {
        filter: (n) => n.startsWith("a_"),
        chunkSize: 12,
        onProgress: (r) => {
          lastProgress = r;
        },
      }
    );
    expect(seen).toEqual(["a_111111.mp3"]);
    expect(res.matched).toBe(1);
    expect(res.skipped).toBe(2);
    expect(lastProgress).toBe(1);
  });
});
