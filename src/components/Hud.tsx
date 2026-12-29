import type { Snapshot } from '../game/engine.ts';
import { GhostIcon, PauseIcon } from './icons.tsx';

interface Props {
  snapshot: Snapshot;
  onPause: () => void;
}

export function Hud({ snapshot, onPause }: Props) {
  const { phase, score, best, ghosts, multiplier } = snapshot;
  return (
    <header className="hud" data-hidden={phase === 'menu'}>
      <div className="hud-score">
        <span className="visually-hidden">Score</span>
        <strong data-testid="score">{score}</strong>
        {multiplier > 1 && (
          <span className="hud-chain" key={multiplier}>
            ×{multiplier}
          </span>
        )}
      </div>
      <div className="hud-ghosts" key={ghosts}>
        <GhostIcon />
        <span data-testid="ghosts">{ghosts}</span>
        <span className="visually-hidden">active ghosts</span>
      </div>
      <div className="hud-right">
        <span className="hud-best">
          Best <b>{best}</b>
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="Pause"
          onClick={onPause}
          disabled={phase !== 'playing'}
        >
          <PauseIcon />
        </button>
      </div>
    </header>
  );
}
