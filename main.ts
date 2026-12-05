// Draw the Cutest Puppy — entry program.
// Draws an ORIGINAL cute cartoon golden-retriever puppy, "Pip", entirely in
// code and writes one PNG to /output/entry.png. No network, no external
// files, no copied art. Architecture: the picture is described as a list of
// shape operations (a tiny scene graph) which a small rasteriser executes;
// the PNG writer is a minimal hand-rolled encoder (zlib + CRC32).
// Node 22, zero dependencies.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

// ================================================================ PNG ====
function makeCrcTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}
const CRC = makeCrcTable();

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  let c = 0xffffffff;
  for (let i = 0; i < body.length; i++) c = CRC[(c ^ body[i]) & 0xff] ^ (c >>> 8);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE((c ^ 0xffffffff) >>> 0, 0);
  return Buffer.concat([head, body, tail]);
}

function writePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8-bit
  header[9] = 2; // RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0; // no filter
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (1 + width * 3) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ============================================================= raster ====
type RGB = [number, number, number];
type Op =
  | { kind: "disc"; cx: number; cy: number; r: number; c: RGB; a: number }
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number; c: RGB; a: number }
  | { kind: "poly"; pts: [number, number][]; c: RGB; a: number }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; w: number; c: RGB; a: number }
  | { kind: "arc"; cx: number; cy: number; r: number; a0: number; a1: number; w: number; c: RGB; a: number };

class Raster {
  readonly w: number;
  readonly h: number;
  readonly ss: number;
  private readonly px: Uint8Array;
  private readonly bw: number;

  constructor(w: number, h: number, ss = 2) {
    this.w = w;
    this.h = h;
    this.ss = ss;
    this.bw = w * ss;
    this.px = new Uint8Array(w * ss * h * ss * 3);
  }

  fillVertical(top: RGB, bottom: RGB): void {
    const bh = this.h * this.ss;
    for (let y = 0; y < bh; y++) {
      const t = y / bh;
      const r = Math.round(top[0] + (bottom[0] - top[0]) * t);
      const g = Math.round(top[1] + (bottom[1] - top[1]) * t);
      const b = Math.round(top[2] + (bottom[2] - top[2]) * t);
      for (let x = 0; x < this.bw; x++) {
        const i = (y * this.bw + x) * 3;
        this.px[i] = r;
        this.px[i + 1] = g;
        this.px[i + 2] = b;
      }
    }
  }

  private blend(x: number, y: number, c: RGB, a: number): void {
    if (x < 0 || y < 0 || x >= this.bw || y >= this.h * this.ss) return;
    const i = (y * this.bw + x) * 3;
    this.px[i] = Math.round(this.px[i] + (c[0] - this.px[i]) * a);
    this.px[i + 1] = Math.round(this.px[i + 1] + (c[1] - this.px[i + 1]) * a);
    this.px[i + 2] = Math.round(this.px[i + 2] + (c[2] - this.px[i + 2]) * a);
  }

