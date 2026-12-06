# Draw the Cutest Puppy — Pip waves hello (v2)

[![make.fun · u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![rank](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/bento14/cutest-puppy/rank.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![reward](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/bento14/cutest-puppy/reward.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)

Entry for the Make.fun **Draw the Cutest Puppy** bounty — see the bounty on
[make.fun](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
(`u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8`).

## What it is

`main.ts` draws an **original cartoon golden-retriever puppy, Pip**, entirely
in code — and this v2 is a whole new pose, not a tweak: Pip sits up with his
head tilted, one ear flopped forward down his cheek, one front paw raised in
a wave (with motion arcs), tongue out, big glossy hazel eyes, on a sunny
grass hill at golden hour with a red ball, daisies and a lilac butterfly
friend. Every pixel is produced by hand-written vector shapes (discs,
ellipses, polygons, arcs) rasterised with 2x supersampling, then encoded by
a minimal hand-rolled PNG writer (zlib + CRC32). Zero dependencies, Node 22.

## Run

```sh
node main.ts
# wrote /output/entry.png (60359 bytes, 900x900)
```

Output: 900×900 PNG, ~60 KB (gate: ≤ 1 MiB, ≤ 1024×1024). Deterministic:
two runs produce byte-identical output.
