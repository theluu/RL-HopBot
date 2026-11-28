import { ACTIONS, actionLabel } from "../api";
import type { StepData } from "../types";

/** The 7 actions as keys that light up with the agent's choice, plus how sure it is about each. */
export function ActionPanel({ step }: { step: StepData | null }) {
  const chosen = step?.action_name;
  return (
    <div className="actions">
      <div className="keys" role="img" aria-label={`Đang chọn: ${chosen ? actionLabel(chosen) : "chưa có"}`}>
        {ACTIONS.map((a) => (
          <span key={a.name} className={a.name === chosen ? "key on" : "key"} title={a.label}>
            {a.icon}
          </span>
        ))}
      </div>
      <p className="now">{chosen ? actionLabel(chosen) : "Bấm Chơi để bắt đầu"}</p>
      <ol className="policy" aria-label="Xác suất của 7 hành động">
        {ACTIONS.map((a, i) => {
          const p = step?.probs[i] ?? 0;
          return (
            <li key={a.name} className={a.name === chosen ? "best" : ""}>
              <span className="policy-name">{a.label}</span>
              <span className="bar">
                <span style={{ width: `${(p * 100).toFixed(1)}%` }} />
              </span>
              <span className="pct">{Math.round(p * 100)}%</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
