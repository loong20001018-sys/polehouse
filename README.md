# POLEHOUSE: Sweep to charge your stone's magnet pole—repel guards, drag rivals out, overcharge and flip your own—10 ends, 12 rival skips, 5 pole coils, 16 magnet puzzles

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125) [![rank](https://make.fun/badge/best-curling-game-20261228-2125/loong20001018-sys/polehouse/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125) [![reward](https://make.fun/badge/best-curling-game-20261228-2125/loong20001018-sys/polehouse/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

**POLEHOUSE** is a bright, top-down magnetic curling game built with pure HTML5 Canvas 2D and zero external assets. Every granite stone carries a **North (N · red ring)** or **South (S · blue ring)** magnetic pole. Sweep the ice while your stone slides to charge its coil: repel same-pole guards clear of your lane, drag opposite-pole rivals off the button, and watch the **CHARGE** gauge—cross the red **FLIP** line and your stone's pole reverses mid-slide!

## How to Play

1. **Deliver**: Click and drag from the hack stone (either forward toward the house or pulled back behind the hack) to set line and weight, then release to throw.
2. **Sweep & Charge**: While your stone slides, hold and move the mouse to sweep the ice. Sweeping reduces ice friction and charges your active magnetic field. Release the mouse button to hold your current charge.
3. **Repel & Drag**:
   - **Same Pole (`N + N` or `S + S`)** -> **REPEL**: shoves guards and rival rocks outward.
   - **Opposite Pole (`N + S`)** -> **DRAG**: pulls rival stones off the button or draws your own rocks closer to center.
4. **Risk the FLIP**: Push the **CHARGE** meter past the red **FLIP** line and your sliding stone switches polarity mid-slide, immediately reversing every push and pull on the sheet.

### Controls

- **Mouse Drag & Release**: Aim and deliver stone
- **Hold / Move Mouse (while sliding)**: Sweep ice and charge magnetic field (release to hold charge)
- **`1` – `5`**: Select active Pole Coil (or click directly on the HUD)
- **`F`**: Toggle starting stone pole (`N` / `S`) before delivery
- **`C` / Right-Click**: Toggle curl turn (`In-Turn` / `Out-Turn`)
- **`R`**: Restart current match or puzzle
- **`Space` / `Enter`**: Advance to next end or next puzzle
- **`M` / `Esc`**: Open or close the translucent Match / Skip / Coil / Puzzle menu

## Content & Counts

- **10 Ends**: Full 10-end curling match with hammer tracking, distance-to-button scoring, blank-end hammer retention, and final match tally.
- **12 Rival Skips**: 12 named skips across 4 tiers (`Maren Lind`, `Kieran Vance`, `Hana Sato`, `Tomas Novak`, `Freja Holm`, `Devon Brooks`, `Nadia Moreau`, `Anders Berg`, `Claire Kerr`, `Viktor Sol`, `Soren Dal`, `Elena Frost`), each with unique aim bias, charge aggression, flip risk, and signature coil.
- **5 Pole Coils**:
  1. **Ferrite** — Balanced field, steady flip at 78%
  2. **Neodymium** — Strong force and fast charge, early flip at 66%
  3. **Dipole** — Extra-wide reach, gentle pull, flip at 82%
  4. **Latch** — Slower build, locks at 95% with zero flip
  5. **Pulse** — Surges in rhythmic magnetic rings, flip at 76%
- **16 Magnet Puzzles**: 16 single-shot tactical ice puzzles (`Repel`, `Drag`, `Flip`, `Latch`, `Pulse`, `Combo`, `Master`) with 1–3 star ratings.

## Local Development & Verification

```bash
# Run local static server on http://localhost:8080
node serve.ts

# Run automated physics, scoring, data-count, and shot-staging verification
node tools/verify.mjs
```

### Screenshot Presets

- `?shot=cover&seed=1` — End 7 climax: Red N stone shoving a Yellow N guard (`REPEL`) while dragging a Yellow S rival off the button (`DRAG`), charge near the red `FLIP` line.
- `?shot=play&seed=1` — Active sweeping mid-slide with magnetic field forming and the 5-coil HUD selector visible.
- `?shot=end&seed=1` — End 7 scoring `+2` overlay with dashed distance measurement rings and fading field arcs.
- `?shot=menu&seed=1` — Compact translucent menu listing all 12 skips, 5 coils, and 16 puzzles over the live sheet with house, stones, and HUD unobstructed.
