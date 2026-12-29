import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Coach } from './components/Coach.tsx';
import { GameOver } from './components/GameOver.tsx';
import { Hud } from './components/Hud.tsx';
import { MainMenu } from './components/MainMenu.tsx';
import { PauseMenu } from './components/PauseMenu.tsx';
import { TutorialDone } from './components/TutorialDone.tsx';
import { GameEngine } from './game/engine.ts';

export function App() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<GameEngine | null>(null);

  useEffect(() => {
    const created = new GameEngine(canvasRef.current!, stageRef.current!);
    setEngine(created);
    // Handy in the console while tuning; stripped from production builds.
    if (import.meta.env.DEV) Object.assign(window, { loopBreaker: created });
    return () => created.destroy();
  }, []);

  return (
    <div className="app">
      {engine && <Interface engine={engine} />}
      <div className="stage" ref={stageRef}>
        <canvas ref={canvasRef} />
      </div>
    </div>
  );
}

function Interface({ engine }: { engine: GameEngine }) {
  const snapshot = useSyncExternalStore(engine.subscribe, engine.getSnapshot);
  const { phase, best, settings, tutorial, touch } = snapshot;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const now = engine.getSnapshot().phase;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (now === 'playing') engine.pause();
        else if (now === 'paused') engine.resume();
        return;
      }
      if (now !== 'over') return;
      // A focused button already responds to Space and Enter by itself.
      const onButton = document.activeElement instanceof HTMLButtonElement;
      if (e.code === 'KeyR' || (!onButton && (e.code === 'Space' || e.code === 'Enter'))) {
        e.preventDefault();
        engine.start();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [engine]);

  const withClick = (action: () => void) => () => {
    engine.click();
    action();
  };
  const start = withClick(() => engine.start());
  const pause = withClick(() => engine.pause());
  const toMenu = withClick(() => engine.toMenu());

  return (
    <>
      {tutorial ? (
        <Coach
          view={tutorial}
          touch={touch}
          playing={phase === 'playing'}
          onSkip={start}
          onPause={pause}
        />
      ) : (
        <Hud snapshot={snapshot} onPause={pause} />
      )}
      {phase === 'menu' && (
        <MainMenu
          best={best}
          settings={settings}
          onPlay={withClick(() => engine.play())}
          onTutorial={withClick(() => engine.startTutorial())}
          onSettings={(change) => engine.updateSettings(change)}
        />
      )}
      {phase === 'paused' && (
        <PauseMenu
          inTutorial={tutorial !== null}
          settings={settings}
          onResume={withClick(() => engine.resume())}
          onRestart={start}
          onMenu={toMenu}
          onSettings={(change) => engine.updateSettings(change)}
        />
      )}
      {phase === 'ready' && <TutorialDone onPlay={start} onMenu={toMenu} />}
      {phase === 'over' && <GameOver snapshot={snapshot} onRestart={start} onMenu={toMenu} />}
    </>
  );
}
