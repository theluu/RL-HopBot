import { useEffect, useRef } from "react";
import { ACTION_BUTTONS, FRAME_SKIP } from "../game/actions";
import { Game } from "../game/engine";
import { Fx } from "../game/fx";
import { loadLevel } from "../game/levels";
import { reducedMotion, startLoop } from "../game/loop";

/** Replays a list of AI actions on a small canvas, looping, only while visible. */
export function ClipView({ level, actions, label }: { level: string; actions: number[]; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const lv = loadLevel(level);
    const fx = new Fx(true);
    let game = new Game(lv);
    fx.snap(game);
    let k = 0;
    let pause = 0;
    let visible = false;
    const still = reducedMotion();
    const tick = () => {
      if (!visible || still) return;
      if (pause > 0) {
        if (--pause === 0) {
          game = new Game(lv);
          fx.snap(game);
          k = 0;
        }
      } else {
        const i = Math.floor(k / FRAME_SKIP);
        if (i < actions.length && !game.done) {
          game.tick(ACTION_BUTTONS[actions[i]]);
          k++;
        } else pause = 90;
      }
      fx.update(game);
    };
    const stop = startLoop(canvas, tick, () => ({ game, fx }));
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    return () => {
      stop();
      io.disconnect();
    };
  }, [level, actions]);
  return <canvas ref={ref} aria-label={label} />;
}
