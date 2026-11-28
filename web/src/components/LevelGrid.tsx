import type { Level } from "../types";

interface Props {
  levels: Level[];
  selected: Level | null;
  onSelect: (l: Level) => void;
}

export function LevelGrid({ levels, selected, onSelect }: Props) {
  const worlds = [...new Set(levels.map((l) => l.world))];
  return (
    <nav className="stages" aria-label="Chọn màn">
      <h2>Chọn màn</h2>
      <div className="worlds">
        {worlds.map((w) => {
          const inWorld = levels.filter((l) => l.world === w);
          return (
            <div className={`world world-${w}`} key={w}>
              <span className="world-name">{inWorld[0].world_name}</span>
              <div className="world-stages">
                {inWorld.map((l) => (
                  <button key={l.id} className="stage-btn" aria-pressed={selected?.id === l.id} onClick={() => onSelect(l)}>
                    <span className="stage-id">{l.id}</span>
                    <span className="stage-name">{l.name}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </nav>
  );
}
