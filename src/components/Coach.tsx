import type { ReactNode } from 'react';
import type { TutorialView } from '../game/engine.ts';
import type { TutorialStep } from '../game/tutorial.ts';
import { BeamIcon, FragmentIcon, GhostIcon, HazardIcon, PauseIcon, PlayerIcon } from './icons.tsx';

interface Lesson {
  icon: ReactNode;
  title: string;
  text: string;
}

const LESSONS: Record<Exclude<TutorialStep, 'move' | 'done'>, Lesson> = {
  collect: {
    icon: <FragmentIcon />,
    title: 'Collect energy',
    text: 'Pick up 2 fragments. Quick pickups in a row score more.',
  },
  record: {
    icon: <PlayerIcon />,
    title: 'You are being recorded',
    text: 'Keep moving. The glowing border fills as you are recorded.',
  },
  arrival: {
    icon: <GhostIcon />,
    title: 'Your ghost is coming',
    text: 'It starts at the ring and follows the dotted line.',
  },
  ghost: {
    icon: <GhostIcon />,
    title: 'Dodge your ghost',
    text: 'It repeats every move you just made. Don’t touch it.',
  },
  spikes: {
    icon: <HazardIcon />,
    title: 'Avoid the red spikes',
    text: 'They bounce around the arena and never leave.',
  },
  beams: {
    icon: <BeamIcon />,
    title: 'Watch for red lines',
    text: 'A beam is about to fire between them. Move out of the way.',
  },
};

const HIT: Lesson = {
  icon: <HazardIcon />,
  title: 'That was a hit',
  text: 'In a real run, one touch ends the game.',
};

/** Arrival belongs to the recording lesson, so six dots cover seven steps. */
const DOTS: Record<TutorialStep, number> = {
  move: 0,
  collect: 1,
  record: 2,
  arrival: 2,
  ghost: 3,
  spikes: 4,
  beams: 5,
  done: 5,
};

function lessonFor({ step, hit }: TutorialView, touch: boolean): Lesson {
  if (hit) return HIT;
  if (step === 'move' || step === 'done') {
    return {
      icon: <PlayerIcon />,
      title: 'Move around',
      text: touch
        ? 'Put your thumb anywhere on the screen and drag.'
        : 'Hold W, A, S, D or the arrow keys.',
    };
  }
  return LESSONS[step];
}

interface Props {
  view: TutorialView;
  touch: boolean;
  playing: boolean;
  onSkip: () => void;
  onPause: () => void;
}

/** Replaces the score bar during the tutorial. */
export function Coach({ view, touch, playing, onSkip, onPause }: Props) {
  const lesson = lessonFor(view, touch);
  return (
    <>
      <header className="coach" data-hit={view.hit} data-testid="coach">
        <div className="coach-lesson" key={lesson.title} aria-live="polite">
          {lesson.icon}
          <p>
            <strong>{lesson.title}</strong>
            <span>{lesson.text}</span>
          </p>
        </div>
        <div className="coach-dots" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <i key={i} data-on={i <= DOTS[view.step]} />
          ))}
        </div>
        <button type="button" className="text-button" onClick={onSkip}>
          Skip
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Pause"
          onClick={onPause}
          disabled={!playing}
        >
          <PauseIcon />
        </button>
      </header>
      {view.step === 'move' && playing && <MoveDemo touch={touch} />}
    </>
  );
}

/** Animated demonstration of the controls; touches pass straight through. */
function MoveDemo({ touch }: { touch: boolean }) {
  return (
    <div className="move-demo" aria-hidden="true" data-testid={touch ? 'demo-touch' : 'demo-keys'}>
      {touch ? (
        <div className="demo-stick">
          <i />
        </div>
      ) : (
        <div className="demo-keys">
          {['W', 'A', 'S', 'D'].map((key) => (
            <kbd key={key} data-key={key}>
              {key}
            </kbd>
          ))}
        </div>
      )}
    </div>
  );
}
