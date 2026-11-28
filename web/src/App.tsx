import { useEffect, useState } from "react";
import { detectMode, fetchLevels } from "./api";
import { About } from "./components/About";
import { GamePlayer } from "./components/GamePlayer";
import { Journey } from "./components/Journey";
import { LevelGrid } from "./components/LevelGrid";
import type { Level, Mode } from "./types";

export default function App() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [stages, setStages] = useState<Level[]>([]);
  const [selected, setSelected] = useState<Level | null>(null);
  const [error, setError] = useState<string | null>(null);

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
        {mode && (
          <p className={`mode mode-${mode}`} role="status">
            {mode === "live" ? "Model đang chạy trực tiếp trên máy này" : "Đang phát bản ghi sẵn"}
          </p>
        )}
      </header>

      {error && <p className="error">{error}</p>}

      {selected && mode && (
        <GamePlayer key={`${mode}-${selected.id}`} stage={selected} mode={mode} onLiveLost={() => load("static")} />
      )}

      {stages.length > 0 && <LevelGrid levels={stages} selected={selected} onSelect={setSelected} />}

      <Journey levels={stages} />

      <About />
    </div>
  );
}
