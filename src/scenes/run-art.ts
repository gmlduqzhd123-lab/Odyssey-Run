import type Phaser from 'phaser';
// The six pictures that chase the hero (the cave's is the giant already there), in the outlined,
// flat-coloured style of the crate and pillar art. Drawn once from path data into a texture.
const W = 260,
  H = 240,
  INK = '#22313b';
type Ctx = CanvasRenderingContext2D;
const shape = (c: Ctx, d: string, fill: string | null, line = 5, ink = INK) => {
  const p = new Path2D(d);
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = ink;
    c.stroke(p);
  }
};
// A line with a dark edge.
const ribbon = (c: Ctx, d: string, color: string, width: number) => {
  shape(c, d, null, width + 7);
  shape(c, d, null, width, color);
};
const puffs = (c: Ctx, list: [number, number, number][], color: string) => {
  for (const grow of [4, 0]) {
    c.fillStyle = grow ? INK : color;
    for (const [x, y, r] of list) {
      c.beginPath();
      c.arc(x, y, r + grow, 0, Math.PI * 2);
      c.fill();
    }
  }
};
const ART: Record<string, (c: Ctx) => void> = {
  wave: c => {
    shape(
      c,
      'M-8 244V78C30 22 110 2 172 26c44 17 62 56 46 92-8-26-32-38-54-26-28 16-14 58 34 82 26 14 46 40 52 70Z',
      '#2c7c99',
    );
    shape(c, 'M-8 244V128c38-48 82-66 122-58-28 32-18 84 30 116 24 16 40 36 46 58Z', '#58b0c4', 0);
    ['M14 230c4-54 22-92 58-116', 'M56 232c0-40 10-66 30-86', 'M104 234c-2-24 0-40 8-54'].forEach(d =>
      shape(c, d, null, 5, '#d9f1f4'),
    );
    puffs(
      c,
      [
        [40, 46, 15],
        [74, 28, 18],
        [112, 18, 20],
        [152, 20, 20],
        [188, 36, 18],
        [212, 62, 15],
        [218, 92, 12],
        [212, 116, 8],
      ],
      '#f3fbfc',
    );
  },
  whirl: c => {
    shape(c, 'M10 34C30 96 78 150 96 236h68c18-86 66-140 86-202Z', '#1f6a86');
    for (let i = 0; i < 5; i++) {
      const y = 36 + i * 44,
        w = 120 - i * 21,
        h = 22 - i * 3;
      const ring = `M${130 - w} ${y}a${w} ${h} 0 1 0 ${w * 2} 0a${w} ${h} 0 1 0 ${-w * 2} 0Z`;
      shape(c, ring, i ? '#3b8fab' : '#123f55', 4);
      shape(c, `M${130 - w * 0.8} ${y + 4}q${w * 0.8} ${h} ${w * 1.4} ${-2}`, null, 4, '#d9f1f4');
    }
    puffs(
      c,
      [
        [22, 26, 11],
        [60, 14, 13],
        [204, 14, 13],
        [240, 28, 11],
      ],
      '#f3fbfc',
    );
  },
  suitors: c => {
    const man = (x: number, y: number, tunic: string, crest: string) => {
      ribbon(c, `M${x - 40} ${y + 104}L${x + 50} ${y + 12}`, '#a97a48', 5);
      shape(c, `M${x + 44} ${y + 18}l22-20-6 30Z`, '#d7dde0', 4);
      ribbon(c, `M${x - 4} ${y + 116}l-22 44M${x + 12} ${y + 116}l22 26 4 20`, '#d9a679', 11);
      shape(c, `M${x - 16} ${y + 44}h36l16 78h-66Z`, tunic);
      shape(c, `M${x - 22} ${y + 74}a23 23 0 1 0 46 0a23 23 0 1 0-46 0Z`, '#c99a45');
      shape(c, `M${x - 7} ${y + 74}a8 8 0 1 0 16 0a8 8 0 1 0-16 0Z`, '#7a4f2a', 3);
      shape(c, `M${x - 12} ${y + 22}a18 19 0 1 0 36 0a18 19 0 1 0-36 0Z`, '#e5b48a');
      shape(c, `M${x - 16} ${y + 26}c-4-34 40-40 44-10l-16 2-4 10Z`, '#d2a13c');
      shape(c, `M${x - 20} ${y + 18}c-6-34 34-44 44-22-20-6-32 4-34 20Z`, crest);
      c.fillStyle = INK;
      c.fillRect(x + 14, y + 20, 5, 5);
    };
    man(56, 60, '#6d7f9d', '#3d5f8a');
    man(126, 74, '#8b6b3e', '#c98b2e');
    man(194, 62, '#a2473d', '#c8372d');
  },
  gust: c => {
    ribbon(c, 'M-10 74H150c44 0 48-58 8-56-22 1-28 26-10 34', '#eef7f8', 13);
    ribbon(c, 'M-10 122H200c54 0 56-66 12-66-24 0-32 28-12 36', '#d3e9ee', 15);
    ribbon(c, 'M-10 170H168c46 0 50 56 10 58-22 0-30-24-14-34', '#eef7f8', 13);
    ribbon(c, 'M-10 212H84', '#d3e9ee', 9);
    ['M60 98h44', 'M108 146h52', 'M30 192h40'].forEach(d => shape(c, d, null, 4, '#7fa9b5'));
    shape(c, 'M212 150c18-14 32-10 40 0-14 10-28 12-40 0Z', '#86ad62', 3);
    shape(c, 'M120 30c10-16 24-16 34-10-6 14-20 18-34 10Z', '#86ad62', 3);
  },
  mist: c => {
    puffs(
      c,
      [
        [30, 200, 46],
        [92, 208, 42],
        [152, 204, 44],
        [204, 210, 34],
        [44, 138, 46],
        [112, 136, 52],
        [176, 146, 42],
        [70, 78, 40],
        [130, 74, 38],
      ],
      '#a988cf',
    );
    c.globalAlpha = 0.55;
    for (const [x, y, r] of [
      [56, 66, 22],
      [122, 60, 20],
      [104, 120, 30],
      [170, 132, 22],
      [40, 180, 26],
      [150, 190, 24],
    ]) {
      c.fillStyle = '#d9c3f0';
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    // Two sleepy eyes and sparks: a spell, not a cloud.
    ['M96 132q14 12 28 0', 'M146 132q12 12 26 0'].forEach(d => shape(c, d, null, 6));
    for (const [x, y] of [
      [212, 92],
      [184, 52],
      [28, 48],
    ])
      shape(c, `M${x} ${y - 16}l5 11 11 5-11 5-5 11-5-11-11-5 11-5Z`, '#fff0b5', 3);
  },
  song: c => {
    ribbon(c, 'M-10 70C50 30 90 110 150 66S220 40 252 70', '#f1cd6e', 11);
    ribbon(c, 'M-10 128C46 88 96 170 158 122S226 96 250 122', '#8fd0d2', 11);
    ribbon(c, 'M-10 186C50 146 100 228 160 182S226 156 246 180', '#f1cd6e', 11);
    const note = (x: number, y: number) => {
      ribbon(c, `M${x + 13} ${y}V${y - 58}q26 6 24 30`, '#fff4d2', 5);
      shape(c, `M${x - 14} ${y + 4}a15 11 -18 1 0 28-8a15 11 -18 1 0-28 8Z`, '#fff4d2', 4);
    };
    note(62, 92);
    note(134, 166);
    note(200, 108);
    note(42, 204);
  },
};
export function chaserTexture(scene: Phaser.Scene, kind: string) {
  const key = 'chaser-' + kind;
  if (scene.textures.exists(key)) return key;
  const canvas = scene.textures.createCanvas(key, W * 2, H * 2)!,
    c = canvas.getContext();
  c.scale(2, 2);
  c.lineJoin = c.lineCap = 'round';
  ART[kind](c);
  canvas.refresh();
  return key;
}
