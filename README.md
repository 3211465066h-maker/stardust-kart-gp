# StarDust Kart GP 🏎️⭐

A cheerful, fully self-contained kart racer that runs offline in any desktop
browser. One HTML file, no dependencies, no build step, no network calls.
All names, art and code are original.

![Grid](screenshots/shot-grid.png)
![Race](screenshots/shot-race.png)

## How to play

Open `game/index.html` (or `out/index.html` after building) in a browser,
then click **START RACE** or press **Enter**.

You start on the grid with 7 AI rivals. Race **3 laps** around the
StarDust Grand Prix circuit — a flowing loop past the grandstand, tents,
a pond and blossom trees — and be the first across the chequered line.

### Controls

| Input | Action |
|---|---|
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `Shift` + steer | Drift (tighter corners, tyre smoke) |
| `Space` | Use held item |
| `M` | Mute / unmute sound |
| `R` | Restart race |
| Mouse click | Start race / toggle mute icon |

### Items (grab a glowing `?` box)

- ⚡ **Turbo Boost** — big burst of speed with exhaust flames
- 🍌 **Banana Peel** — drop it behind you; anyone who hits it spins out
- ⭐ **Star Shield** — orbiting shield that blocks one banana hit

Off-track grass slows you down, karts bump each other, and the AI
rubber-bands gently so the pack stays spicy until the final lap.

### HUD

Live position (1st–8th), lap counter, race timer, held-item slot,
speedometer, full standings, a track minimap with every racer, and a
race-progress bar. Countdown lights, pickup popups, confetti and a
podium results screen included. Sound effects are synthesized live with
WebAudio (countdown beeps, pickups, boost, slip, finish fanfare).

## Build / verify

Requires Node ≥ 22.18 (native TypeScript support):

```bash
node main.ts
```

This validates `game/index.html` (canvas, game loop, WebAudio, offline —
no external URLs) and copies it to `out/index.html`, ready to open or ship.

## Screenshot staging

For reproducible screenshots, the game accepts a `shot` URL parameter that
stages a deterministic scene (normal play is unaffected without it):

- `game/index.html?shot=grid` — starting grid + countdown lights
- `game/index.html?shot=race` — lap-2 pack battle, player boosting
- `game/index.html?shot=item` — item pickup moment with banana chaos
- `game/index.html?shot=finish` — victory screen with confetti

## Project layout

```
game/index.html   the entire game (HTML + CSS + JS, offline)
main.ts           build/validation entry point (node main.ts)
screenshots/      real renders of the game above
LICENSE           MIT
```

## License

MIT — see [LICENSE](LICENSE).