  private discOp(o: Extract<Op, { kind: "disc" }>): void {
    const s = this.ss;
    const x0 = Math.max(0, Math.floor((o.cx - o.r) * s));
    const x1 = Math.min(this.bw - 1, Math.ceil((o.cx + o.r) * s));
    const y0 = Math.max(0, Math.floor((o.cy - o.r) * s));
    const y1 = Math.min(this.h * s - 1, Math.ceil((o.cy + o.r) * s));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5) / s - o.cx;
        const dy = (y + 0.5) / s - o.cy;
        if (dx * dx + dy * dy <= o.r * o.r) this.blend(x, y, o.c, o.a);
      }
  }

  private ellipseOp(o: Extract<Op, { kind: "ellipse" }>): void {
    const s = this.ss;
    const x0 = Math.max(0, Math.floor((o.cx - o.rx) * s));
    const x1 = Math.min(this.bw - 1, Math.ceil((o.cx + o.rx) * s));
    const y0 = Math.max(0, Math.floor((o.cy - o.ry) * s));
    const y1 = Math.min(this.h * s - 1, Math.ceil((o.cy + o.ry) * s));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dx = ((x + 0.5) / s - o.cx) / o.rx;
        const dy = ((y + 0.5) / s - o.cy) / o.ry;
        if (dx * dx + dy * dy <= 1) this.blend(x, y, o.c, o.a);
      }
  }

  private polyOp(o: Extract<Op, { kind: "poly" }>): void {
    const s = this.ss;
    const pts = o.pts;
    const ys = pts.map((p) => p[1]);
    const y0 = Math.max(0, Math.floor(Math.min(...ys) * s));
    const y1 = Math.min(this.h * s - 1, Math.ceil(Math.max(...ys) * s));
    for (let y = y0; y <= y1; y++) {
      const yy = (y + 0.5) / s;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1p] = pts[i];
        const [x2, y2p] = pts[(i + 1) % pts.length];
        if ((y1p <= yy && y2p > yy) || (y2p <= yy && y1p > yy)) {
          xs.push(x1 + ((yy - y1p) / (y2p - y1p)) * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, Math.floor(xs[k] * s));
        const xb = Math.min(this.bw - 1, Math.ceil(xs[k + 1] * s));
        for (let x = xa; x <= xb; x++) this.blend(x, y, o.c, o.a);
      }
    }
  }

  private lineOp(o: Extract<Op, { kind: "line" }>): void {
    const len = Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
    const steps = Math.max(1, Math.ceil(len * this.ss));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.discOp({
        kind: "disc",
        cx: o.x1 + (o.x2 - o.x1) * t,
        cy: o.y1 + (o.y2 - o.y1) * t,
        r: o.w / 2,
        c: o.c,
        a: o.a,
      });
    }
  }

  private arcOp(o: Extract<Op, { kind: "arc" }>): void {
    let px = o.cx + o.r * Math.cos(o.a0);
    let py = o.cy + o.r * Math.sin(o.a0);
    for (let i = 1; i <= 48; i++) {
      const a = o.a0 + ((o.a1 - o.a0) * i) / 48;
      const x = o.cx + o.r * Math.cos(a);
      const y = o.cy + o.r * Math.sin(a);
      this.lineOp({ kind: "line", x1: px, y1: py, x2: x, y2: y, w: o.w, c: o.c, a: o.a });
      px = x;
      py = y;
    }
  }

  run(ops: Op[]): void {
    for (const o of ops) {
      if (o.kind === "disc") this.discOp(o);
      else if (o.kind === "ellipse") this.ellipseOp(o);
      else if (o.kind === "poly") this.polyOp(o);
      else if (o.kind === "line") this.lineOp(o);
      else this.arcOp(o);
    }
  }

  /** Box-downsample the supersampled buffer to the final image. */
  toRgb(): Uint8Array {
    const out = new Uint8Array(this.w * this.h * 3);
    const n = this.ss * this.ss;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let sy = 0; sy < this.ss; sy++)
          for (let sx = 0; sx < this.ss; sx++) {
            const i = ((y * this.ss + sy) * this.bw + x * this.ss + sx) * 3;
            r += this.px[i];
            g += this.px[i + 1];
            b += this.px[i + 2];
          }
        const o = (y * this.w + x) * 3;
        out[o] = Math.round(r / n);
        out[o + 1] = Math.round(g / n);
        out[o + 2] = Math.round(b / n);
      }
    return out;
  }
}

// ============================================================ palette ====
const PAL = {
  gold: [244, 178, 94] as RGB, // main golden fur
  goldDark: [214, 141, 58] as RGB, // floppy ears, shading
  goldDeep: [190, 118, 42] as RGB,
  cream: [255, 240, 214] as RGB, // muzzle, chest, paws
  pink: [255, 150, 172] as RGB,
  pinkSoft: [255, 186, 200] as RGB,
  tongue: [255, 128, 150] as RGB,
  tongueDark: [240, 96, 122] as RGB,
  brown: [96, 58, 32] as RGB, // eyes, outlines
  nose: [72, 40, 26] as RGB,
  red: [224, 74, 74] as RGB, // collar, ball
  redDark: [196, 52, 52] as RGB,
  goldTag: [246, 198, 70] as RGB,
  white: [255, 255, 255] as RGB,
  skyTop: [186, 226, 244] as RGB,
  skyBot: [255, 244, 214] as RGB,
  grass: [158, 214, 130] as RGB,
  grassDark: [122, 190, 98] as RGB,
  daisy: [255, 255, 255] as RGB,
  daisyCore: [250, 204, 72] as RGB,
};

// ===================================================== scene helpers ====
function heartOps(cx: number, cy: number, s: number, c: RGB, a: number): Op[] {
  return [
    { kind: "disc", cx: cx - s * 0.45, cy: cy - s * 0.25, r: s * 0.52, c, a },
    { kind: "disc", cx: cx + s * 0.45, cy: cy - s * 0.25, r: s * 0.52, c, a },
    {
      kind: "poly",
      pts: [
        [cx - s * 0.95, cy - s * 0.05],
        [cx + s * 0.95, cy - s * 0.05],
        [cx, cy + s],
      ],
      c,
      a,
    },
  ];
}

