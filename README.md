# Tidebreaker — Tactics of the Ashen Ford

An original turn-based tactics game for the browser. Five tidewardens hold a
volcanic river ford against Captain Vex and her six ashborn raiders.

- **Initiative order** — all eleven units act fastest-first, shown in the
  Turn Order panel; a round ends when everyone has acted.
- **Move, then strike** — teal tiles are reachable (terrain sets the cost),
  red tiles are weapon range, and hovering a foe shows a combat forecast:
  damage, crit, hit chance after cover, and the counterattack you would eat.
- **Terrain matters** — forest and ruins give cover, hills extend ranged
  reach, the shallows expose you, ash vents burn, the tide shrine heals,
  and the old causeway is the only dry crossing.
- **Five classes, five abilities** — Vanguard Cleave, Bulwark Aegis,
  Lancer Skewer, Ember Archer's Ember Rain, Tidecaller Mend. The raiders
  answer with Rally, Curse, Slam and their own Ember Rain, driven by an AI
  that scores strikes, kills, cover and exposure.
- **Keyboard + mouse** — click to move/strike, arrows/WASD + Enter,
  Tab cycles targets, 1 ability, Space wait, H help, M mute, R restart.
- Synthesized WebAudio sound, canvas-drawn units and terrain, no assets,
  no libraries, no network requests.

## Run it

Serve the `game/` folder with any static server and open `index.html`:

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

`?shot=1` … `?shot=4` open frozen mid-battle states used for the entry
screenshots; `?seed=N` reseeds the battle RNG.

## Hand-in program

`main.ts` (Node 22+, standard library only) copies `game/` and
`screenshots/` to `/output` — or `$MAKEFUN_OUTPUT_DIR` — and writes
`dossier.json` via the vendored `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed; see `LICENSE`.
