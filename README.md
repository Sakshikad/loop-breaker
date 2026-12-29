# Loop Breaker

An endless arcade survival game for the browser. Every ten seconds, a ghost
starts replaying the path you just took. Touch one and the run is over.

## Run it

Needs Node 22.18 or newer.

```sh
npm install
npm run dev        # development server
npm test           # simulation tests
npm run build      # type-check and build to dist/
npm run preview    # serve the build, including offline support
```

To try it on a phone on the same network, use `npm run dev -- --host`.
Installing it and playing offline need the production build served over HTTPS
(or `localhost`). `dist/` is static and works on any host, also in a subfolder.

## How it fits together

| Path | Role |
| --- | --- |
| `src/game/config.ts`, `difficulty.ts` | All tuning values and difficulty curves |
| `src/game/world.ts` | The simulation: fixed 120 Hz steps, no DOM |
| `src/game/path.ts`, `ghost.ts` | Movement recording and replay |
| `src/game/tutorial.ts` | Playable tutorial, run inside the real simulation |
| `src/game/engine.ts` | Frame loop; connects simulation, input, drawing, sound, storage |
| `src/game/renderer.ts`, `effects.ts` | Canvas drawing and cosmetic effects |
| `src/game/input.ts`, `audio.ts` | Keyboard and touch joystick; synthesised sound |
| `src/components/` | React screens and HUD |
| `pwa/sw.js`, `vite.config.ts` | Service worker template and the build step that fills it in |

The first Play opens a short tutorial; "How to play" in the menu replays it.
Clear the site's saved data to see the first-time flow again.

The arena takes the shape of the screen when a run starts but always has the
same area, so scores are comparable between devices.
