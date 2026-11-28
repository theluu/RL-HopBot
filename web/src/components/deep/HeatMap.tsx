import { useEffect, useRef } from "react";

/** Draws a w×h block of numbers as coloured cells. mode "seq": 0 → pale, max → teal; "div": negative red, positive teal. */
export function HeatMap({ data, w, h, offset = 0, mode = "seq", max, label, scale = 4 }: {
  data: Float32Array; w: number; h: number; offset?: number; mode?: "seq" | "div"; max?: number; label?: string; scale?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(w, h);
    let m = max ?? 0;
    if (max === undefined) for (let i = 0; i < w * h; i++) m = Math.max(m, Math.abs(data[offset + i]));
    m = m || 1;
    for (let i = 0; i < w * h; i++) {
      const v = data[offset + i] / m;
      let r: number, g: number, b: number;
      if (mode === "seq") {
        const t = Math.min(1, Math.max(0, v));
        [r, g, b] = [247 - t * 226, 250 - t * 108, 247 - t * 120];
      } else if (v >= 0) {
        const t = Math.min(1, v);
        [r, g, b] = [247 - t * 226, 250 - t * 108, 247 - t * 120];
      } else {
        const t = Math.min(1, -v);
        [r, g, b] = [247 - t * 30, 250 - t * 180, 247 - t * 200];
      }
      img.data.set([r, g, b, 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
  }, [data, w, h, offset, mode, max]);
  return (
    <figure className="heat">
      <canvas ref={ref} width={w} height={h} style={{ width: w * scale, height: h * scale }} aria-label={label} />
      {label && <figcaption>{label}</figcaption>}
    </figure>
  );
}