// A thick rounded polygon: fill + fat strokes along the edges + discs at
// the vertices, so corners come out soft instead of spiky.
function softPoly(ops: Op[], pts: [number, number][], c: RGB, w: number): void {
  ops.push({ kind: "poly", pts, c, a: 1 });
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    ops.push({ kind: "line", x1, y1, x2, y2, w, c, a: 1 });
    ops.push({ kind: "disc", cx: x1, cy: y1, r: w / 2, c, a: 1 });
  }
}

function eyeOps(cx: number, cy: number, r: number): Op[] {
  return [
    { kind: "disc", cx, cy, r, c: PAL.white, a: 1 },
    { kind: "disc", cx, cy, r: r * 0.84, c: PAL.brown, a: 1 },
    { kind: "disc", cx, cy: cy + r * 0.08, r: r * 0.5, c: [40, 20, 12], a: 1 },
    // Big glossy highlights: the sparkle that sells the "aww".
    { kind: "disc", cx: cx - r * 0.3, cy: cy - r * 0.32, r: r * 0.3, c: PAL.white, a: 1 },
    { kind: "disc", cx: cx + r * 0.34, cy: cy + r * 0.36, r: r * 0.13, c: PAL.white, a: 0.95 },
    // Lashes fanning off the top.
    { kind: "line", x1: cx - r * 0.7, y1: cy - r * 0.8, x2: cx - r * 1.02, y2: cy - r * 1.06, w: 5, c: PAL.brown, a: 1 },
    { kind: "line", x1: cx - r * 0.2, y1: cy - r * 0.96, x2: cx - r * 0.3, y2: cy - r * 1.24, w: 5, c: PAL.brown, a: 1 },
    { kind: "line", x1: cx + r * 0.35, y1: cy - r * 0.92, x2: cx + r * 0.48, y2: cy - r * 1.2, w: 5, c: PAL.brown, a: 1 },
  ];
}

// Tiny stroke font (5 x 7 grid) for the name caption.
const GLYPHS: Record<string, [number, number, number, number][]> = {
  P: [[0, 0, 0, 7], [0, 0, 4, 0], [4, 0, 4, 3.5], [4, 3.5, 0, 3.5]],
  I: [[2.5, 0, 2.5, 7], [0.5, 0, 4.5, 0], [0.5, 7, 4.5, 7]],
};

function captionOps(text: string, cx: number, top: number, size: number, c: RGB): Op[] {
  const ops: Op[] = [];
  const gw = size * 0.72;
  const gh = size;
  const total = text.length * gw + (text.length - 1) * size * 0.3;
  let x = cx - total / 2;
  for (const ch of text) {
    for (const [x1, y1, x2, y2] of GLYPHS[ch] ?? []) {
      ops.push({
        kind: "line",
        x1: x + (x1 / 5) * gw,
        y1: top + (y1 / 7) * gh,
        x2: x + (x2 / 5) * gw,
        y2: top + (y2 / 7) * gh,
        w: size * 0.14,
        c,
        a: 1,
      });
    }
    x += gw + size * 0.3;
  }
  return ops;
}

function daisyOps(cx: number, cy: number, r: number): Op[] {
  const ops: Op[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    ops.push({
      kind: "ellipse",
      cx: cx + Math.cos(a) * r * 0.62,
      cy: cy + Math.sin(a) * r * 0.62,
      rx: r * 0.42,
      ry: r * 0.42,
      c: PAL.daisy,
      a: 1,
    });
  }
  ops.push({ kind: "disc", cx, cy, r: r * 0.42, c: PAL.daisyCore, a: 1 });
  return ops;
}

