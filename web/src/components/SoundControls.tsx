import { useEffect, useState } from "react";
import { sound } from "../game/audio";

/** Toggles for sound effects and music, plus volume. Remembered in the browser. */
export function SoundControls() {
  const [s, setS] = useState(sound.settings);
  useEffect(() => sound.subscribe(setS), []);
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  return (
    <div className="sound" role="group" aria-label="Âm thanh">
      <button className="chip" aria-pressed={s.sfx} onClick={() => sound.set({ sfx: !s.sfx })}>
        {s.sfx ? "🔊" : "🔇"} Hiệu ứng
      </button>
      <button className="chip" aria-pressed={s.music} onClick={() => sound.set({ music: !s.music })}>
        ♪ Nhạc nền
      </button>
      <label className="volume">
        <span className="visually-hidden">Âm lượng</span>
        <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => sound.set({ volume: Number(e.target.value) })} aria-label="Âm lượng" />
      </label>
    </div>
  );
}
