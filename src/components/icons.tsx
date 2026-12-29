/** Small glyphs matching how each thing looks inside the arena. */
export const PlayerIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="var(--player)" />
    <circle cx="13.5" cy="10.5" r="4.4" fill="#fff" />
  </svg>
);

export const GhostIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" fill="var(--ghost)" fillOpacity="0.28" stroke="var(--ghost)" strokeWidth="2" />
  </svg>
);

export const FragmentIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 1.5 19 12l-7 10.5L5 12z" fill="var(--fragment)" />
    <path d="M12 1.5 14.4 12 12 22.5 5 12z" fill="#fff6cf" />
  </svg>
);

const SPIKES = Array.from({ length: 16 }, (_, i) => {
  const r = i % 2 === 0 ? 11 : 6.8;
  const a = (i * Math.PI) / 8;
  return `${(12 + Math.cos(a) * r).toFixed(1)},${(12 + Math.sin(a) * r).toFixed(1)}`;
}).join(' ');

export const HazardIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <polygon points={SPIKES} fill="var(--hazard)" />
    <circle cx="12" cy="12" r="3.2" fill="var(--ink)" />
  </svg>
);

/** The two warning lines with the beam that follows between them. */
export const BeamIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 1v22M19 1v22" stroke="var(--hazard)" strokeWidth="1.6" />
    <path d="M12 1v22" stroke="var(--hazard)" strokeWidth="7" />
    <path d="M12 1v22" stroke="#ffe1dc" strokeWidth="2.4" />
  </svg>
);

export const PauseIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />
  </svg>
);