// ============================================================== scene ====
function buildScene(): Op[] {
  const ops: Op[] = [];

  // Name caption up top, with a little heart.
  ops.push(...captionOps("PIP", 450, 36, 48, PAL.brown));
  ops.push(...heartOps(578, 60, 12, PAL.pink, 0.9));

  // Floating hearts and sparkles around the frame.
  for (const [x, y, s] of [
    [118, 168, 14], [792, 148, 11], [102, 610, 12], [806, 600, 13],
    [176, 96, 9], [742, 92, 10],
  ] as [number, number, number][]) {
    ops.push(...heartOps(x, y, s, PAL.pinkSoft, 0.55));
  }
  for (const [x, y] of [[150, 320], [758, 330], [92, 460], [812, 460]] as [number, number][]) {
    ops.push({ kind: "disc", cx: x, cy: y, r: 5, c: PAL.white, a: 0.75 });
  }

  // Grass hill the puppy sits on.
  ops.push({ kind: "ellipse", cx: 450, cy: 1010, rx: 620, ry: 300, c: PAL.grass, a: 1 });
  ops.push({ kind: "ellipse", cx: 450, cy: 1060, rx: 620, ry: 300, c: PAL.grassDark, a: 0.5 });
  // Grass blades.
  for (const [x, y, h] of [
    [140, 872, 26], [180, 884, 20], [700, 878, 24], [742, 888, 18],
    [240, 890, 18], [660, 892, 20],
  ] as [number, number, number][]) {
    ops.push({ kind: "line", x1: x, y1: y, x2: x - 6, y2: y - h, w: 4, c: PAL.grassDark, a: 0.9 });
    ops.push({ kind: "line", x1: x + 8, y1: y, x2: x + 14, y2: y - h + 4, w: 4, c: PAL.grassDark, a: 0.9 });
  }
  // Daisies in the grass.
  ops.push(...daisyOps(150, 845, 15));
  ops.push(...daisyOps(748, 852, 13));
  ops.push(...daisyOps(210, 878, 11));

  // Red ball by the puppy's left paw.
  ops.push({ kind: "disc", cx: 172, cy: 812, r: 44, c: PAL.red, a: 1 });
  ops.push({ kind: "arc", cx: 172, cy: 812, r: 44, a0: Math.PI * 1.15, a1: Math.PI * 1.85, w: 10, c: PAL.white, a: 0.95 });
  ops.push({ kind: "disc", cx: 158, cy: 796, r: 10, c: PAL.white, a: 0.55 });

  // Body: a sitting puppy, chest forward.
  ops.push({ kind: "ellipse", cx: 450, cy: 838, rx: 235, ry: 150, c: PAL.gold, a: 1 });
  ops.push({ kind: "ellipse", cx: 450, cy: 846, rx: 165, ry: 112, c: PAL.cream, a: 1 });

  // Front paws, tiny, with toe lines.
  for (const px of [352, 548]) {
    ops.push({ kind: "ellipse", cx: px, cy: 858, rx: 72, ry: 48, c: PAL.gold, a: 1 });
    ops.push({ kind: "ellipse", cx: px, cy: 852, rx: 50, ry: 30, c: PAL.cream, a: 1 });
    ops.push({ kind: "line", x1: px - 18, y1: 830, x2: px - 18, y2: 872, w: 4, c: PAL.goldDark, a: 0.55 });
    ops.push({ kind: "line", x1: px + 18, y1: 830, x2: px + 18, y2: 872, w: 4, c: PAL.goldDark, a: 0.55 });
  }

  // Long floppy ears, draped down beside the head (behind the head disc).
  // They hang well outside the head's silhouette so they read as floppy ears.
  softPoly(
    ops,
    [[302, 308], [238, 330], [192, 470], [204, 640], [232, 682], [302, 648], [322, 490], [332, 362]],
    PAL.goldDark,
    46,
  );
  softPoly(
    ops,
    [[598, 308], [662, 330], [708, 470], [696, 640], [668, 682], [598, 648], [578, 490], [568, 362]],
    PAL.goldDark,
    46,
  );
  // Inner-ear shading.
  softPoly(
    ops,
    [[292, 340], [258, 380], [232, 480], [240, 600], [262, 634], [296, 580], [308, 460], [310, 380]],
    PAL.goldDeep,
    30,
  );
  softPoly(
    ops,
    [[608, 340], [642, 380], [668, 480], [660, 600], [638, 634], [604, 580], [592, 460], [590, 380]],
    PAL.goldDeep,
    30,
  );

  // Head, big and round, with cheek fluff.
  ops.push({ kind: "disc", cx: 450, cy: 470, r: 238, c: PAL.gold, a: 1 });
  ops.push({ kind: "disc", cx: 246, cy: 560, r: 42, c: PAL.gold, a: 1 });
  ops.push({ kind: "disc", cx: 654, cy: 560, r: 42, c: PAL.gold, a: 1 });
  // Forehead tuft: three soft swirls.
  for (const [x1, y1, x2, y2] of [
    [424, 244, 412, 296], [450, 236, 450, 292], [476, 244, 488, 296],
  ] as [number, number, number, number][]) {
    ops.push({ kind: "line", x1, y1, x2, y2, w: 12, c: PAL.goldDark, a: 0.8 });
  }

  // Muzzle, blush, huge glossy eyes.
  ops.push({ kind: "ellipse", cx: 450, cy: 566, rx: 122, ry: 82, c: PAL.cream, a: 1 });
  ops.push({ kind: "ellipse", cx: 292, cy: 556, rx: 36, ry: 23, c: PAL.pink, a: 0.5 });
  ops.push({ kind: "ellipse", cx: 608, cy: 556, rx: 36, ry: 23, c: PAL.pink, a: 0.5 });
  ops.push(...eyeOps(356, 446, 56));
  ops.push(...eyeOps(544, 446, 56));

  // Nose: a soft dark triangle with a shine.
  ops.push({ kind: "poly", pts: [[424, 520], [476, 520], [450, 548]], c: PAL.nose, a: 1 });
  ops.push({ kind: "disc", cx: 438, cy: 528, r: 7, c: PAL.white, a: 0.5 });

  // Open happy mouth with the tongue out.
  ops.push({ kind: "arc", cx: 450, cy: 548, r: 30, a0: Math.PI * 0.15, a1: Math.PI * 0.85, w: 5, c: PAL.brown, a: 1 });
  ops.push({ kind: "ellipse", cx: 450, cy: 606, rx: 46, ry: 52, c: PAL.tongue, a: 1 });
  ops.push({ kind: "ellipse", cx: 450, cy: 588, rx: 30, ry: 34, c: PAL.tongueDark, a: 0.55 });
  ops.push({ kind: "line", x1: 450, y1: 576, x2: 450, y2: 640, w: 4, c: PAL.tongueDark, a: 0.5 });

  // Whiskers.
  for (const s of [-1, 1]) {
    ops.push({ kind: "line", x1: 450 + s * 96, y1: 544, x2: 450 + s * 192, y2: 524, w: 4, c: PAL.brown, a: 0.5 });
    ops.push({ kind: "line", x1: 450 + s * 96, y1: 560, x2: 450 + s * 198, y2: 560, w: 4, c: PAL.brown, a: 0.5 });
    ops.push({ kind: "line", x1: 450 + s * 96, y1: 576, x2: 450 + s * 192, y2: 596, w: 4, c: PAL.brown, a: 0.5 });
  }

  // Red collar hugging the neck, with a gold bone tag.
  ops.push({ kind: "arc", cx: 450, cy: 560, r: 196, a0: Math.PI * 0.22, a1: Math.PI * 0.78, w: 24, c: PAL.red, a: 1 });
  ops.push({ kind: "disc", cx: 450, cy: 756, r: 26, c: PAL.goldTag, a: 1 });
  ops.push({ kind: "disc", cx: 428, cy: 756, r: 12, c: PAL.goldTag, a: 1 });
  ops.push({ kind: "disc", cx: 472, cy: 756, r: 12, c: PAL.goldTag, a: 1 });
  ops.push({ kind: "disc", cx: 428, cy: 756, r: 6, c: PAL.redDark, a: 1 });
  ops.push({ kind: "disc", cx: 472, cy: 756, r: 6, c: PAL.redDark, a: 1 });

  // A little butterfly friend by the right ear.
  ops.push({ kind: "ellipse", cx: 700, cy: 178, rx: 24, ry: 19, c: PAL.pink, a: 1 });
  ops.push({ kind: "ellipse", cx: 738, cy: 170, rx: 24, ry: 19, c: PAL.pinkSoft, a: 1 });
  ops.push({ kind: "ellipse", cx: 704, cy: 204, rx: 13, ry: 11, c: PAL.pinkSoft, a: 1 });
  ops.push({ kind: "ellipse", cx: 732, cy: 198, rx: 13, ry: 11, c: PAL.pink, a: 1 });
  ops.push({ kind: "line", x1: 719, y1: 172, x2: 719, y2: 206, w: 5, c: PAL.brown, a: 1 });
  ops.push({ kind: "line", x1: 717, y1: 174, x2: 708, y2: 162, w: 3, c: PAL.brown, a: 1 });
  ops.push({ kind: "line", x1: 721, y1: 174, x2: 730, y2: 162, w: 3, c: PAL.brown, a: 1 });

  return ops;
}

// =============================================================== main ====
const SIZE = 900;
const raster = new Raster(SIZE, SIZE, 2);
raster.fillVertical(PAL.skyTop, PAL.skyBot);

// Soft sun glow behind the puppy, painted as a fading stack of big discs.
const glow: Op[] = [];
for (let i = 0; i < 24; i++) {
  const r = 430 - i * 16;
  glow.push({ kind: "disc", cx: 450, cy: 420, r, c: [255, 250, 230], a: 0.028 });
}
raster.run(glow);
raster.run(buildScene());

const png = writePng(SIZE, SIZE, raster.toRgb());
mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png (${png.length} bytes, ${SIZE}x${SIZE})`);
