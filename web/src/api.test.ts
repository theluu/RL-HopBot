import { afterEach, describe, expect, it, vi } from "vitest";
import { ACTIONS, actionLabel, detectMode, fetchLevels, liveLostMessage, openLive, stepAtFrame } from "./api";

const stages = [{ id: "1-1", world: 1, stage: 1, name: "Đồng cỏ xanh", world_name: "Đồng cỏ" }];

afterEach(() => vi.unstubAllGlobals());

function stubFetch(impl: (url: string, init?: RequestInit) => Promise<Response>) {
  const f = vi.fn(impl);
  vi.stubGlobal("fetch", f);
  return f;
}

describe("detectMode", () => {
  it("returns live when the server answers with stages", async () => {
    stubFetch(async () => new Response(JSON.stringify(stages), { status: 200 }));
    expect(await detectMode()).toBe("live");
  });

  it("returns static on network error", async () => {
    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await detectMode()).toBe("static");
  });

  it("returns static on 404", async () => {
    stubFetch(async () => new Response("not found", { status: 404 }));
    expect(await detectMode()).toBe("static");
  });

  it("returns static when the answer is not a stage list (e.g. an HTML page)", async () => {
    stubFetch(async () => new Response("<html></html>", { status: 200 }));
    expect(await detectMode()).toBe("static");
  });

  it("returns static on timeout", async () => {
    stubFetch(
      (_url, init) =>
        new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))),
    );
    expect(await detectMode(20)).toBe("static");
  });
});

describe("fetchLevels", () => {
  it("reads the API in live mode", async () => {
    const f = stubFetch(async () => new Response(JSON.stringify(stages)));
    expect(await fetchLevels("live")).toEqual(stages);
    expect(f.mock.calls[0][0]).toBe("api/levels");
  });

  it("explains what to do when there are no recordings yet", async () => {
    stubFetch(async () => new Response("<!doctype html><html></html>", { status: 200 }));
    await expect(fetchLevels("static")).rejects.toThrow(/make static/);
  });

  it("reads the recorded list in static mode", async () => {
    const f = stubFetch(async () => new Response(JSON.stringify(stages)));
    expect(await fetchLevels("static")).toEqual(stages);
    expect(f.mock.calls[0][0]).toBe("static-data/levels.json");
  });
});

describe("stepAtFrame", () => {
  const steps = [0, 5, 10, 15].map((t) => ({ t, action_name: "NOOP", probs: [], value: 0, coins: 0, x: 0, progress: 0, flag_get: false }));
  it("finds the step being shown at a video frame", () => {
    expect(stepAtFrame(steps, 0)?.t).toBe(0);
    expect(stepAtFrame(steps, 7)?.t).toBe(5);
    expect(stepAtFrame(steps, 10)?.t).toBe(10);
    expect(stepAtFrame(steps, 999)?.t).toBe(15);
  });
  it("returns undefined with no steps", () => {
    expect(stepAtFrame([], 3)).toBeUndefined();
  });
});

class FakeSocket {
  static last: FakeSocket;
  static OPEN = 1;
  readyState = 0; // CONNECTING
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  sent: string[] = [];
  constructor(public url: URL) {
    FakeSocket.last = this;
  }
  send(s: string) {
    this.sent.push(s);
  }
  close() {
    this.onclose?.({ code: 1006 });
  }
}

describe("openLive", () => {
  it("stopping before the socket opens is not reported as a lost server", () => {
    vi.stubGlobal("WebSocket", FakeSocket);
    const onError = vi.fn();
    const stop = openLive("1-1", { onStep: vi.fn(), onEnd: vi.fn(), onError });
    stop();
    expect(onError).not.toHaveBeenCalled();
  });

  it("a socket that drops mid-run is reported", () => {
    vi.stubGlobal("WebSocket", FakeSocket);
    const onError = vi.fn();
    openLive("1-1", { onStep: vi.fn(), onEnd: vi.fn(), onError });
    FakeSocket.last.onclose?.({ code: 1006 });
    expect(onError).toHaveBeenCalledOnce();
  });
});

describe("liveLostMessage", () => {
  it("only claims a switch to recordings when it happened", () => {
    expect(liveLostMessage("Mất kết nối.", true)).toBe("Mất kết nối. Đã chuyển sang bản ghi sẵn.");
    expect(liveLostMessage("Mất kết nối.", false)).toBe("Mất kết nối.");
  });
});

describe("actionLabel", () => {
  it("names the 7 actions in plain words, in model order", () => {
    expect(ACTIONS.map((a) => a.name)).toEqual(["NOOP", "LEFT", "RIGHT", "JUMP", "RIGHT_JUMP", "LEFT_JUMP", "RIGHT_RUN_JUMP"]);
    expect(actionLabel("NOOP")).toBe("Đứng yên");
    expect(actionLabel("RIGHT_RUN_JUMP")).toBe("Lấy đà nhảy xa");
  });
});
