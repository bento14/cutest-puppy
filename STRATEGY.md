# Strategy — Draw the Cutest Puppy (v2)

## Judge (from RULES.txt, re-read fresh before building v2)
An AI judge (z-ai/glm-5.3-flash) compares images pairwise and picks the cuter
one at first glance, weighing in order: (1) a cute puppy drawn entirely with
code, (2) cuteness at first glance / aww factor, (3) craft — composition,
colour, detail, (4) originality, (5) fit to theme. Gate: one whole PNG/JPEG,
≤ 1 MiB, ≤ 1024×1024 px. Blind rounds; the final heat takes the top 500 on
the dev board; Swiss rounds then a playoff of the top 3. Ties break to the
smaller file, then the earlier receipt. Prize: 1st place $2 only.

## Why v1 lost ground (r1 1104/1618 → r2 1451/1944, score 446,268 flat)
v1 was a flat straight-on portrait: slab ears with hard polygonal edges, a
triangle nose, a tongue blob, a butterfly that read as a pink smear, no
shading or depth, and a lot of empty sky. It placed mid-field against the
house anchors and slid as the field grew.

## What v2 changes (head-to-head vs v1, same rubric)
- **First-glance aww:** new pose — head tilted −9° as one rotated group, one
  ear flopped forward down the cheek (asymmetry reads as cute), one front paw
  raised waving with motion arcs, bigger eyes (r 62 vs 56) with hazel iris
  rings and double highlights.
- **Craft:** golden-hour palette (peach sky, warm sun glow, bokeh), forehead
  light + belly shading + soft ground shadow for depth, a proper lilac
  butterfly (two-tone wings, body, antennae with dot tips), striped ball with
  shine, fur tuft on the forehead.
- **Originality:** the wave + tilt + ear flop is a moment, not a mugshot —
  distinct from v1's straight portrait and from generic puppy headshots.
- **Fit:** still unmistakably a cute puppy drawn entirely with code; the
  name "PIP" stays, small, up top.
- **Gate safety:** 900×900 PNG, 60,359 bytes, written by the program alone to
  `/output/entry.png`; no network, no extra files, zero dependencies;
  deterministic (two runs byte-identical, sha256 verified).
- **Verification:** rendered locally and visually inspected twice (v2 draft,
  then a revised pass: flop ear moved outside the head silhouette so it
  reads, stray chin tufts removed, waving paw moved clear of the face,
  motion arcs softened, bokeh toned down).
