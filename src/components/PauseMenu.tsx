import type { Settings } from '../lib/storage.ts';
import { SoundSettings } from './SoundSettings.tsx';

interface Props {
  inTutorial: boolean;
  settings: Settings;
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
  onSettings: (change: Partial<Settings>) => void;
}

export function PauseMenu({ inTutorial, settings, onResume, onRestart, onMenu, onSettings }: Props) {
  return (
    <main className="screen panel">
      <h2>Paused</h2>
      <div className="actions">
        <button type="button" className="button primary" onClick={onResume} autoFocus>
          Resume
        </button>
        <button type="button" className="button" onClick={onRestart}>
          {inTutorial ? 'Skip tutorial' : 'Restart'}
        </button>
        <button type="button" className="button" onClick={onMenu}>
          Main menu
        </button>
      </div>
      <SoundSettings settings={settings} onChange={onSettings} />
    </main>
  );
}
