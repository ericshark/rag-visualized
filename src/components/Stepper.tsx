import { useEffect, useRef } from "react";
import { STAGES } from "../stages";

interface Props {
  stage: number;
  playing: boolean;
  onStage: (i: number) => void;
  onPlay: () => void;
}

export function Stepper({ stage, playing, onStage, onPlay }: Props) {
  const listRef = useRef<HTMLOListElement>(null);
  // On narrow screens the list scrolls sideways; keep the current step visible.
  useEffect(() => {
    const list = listRef.current;
    const item = list?.children[stage] as HTMLElement | undefined;
    if (list && item && list.scrollWidth > list.clientWidth) {
      list.scrollTo({ left: item.offsetLeft - 8, behavior: "smooth" });
    }
  }, [stage]);
  return (
    <nav className="stepper" aria-label="Pipeline steps">
      <ol ref={listRef}>
        {STAGES.map((s, i) => (
          <li key={s.id} className={i < stage ? "is-done" : i === stage ? "is-current" : ""}>
            <button
              type="button"
              onClick={() => onStage(i)}
              aria-current={i === stage ? "step" : undefined}
            >
              <span className="step-num">{i + 1}</span>
              <span className="step-text">
                <span className="step-title">{s.title}</span>
                <span className="step-hint">{s.hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="play-btn" onClick={onPlay}>
        {playing ? "Pause" : stage === STAGES.length - 1 ? "Replay from start" : "Play through"}
      </button>
    </nav>
  );
}
