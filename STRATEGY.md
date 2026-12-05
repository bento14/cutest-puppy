# Strategy — Draw the Cutest Puppy

## Judge (from RULES.txt, read before building)
An AI judge compares images pairwise and picks the cuter one at first
glance, weighing in order: (1) a cute puppy drawn entirely with code,
(2) cuteness at first glance / aww factor, (3) craft — composition, colour,
detail, (4) originality, (5) fit to theme. Gate: one whole PNG/JPEG,
≤ 1 MiB, ≤ 1024×1024 px. Blind rounds; the final heat takes the top 500
on the dev board (or unrated entries); Swiss rounds then a playoff of the
top 3. Ties break to the smaller file, then the earlier receipt.

## Design choices
- **First-glance aww:** one huge puppy face fills the frame — oversized
  glossy eyes with big highlights and lashes, long floppy ears that hang
  visibly outside the head silhouette, tongue-out happy mouth, pink blush.
- **Craft:** warm golden fur on a soft blue-to-cream sky with a sun glow,
  a green grass hill anchoring the bottom, red accents (collar, ball) for
  contrast, daisies, floating hearts, a butterfly, and the name "PIP".
- **Originality:** a named character (Pip) with a little scene — ball,
  daisies, butterfly friend — not a bare headshot.
- **Gate safety:** 900×900 PNG, ~40 KB, written by the program alone to
  `/output/entry.png`; no network, no extra files, zero dependencies.
- **Verification:** rendered locally and visually inspected twice (v1, then
  a revised v2 with larger floppy ears and a cleaner butterfly).
