import type { Settings } from '../lib/storage.ts';
import { BeamIcon, FragmentIcon, GhostIcon, HazardIcon } from './icons.tsx';
import { SoundSettings } from './SoundSettings.tsx';

interface Props {
  best: number;
  settings: Settings;
  onPlay: () => void;
  onTutorial: () => void;
  onSettings: (change: Partial<Settings>) => void;
}

export function MainMenu({ best, settings, onPlay, onTutorial, onSettings }: Props) {
  return (
    <main className="screen menu">
      <div className="menu-lead">
        <h1 className="title" data-text="Loop Breaker">
          Loop Breaker
        </h1>
        <p className="tagline">Every move you make comes back to kill you.</p>
        <button type="button" className="button primary" onClick={onPlay} autoFocus>
          Play
        </button>
        <button type="button" className="button" onClick={onTutorial}>
          How to play
        </button>
        <p className="menu-best">
          Best score <b data-testid="menu-best">{best}</b>
        </p>
      </div>
      <div className="menu-info">
        <ul className="rules">
          <li>
            <FragmentIcon />
            <span>Collect energy. Quick pickups multiply your points.</span>
          </li>
          <li>
            <GhostIcon />
            <span>Every 10 seconds, the path you took returns as a ghost.</span>
          </li>
          <li>
            <HazardIcon />
            <span>Red spikes bounce around the arena.</span>
          </li>
          <li>
            <BeamIcon />
            <span>Thin red lines warn you that a beam is about to fire there.</span>
          </li>
        </ul>
        <p className="rules-end">Touch a ghost, a spike or a beam and the run is over.</p>
        <dl className="controls-help">
          <dt>Computer</dt>
          <dd>
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> or arrow keys
          </dd>
          <dt>Phone or tablet</dt>
          <dd>Drag anywhere to move</dd>
        </dl>
        <SoundSettings settings={settings} onChange={onSettings} />
      </div>
    </main>
  );
}
