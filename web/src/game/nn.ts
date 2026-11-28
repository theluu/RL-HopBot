/** The trained policy network, re-implemented in TypeScript (same maths as hopbot/model.py). */
import type { Observation } from "./observe";

export interface ModelMeta {
  tensors: Record<string, { shape: number[]; offset: number }>;
  count: number;
}

export interface Forward {
  conv1: Float32Array; // 16 x 11 x 19, after ReLU
  conv2: Float32Array; // 32 x 5 x 9, after ReLU
  hidden: Float32Array; // 256
  logits: Float32Array; // 7
  probs: Float32Array; // 7
  value: number;
}

export const LAYERS = [
  { name: "Lớp tích chập 1", detail: "16 bộ lọc 4×4, bước 2", shape: [16, 11, 19], params: 16 * 7 * 16 + 16 },
  { name: "Lớp tích chập 2", detail: "32 bộ lọc 3×3, bước 2", shape: [32, 5, 9], params: 32 * 16 * 9 + 32 },
  { name: "Lớp ẩn", detail: "1.440 + 6 số → 256 nơ-ron", shape: [256], params: 1446 * 256 + 256 },
  { name: "Actor", detail: "256 → 7 xác suất", shape: [7], params: 256 * 7 + 7 },
  { name: "Critic", detail: "256 → 1 giá trị", shape: [1], params: 257 },
];

function conv(input: Float32Array, c: number, h: number, w: number, weight: Float32Array, bias: Float32Array, o: number, k: number, s: number) {
  const ho = Math.floor((h - k) / s) + 1, wo = Math.floor((w - k) / s) + 1;
  const out = new Float32Array(o * ho * wo);
  for (let oc = 0; oc < o; oc++)
    for (let y = 0; y < ho; y++)
      for (let x = 0; x < wo; x++) {
        let sum = bias[oc];
        for (let ic = 0; ic < c; ic++)
          for (let ky = 0; ky < k; ky++) {
            const row = (ic * h + y * s + ky) * w + x * s;
            const wrow = ((oc * c + ic) * k + ky) * k;
            for (let kx = 0; kx < k; kx++) sum += input[row + kx] * weight[wrow + kx];
          }
        out[(oc * ho + y) * wo + x] = sum > 0 ? sum : 0;
      }
  return out;
}

function linear(input: Float32Array, weight: Float32Array, bias: Float32Array, out: number, relu: boolean) {
  const n = input.length;
  const y = new Float32Array(out);
  for (let i = 0; i < out; i++) {
    let s = bias[i];
    for (let j = 0; j < n; j++) s += weight[i * n + j] * input[j];
    y[i] = relu && s < 0 ? 0 : s;
  }
  return y;
}

export class Network {
  private t: Record<string, Float32Array> = {};

  constructor(readonly meta: ModelMeta, data: Float32Array) {
    for (const [name, { shape, offset }] of Object.entries(meta.tensors))
      this.t[name] = data.subarray(offset, offset + shape.reduce((a, b) => a * b, 1));
  }

  static async load(base = "static-data/"): Promise<Network> {
    const [meta, bin] = await Promise.all([fetch(base + "model.json").then((r) => r.json()), fetch(base + "model.bin").then((r) => r.arrayBuffer())]);
    return new Network(meta, new Float32Array(bin));
  }

  weight(name: string) {
    return this.t[name];
  }

  forward(grid: Float32Array, vec: Float32Array): Forward {
    const t = this.t;
    const conv1 = conv(grid, 7, 24, 40, t["conv.0.weight"], t["conv.0.bias"], 16, 4, 2);
    const conv2 = conv(conv1, 16, 11, 19, t["conv.2.weight"], t["conv.2.bias"], 32, 3, 2);
    const flat = new Float32Array(conv2.length + vec.length);
    flat.set(conv2);
    flat.set(vec, conv2.length);
    const hidden = linear(flat, t["fc.0.weight"], t["fc.0.bias"], 256, true);
    const logits = linear(hidden, t["actor.weight"], t["actor.bias"], 7, false);
    const value = linear(hidden, t["critic.weight"], t["critic.bias"], 1, false)[0];
    const m = Math.max(...logits);
    const e = logits.map((v) => Math.exp(v - m));
    const z = e.reduce((a, b) => a + b, 0);
    return { conv1, conv2, hidden, logits, probs: e.map((v) => v / z), value };
  }

  /** Greedy action, like the Python Player. */
  act(o: Observation): number {
    const { logits } = this.forward(o.grid, o.vec);
    let best = 0;
    for (let i = 1; i < logits.length; i++) if (logits[i] > logits[best]) best = i;
    return best;
  }
}
