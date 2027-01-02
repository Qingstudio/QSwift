import { describe, expect, it, vi } from "vitest";
import { SingletonPlayer } from "../../src/adapters/audio/singletonPlayer";

describe("SingletonPlayer", () => {
  it("creates inner audio context only once", () => {
    const factory = vi.fn(() => {
      return {
        stop: vi.fn(),
        play: vi.fn(),
        onEnded: vi.fn(),
        offEnded: vi.fn(),
        offError: vi.fn(),
        offPlay: vi.fn(),
        offStop: vi.fn(),
        onError: vi.fn(),
        src: "",
        playbackRate: 1,
      } as unknown as UniApp.InnerAudioContext;
    });

    const p = new SingletonPlayer(factory);
    p.stop();
    p.stop();
    expect(factory).toHaveBeenCalledTimes(0);

    void p.playMp3("file://a.mp3");
    void p.playMp3("file://b.mp3");
    expect(factory).toHaveBeenCalledTimes(1);
    expect(p.innerInstanceCreateCount).toBe(1);
  });

  it("applies playbackRate to the shared inner audio context", async () => {
    const ctx = {
      stop: vi.fn(),
      play: vi.fn(),
      onEnded: vi.fn(),
      offEnded: vi.fn(),
      offError: vi.fn(),
      offPlay: vi.fn(),
      offStop: vi.fn(),
      onError: vi.fn(),
      onTimeUpdate: vi.fn(),
      offTimeUpdate: vi.fn(),
      src: "",
      playbackRate: 1,
    } as unknown as UniApp.InnerAudioContext & { playbackRate: number };
    const p = new SingletonPlayer(() => ctx);
    void p.playMp3("file://slow.mp3", { rate: 0.8 });
    await Promise.resolve();
    expect(ctx.playbackRate).toBe(0.8);
  });
});