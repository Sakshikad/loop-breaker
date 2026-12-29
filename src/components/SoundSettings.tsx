import type { Settings } from '../lib/storage.ts';

interface Props {
  settings: Settings;
  onChange: (change: Partial<Settings>) => void;
}

export function SoundSettings({ settings, onChange }: Props) {
  return (
    <fieldset className="sound">
      <legend className="visually-hidden">Sound</legend>
      <label className="switch">
        <input
          type="checkbox"
          role="switch"
          checked={settings.music}
          onChange={(e) => onChange({ music: e.target.checked })}
        />
        <span>Music</span>
      </label>
      <label className="switch">
        <input
          type="checkbox"
          role="switch"
          checked={settings.effects}
          onChange={(e) => onChange({ effects: e.target.checked })}
        />
        <span>Effects</span>
      </label>
      <label className="volume">
        <span>Volume</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={settings.volume}
          onChange={(e) => onChange({ volume: Number(e.target.value) })}
        />
      </label>
    </fieldset>
  );
}
