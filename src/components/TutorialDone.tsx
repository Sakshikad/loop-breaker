interface Props {
  onPlay: () => void;
  onMenu: () => void;
}

export function TutorialDone({ onPlay, onMenu }: Props) {
  return (
    <main className="screen panel" data-testid="tutorial-done">
      <h2>You’re ready</h2>
      <p className="tagline">
        A new ghost joins every 10 seconds. From here on, one touch ends the run.
      </p>
      <div className="actions">
        <button type="button" className="button primary" onClick={onPlay} autoFocus>
          Start playing
        </button>
        <button type="button" className="button" onClick={onMenu}>
          Main menu
        </button>
      </div>
    </main>
  );
}
