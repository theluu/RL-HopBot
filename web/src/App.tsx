import { useEffect, useState } from "react";
import { detectMode, fetchLevels } from "./api";
import { About } from "./components/About";
import { GamePlayer } from "./components/GamePlayer";
import { Journey } from "./components/Journey";
import { PlayYourself } from "./components/PlayYourself";
import { SoundControls } from "./components/SoundControls";
import { LevelGrid } from "./components/LevelGrid";
import type { Level, Mode } from "./types";

export default function App() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [stages, setStages] = useState<Level[]>([]);
  const [selected, setSelected] = useState<Level | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"watch" | "play">("watch");

  async function load(m: Mode): Promise<boolean> {
    try {
      const list = await fetchLevels(m);
      setMode(m);
      setStages(list);
      setSelected((cur) => list.find((s) => s.id === cur?.id) ?? list[0] ?? null);
      setError(null);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    }
  }

  useEffect(() => {
    detectMode().then(load);
  }, []);

  return (
    <div className="page">
      <header className="masthead">
        <h1>HopBot tự học vượt màn</h1>
        <p className="lede">
          HopBot là một chú robot trong game đi cảnh tự làm. Không ai dạy nó cách chơi: một mạng nơ-ron tự thử hàng
          triệu lần trong 2 giờ, theo thuật toán PPO, cho tới khi qua được cả 8 màn. Chọn một màn để xem nó chơi.
        </p>
        <SoundControls />
        {mode && (
          <p className={`mode mode-${mode}`} role="status">
            {mode === "live" ? "Model đang chạy trực tiếp trên máy này" : "Đang phát bản ghi sẵn"}
          </p>
        )}
      </header>

      {error && <p className="error">{error}</p>}

      {selected && mode && (
        <div className="tabs" role="tablist" aria-label="Chế độ">
          <button role="tab" aria-selected={tab === "watch"} className="tab" onClick={() => setTab("watch")}>
            Xem AI chơi
          </button>
          <button role="tab" aria-selected={tab === "play"} className="tab" onClick={() => setTab("play")}>
            Tự chơi và đua với AI
          </button>
        </div>
      )}

      {selected && mode && tab === "watch" && (
        <GamePlayer key={`${mode}-${selected.id}`} stage={selected} mode={mode} onLiveLost={() => load("static")} />
      )}
      {selected && tab === "play" && <PlayYourself key={selected.id} level={selected} />}

      {stages.length > 0 && <LevelGrid levels={stages} selected={selected} onSelect={setSelected} />}

      <Journey levels={stages} />

      <About />
    </div>
  );
}
