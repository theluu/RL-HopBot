import type { Level, LiveEnd, LiveStep, Mode, Recording, StepData } from "./types";

const STATIC_DIR = "static-data";

function isLevelList(x: unknown): x is Level[] {
  return Array.isArray(x) && x.every((s) => s && typeof s.id === "string" && typeof s.world === "number");
}

/** "live" when the Python server is reachable, otherwise "static" (pre-recorded videos). */
export async function detectMode(timeoutMs = 1500): Promise<Mode> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch("api/levels", { signal: ctrl.signal });
    if (!res.ok) return "static";
    return isLevelList(await res.json()) ? "live" : "static";
  } catch {
    return "static";
  } finally {
    clearTimeout(timer);
  }
}

const NO_RECORDINGS =
  "Không kết nối được server và chưa có bản ghi sẵn. Chạy `make dev` để xem trực tiếp, hoặc `make static` để tạo bản ghi.";

export async function fetchLevels(mode: Mode): Promise<Level[]> {
  const res = await fetch(mode === "live" ? "api/levels" : `${STATIC_DIR}/levels.json`);
  const data: unknown = res.ok ? await res.json().catch(() => null) : null;
  if (isLevelList(data)) return data;
  throw new Error(mode === "static" ? NO_RECORDINGS : `Server trả về dữ liệu không hợp lệ (${res.status}).`);
}

export const videoUrl = (level: Level) => `${STATIC_DIR}/${level.world}_${level.stage}.mp4`;

export async function fetchRecording(level: Level): Promise<Recording> {
  const res = await fetch(`${STATIC_DIR}/${level.world}_${level.stage}.json`);
  if (!res.ok) throw new Error(`Không tải được dữ liệu màn ${level.id} (${res.status})`);
  return res.json();
}

/** The step whose frames are on screen at video frame `frame` (steps sorted by t). */
export function stepAtFrame(steps: StepData[], frame: number): StepData | undefined {
  let lo = 0;
  let hi = steps.length - 1;
  let found: StepData | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (steps[mid].t <= frame) {
      found = steps[mid];
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** The agent's 7 actions, in model output order, with what they mean in plain words. */
export const ACTIONS: { name: string; icon: string; label: string }[] = [
  { name: "NOOP", icon: "·", label: "Đứng yên" },
  { name: "LEFT", icon: "←", label: "Sang trái" },
  { name: "RIGHT", icon: "→", label: "Sang phải" },
  { name: "JUMP", icon: "↑", label: "Nhảy" },
  { name: "RIGHT_JUMP", icon: "↗", label: "Nhảy sang phải" },
  { name: "LEFT_JUMP", icon: "↖", label: "Nhảy sang trái" },
  { name: "RIGHT_RUN_JUMP", icon: "⇗", label: "Lấy đà nhảy xa" },
];

export function actionLabel(name: string): string {
  return ACTIONS.find((a) => a.name === name)?.label ?? name;
}

export function liveLostMessage(message: string, switchedToRecordings: boolean): string {
  return switchedToRecordings ? `${message} Đã chuyển sang bản ghi sẵn.` : message;
}

export interface LiveHandlers {
  onStep: (m: LiveStep) => void;
  onEnd: (m: LiveEnd) => void;
  onError: (message: string) => void;
}

/** Start a live run; returns a function that stops it. */
export function openLive(levelId: string, h: LiveHandlers): () => void {
  const url = new URL(`ws/play/${levelId}`, location.href);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(url);
  let ended = false;
  let stopped = false;
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data) as LiveStep | LiveEnd;
    if (m.type === "end") {
      ended = true;
      h.onEnd(m);
    } else h.onStep(m);
  };
  ws.onclose = (ev) => {
    if (ended || stopped) return;
    if (ev.code === 4404) h.onError(`Không có màn ${levelId}.`);
    else if (ev.code !== 1000) h.onError("Mất kết nối với server. Kiểm tra xem \`make dev\` còn chạy không.");
  };
  return () => {
    stopped = true;
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ cmd: "stop" }));
    else ws.close();
  };
}
