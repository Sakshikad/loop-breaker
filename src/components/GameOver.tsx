import type { Snapshot } from '../game/engine.ts';
import type { DeathCause } from '../game/world.ts';

const CAUSES: Record<DeathCause, string> = {
  ghost: 'Caught by your own past.',
  drifter: 'You ran into a spike.',
  laser: 'Hit by a beam. The thin red lines show where it will fire.',
};

interface Props {
  snapshot: Snapshot;
  onRestart: () => void;
  onMenu: () => void;
}

export function GameOver({ snapshot, onRestart, onMenu }: Props) {
  const { score, best, isNewBest, cause, survived, ghosts } = snapshot;
  return (
    <main className="screen panel" data-testid="game-over">
      <h2>Game over</h2>
      {cause && <p className="tagline">{CAUSES[cause]}</p>}
      <p className="final-score" data-testid="final-score">
        {score}
      </p>
      <p className={isNewBest ? 'result new-best' : 'result'}>
        {isNewBest ? 'New best score' : `Best score ${best}`}
      </p>
      <p className="result">
        Survived {survived} s with {ghosts} {ghosts === 1 ? 'ghost' : 'ghosts'}
      </p>
      <div className="actions">
        <button type="button" className="button primary" onClick={onRestart} autoFocus>
          Restart
        </button>
        <button type="button" className="button" onClick={onMenu}>
          Main menu
        </button>
      </div>
      <p className="for-keys shortcut">
        Press <kbd>R</kbd>, <kbd>Space</kbd> or <kbd>Enter</kbd> to go again.
      </p>
    </main>
  );
}
