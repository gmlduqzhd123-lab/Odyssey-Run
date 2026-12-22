import {C} from '../config';
import {ADVENTURE_PLANS, type AdventurePlan} from './adventure';
import type {VariantId} from './course-ids';
import type {EnemyKind, EnemyPlacement} from './enemies';
// Myth order: Circe's island comes between the winds and the Sirens.
// The palace of Ithaca is the homecoming: the last course, after the strait.
export const STAGES = ['beach', 'cave', 'wind', 'circe', 'sea', 'strait', 'palace'] as const;
export type StageId = (typeof STAGES)[number];
export type ItemKind =
  'star' | 'map' | 'shield' | 'wings' | 'magnet' | 'apple' | 'trident' | 'lantern' | 'compass' | 'moly';
export interface Collectible {
  id: string;
  kind: ItemKind;
  x: number;
  y: number;
  checkpoint?: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Obstacle extends Rect {
  id: string;
  kind: 'crate' | 'pillar' | 'gate' | 'rock' | 'falling' | 'hand' | 'spikes' | 'pounder';
  role: 'structure' | 'hazard';
}
export interface Platform {
  id: string;
  x: number;
  y: number;
  w: number;
  moving?: boolean;
  // A plank over a gap that gives way CRUMBLE_DELAY seconds after it is first stood on.
  crumble?: boolean;
  // A lift that rises and sinks over a gap (LIFT): ride it when it is low, or jump the gap.
  lift?: boolean;
  // A seesaw plank over a gap: it tilts toward the hero, so the ends dip and the middle rises.
  seesaw?: boolean;
}
// Low ceilings: slide under them; standing up underneath is blocked.
export const isCeiling = (kind: Obstacle['kind']) => kind === 'gate' || kind === 'hand' || kind === 'pounder';
export interface Course {
  id: StageId;
  length?: number;
  // Boss and endless courses change captions, scoring length and the harbor ending.
  mode?: 'boss' | 'endless';
  variant?: VariantId;
  routeName?: string;
  adventure?: AdventurePlan;
  name: string;
  subtitle: string;
  description: string;
  color: string;
  gaps: {x: number; w: number}[];
  obstacles: Obstacle[];
  platforms: Platform[];
  winds: Rect[];
  // Circe's spell: inside these stretches the air jump is sealed unless moly was eaten.
  spells?: {x: number; w: number}[];
  // Charybdis's whirlpools: on the ground inside these the current holds the hero back
  // (CURRENT_PULL of the running speed); in the air the hero keeps full speed.
  currents?: {x: number; w: number}[];
  // Spring pads, swing ropes and a chase stretch (student courses; ordinary runs place their own).
  springs?: number[];
  ropes?: number[];
  chase?: {start: number; end: number};
  safe: number[];
  items: Collectible[];
  enemies: EnemyPlacement[];
}
const meta = {
  beach: {
    name: '출항의 해변',
    subtitle: 'THE DEPARTURE',
    description: '푸른 파도를 따라, 귀환의 첫걸음을 내디뎌요.',
    color: '#79c4c6',
  },
  cave: {
    name: '키클롭스의 동굴',
    subtitle: 'THE CYCLOPS',
    description: '거인의 발소리를 뒤로하고 동굴의 빛을 찾아요.',
    color: '#aca4cd',
  },
  wind: {
    name: '아이올로스의 바람 섬',
    subtitle: 'THE WINDS',
    description: '바람을 타고 구름 너머 고향 바다로 향해요.',
    color: '#afc9a2',
  },
  circe: {
    name: '키르케의 섬',
    subtitle: 'CIRCE',
    description: '마법의 숲을 지나, 몰리 약초로 키르케의 마법을 풀어요.',
    color: '#b3a3cf',
  },
  sea: {
    name: '세이렌의 바다',
    subtitle: 'THE SIRENS',
    description: '아름다운 노래를 지나쳐, 이타카의 항구로 노를 저어요.',
    color: '#8fbcd8',
  },
  strait: {
    name: '스킬라와 카리브디스의 해협',
    subtitle: 'THE STRAIT',
    description: '소용돌이를 뛰어넘고 절벽의 스킬라를 피해, 마지막 해협을 지나 이타카로!',
    color: '#6f9fb4',
  },
  palace: {
    name: '이타카의 궁전',
    subtitle: 'THE HOMECOMING',
    description: '거지로 변장해 궁전으로! 석상병과 그림자를 지나 활 시위의 시험에 도전해요.',
    color: '#d1a86a',
  },
};
// All courses are deterministic. Coordinates are world-space logical pixels.
const plans: Record<StageId, {crates: number[]; pillars: number[]; gates: number[]; gaps: number[]; rocks: number[]}> =
  {
    beach: {
      crates: [3600, 7400, 11800, 16200, 20400],
      pillars: [5200, 9700, 14600, 18700],
      gates: [6400, 10800, 17400, 21600],
      gaps: [8500, 13200, 19700],
      rocks: [],
    },
    cave: {
      crates: [3300, 7200, 12200, 18000, 21800],
      pillars: [5000, 10000, 15500, 20200],
      gates: [6200, 11100, 16600, 22800],
      gaps: [8400, 13900, 19000],
      rocks: [4000, 9200, 21000],
    },
    wind: {
      crates: [3700, 7600, 12600, 17600, 21000],
      pillars: [5400, 10600, 15800, 22300],
      gates: [6500, 11500, 18400],
      gaps: [8500, 14000, 19800],
      rocks: [],
    },
    circe: {
      crates: [3500, 7300, 11900, 16100, 20100],
      pillars: [5300, 9700, 14500, 18600],
      gates: [6300, 10700, 17300, 21500],
      gaps: [8600, 13100, 19600],
      rocks: [],
    },
    strait: {
      crates: [3600, 7400, 11800, 16200, 20400],
      pillars: [5200, 9700, 14600, 18700],
      gates: [6400, 10800, 17400, 21600],
      gaps: [8500, 13200, 19700],
      rocks: [],
    },
    palace: {
      crates: [3600, 7400, 11800, 16200, 20400],
      pillars: [5200, 9700, 14600, 18700],
      gates: [6400, 10800, 17400, 21600],
      gaps: [8500, 13200, 19700],
      rocks: [],
    },
    sea: {
      crates: [3600, 7300, 9300, 16300, 20500],
      pillars: [5100, 9800, 14700, 18800],
      gates: [6300, 10900, 17500, 21700],
      gaps: [8600, 13300, 19800],
      rocks: [],
    },
  };
// Each island lays its twenty star trails its own way: how far each trail is moved along the course
// (px; the beach is the pattern every student learns first) and the distance between its stars.
const TRAILS: Record<StageId, {step: number; shift: number[]}> = {
  beach: {step: 65, shift: []},
  cave: {
    step: 65,
    shift: [150, -200, 80, 0, 220, -160, 0, 260, -240, 130, 240, -120, 200, -220, 160, -260, 110, 0, -180, -140],
  },
  wind: {
    step: 75,
    shift: [-140, -180, 60, 0, -220, 120, 0, -120, 230, -260, 170, 260, -160, 120, -230, 240, -110, 0, 150, 0],
  },
  circe: {
    step: 55,
    shift: [220, -110, -220, 0, 160, 260, 0, 140, -130, 250, -250, 190, -210, 260, 120, -150, 230, 0, -240, 120],
  },
  sea: {
    step: 70,
    shift: [-210, -130, 0, 0, 120, -250, 0, 220, 110, -140, 260, -220, 140, -170, 250, 130, -240, 0, -120, 180],
  },
  strait: {
    step: 60,
    shift: [110, -90, 0, 0, -160, 200, 0, -230, 170, 220, -120, 130, 250, -260, -140, 210, 140, 0, -210, -110],
  },
  palace: {
    step: 50,
    shift: [260, -240, 0, 0, 240, -110, 0, 170, -190, 160, 120, -250, 110, 220, -200, -120, 260, 0, -160, 220],
  },
};
// Danger grows a little from island to island (12 to 17): monsters added to the seven of the first
// plan, each on clear ground with time to land and look again. A ground one is jumped, an air one ducked.
const MORE: Record<StageId, [EnemyKind, number][]> = {
  beach: [],
  cave: [],
  wind: [],
  circe: [['shade', 19300]],
  sea: [
    ['harpy', 6900],
    ['harpy', 12650],
    ['harpy', 19300],
    ['crab', 23000],
  ],
  strait: [
    ['harpy', 6900],
    ['harpy', 12500],
    ['harpy', 19300],
    ['scylla', 23000],
  ],
  palace: [
    ['shade', 2450],
    ['shade', 6900],
    ['shade', 12500],
    ['shade', 19300],
    ['stone', 23000],
  ],
};
// A stretch without danger on every island, where the O/X question can be read (levels/play-extras).
// It lies inside one 3,200px section that stays past the first third on all three courses.
const QUIET: Record<StageId, readonly [number, number]> = {
  beach: [16300, 18720],
  cave: [9600, 14450],
  // (The windy island has its own quiet stretch; the pounding column stays off this landing.)
  wind: [14000, 15500],
  circe: [13300, 16000],
  sea: [9500, 12400],
  strait: [16300, 18720],
  palace: [16300, 18720],
};
function build(id: StageId): Course {
  const p = plans[id];
  const quiet = (x: number, w: number) => x + w > QUIET[id][0] && x < QUIET[id][1];
  const obstacles: Obstacle[] = [];
  const add = (x: number, kind: Obstacle['kind'], role: Obstacle['role'], w: number, h: number, y = C.ground - h) =>
    obstacles.push({id: `${id}-${kind}-${x}`, x, y, w, h, kind, role});
  p.crates.forEach(x => add(x, 'crate', 'structure', 70, 48));
  p.pillars.forEach(x => add(x, 'pillar', 'structure', 65, 120));
  p.gates.forEach(x => add(x, 'gate', 'structure', 160, 125, 279));
  p.rocks.forEach(x => add(x, 'falling', 'hazard', 60, 64));
  const gaps = p.gaps.map(x => ({
    x,
    w: id === 'wind' ? 210 : id === 'sea' || id === 'strait' || id === 'palace' ? 180 : id === 'circe' ? 165 : 150,
  }));
  const winds: Rect[] =
    id === 'wind'
      ? [
          {x: 1200, y: 80, w: 420, h: 360},
          {x: 8200, y: 60, w: 740, h: 400},
          {x: 13600, y: 40, w: 800, h: 410},
          {x: 19500, y: 40, w: 850, h: 410},
        ]
      : [];
  const platforms: Platform[] =
    id === 'wind'
      ? [
          {id: 'wind-floating-1', x: 2300, y: 330, w: 230, moving: true},
          {id: 'wind-floating-2', x: 14100, y: 340, w: 150, moving: true},
          {id: 'wind-floating-3', x: 19850, y: 350, w: 180, moving: true},
        ]
      : [];
  const items: Collectible[] = [];
  // Twenty readable trails of five stars. Trails precede the hazards they teach.
  for (let group = 0; group < 20; group++) {
    const {step, shift} = TRAILS[id];
    let start = 850 + group * 1150 + (shift[group] ?? 0);
    // Remixed courses move whole sections: a trail stays on one side of a section's edge.
    const edge = Math.ceil((start - 3200) / 3200) * 3200 + 3200;
    if (shift.length && start < edge && start + step * 4 >= edge) start = edge - step * 4 - 20;
    for (let j = 0; j < 5; j++) {
      const x = start + j * step;
      let y = 405;
      const obs = obstacles.find(o => x > o.x - 180 && x < o.x + o.w + 100);
      if (obs?.kind === 'gate') y = 421;
      else if (obs) y = obs.kind === 'pillar' ? 225 : 320 - Math.sin((j / 4) * Math.PI) * 24;
      if (gaps.some(g => x > g.x - 100 && x < g.x + g.w + 100)) y = 300;
      items.push({id: `${id}-star-${group * 5 + j + 1}`, kind: 'star', x, y});
    }
  }
  const highMapX =
    id === 'beach' || id === 'sea' || id === 'circe' || id === 'strait' || id === 'palace'
      ? 15400
      : id === 'wind'
        ? 9500
        : 5750;
  const guides = [...items].sort((a, b) => Math.abs(a.x - highMapX) - Math.abs(b.x - highMapX)).slice(0, 5);
  guides.forEach((item, j) => {
    item.x = highMapX - 180 + j * 60;
    item.y = [355, 290, 225, 205, 260][j];
  });
  items.push(
    {id: `${id}-map-1`, kind: 'map', x: 2700, y: 395},
    {id: `${id}-map-2`, kind: 'map', x: highMapX, y: 205},
    {id: `${id}-map-3`, kind: 'map', x: p.gates[1] + 80, y: 421},
  );
  const powers: ItemKind[] = ['shield', 'wings', 'magnet', 'apple', 'shield', 'wings', 'magnet', 'apple'];
  // One of each power-up (fewer things on the course for a young player): the shield early, the
  // wings and magnet close enough to fly together, and an apple near the end. IDs are unchanged.
  const keepPower = [0, 1, 2, 7];
  powers.forEach((kind, i) => {
    if (keepPower.includes(i)) items.push({id: `${id}-${kind}-${i}`, kind, x: 1900 + i * 2700, y: 395});
  });
  const groundKinds: Record<StageId, EnemyKind[]> = {
    beach: ['crab', 'scylla', 'crab', 'scylla'],
    cave: ['stone', 'cyclops', 'stone', 'cyclops'],
    wind: ['scylla', 'crab', 'stone', 'scylla'],
    circe: ['stone', 'crab', 'stone', 'scylla'],
    sea: ['scylla', 'crab', 'crab', 'scylla'],
    strait: ['scylla', 'scylla', 'crab', 'scylla'],
    // The palace's statue soldiers guard the halls where the suitors feast.
    palace: ['stone', 'stone', 'crab', 'stone'],
  };
  const enemies: EnemyPlacement[] = p.crates
    .slice(1)
    .map((x, i) => ({id: `${id}-enemy-ground-${i + 1}`, kind: groundKinds[id][i], x}));
  const air =
    id === 'beach' || id === 'sea' || id === 'circe' || id === 'strait' || id === 'palace'
      ? // The third one flew over the reading stretch (Circe's second did).
        id === 'circe'
        ? [5700, 9250, 18200]
        : id === 'sea'
          ? [5700, 14000, 18200]
          : [5700, 14000, 9250]
      : id === 'cave'
        ? [4500, 12900, 19500]
        : [4300, 12000, 21600];
  air.forEach((x, i) =>
    enemies.push({
      id: `${id}-enemy-air-${i + 1}`,
      kind: id === 'cave' || id === 'circe' || id === 'palace' ? 'shade' : 'harpy',
      x,
    }),
  );
  MORE[id].forEach(([kind, x], i) => enemies.push({id: `${id}-enemy-more-${i + 1}`, kind, x}));
  // Replace four crate encounters, leaving tutorial crate, pillars, gates and gaps.
  for (let i = obstacles.length - 1; i >= 0; i--)
    if (obstacles[i].kind === 'crate' && p.crates.slice(1).includes(obstacles[i].x)) obstacles.splice(i, 1);
  const extra: Record<StageId, {trident: number[]; lantern: number[]; compass: number[]}> = {
    beach: {trident: [4200, 15100], lantern: [12900, 17800], compass: [7800, 16800]},
    cave: {trident: [3500, 16000], lantern: [11800, 19280], compass: [7900, 18400]},
    wind: {trident: [4600, 16500], lantern: [11900, 21300], compass: [8000, 17900]},
    circe: {trident: [4200, 15100], lantern: [12900, 17800], compass: [7800, 16800]},
    sea: {trident: [4200, 15100], lantern: [12900, 17800], compass: [7800, 16800]},
    strait: {trident: [4200, 15100], lantern: [12900, 17800], compass: [7800, 16800]},
    palace: {trident: [4200, 15100], lantern: [12900, 17800], compass: [7800, 16800]},
  };
  // One trident (kept until used, so the lantern later still makes the pair) and one lantern; both
  // compasses stay, since they are the checkpoints a fall returns to.
  const keepExtra: Record<'trident' | 'lantern' | 'compass', number[]> = {trident: [0], lantern: [0], compass: [0, 1]};
  for (const kind of ['trident', 'lantern', 'compass'] as const)
    extra[id][kind].forEach((x, i) =>
      !keepExtra[kind].includes(i)
        ? undefined
        : items.push({
            id: `${id}-${kind}-extra-${i + 1}`,
            kind,
            x,
            y: id === 'wind' && kind === 'lantern' && i === 0 ? 421 : 395,
            ...(kind === 'compass' ? {checkpoint: x - 80} : {}),
          }),
    );
  const adventure = ADVENTURE_PLANS[id];
  platforms.push({
    id: adventure.branch.id,
    x: adventure.branch.start,
    y: 330,
    w: adventure.branch.end - adventure.branch.start,
  });
  if (id === 'cave') {
    add(13400, 'hand', 'hazard', 140, 39, 365);
    [12200, 21800].forEach((x, i) => enemies.push({id: `cave-bait-${i}`, kind: 'stone', x: x - 105, bait: true}));
  }
  if (id === 'wind')
    platforms.push({id: 'wind-cloud-1', x: 20200, y: 300, w: 180}, {id: 'wind-cloud-2', x: 20500, y: 365, w: 180});
  // Keep the original 100 star IDs and score cap; redistribute only three trails.
  const shapes = [
    [
      [-120, -10],
      [-60, 10],
      [0, -30],
      [60, 10],
      [120, -10],
    ],
    [
      [-120, 0],
      [-60, -35],
      [0, -10],
      [60, -35],
      [120, 0],
    ],
    [
      [-120, 0],
      [-60, -35],
      [0, 0],
      [60, -35],
      [120, 0],
    ],
  ];
  adventure.constellations.forEach((group, index) =>
    group.stars.forEach((starId, j) => {
      const star = items.find(i => i.id === starId)!;
      const centers =
        id === 'beach' || id === 'sea' || id === 'circe' || id === 'strait' || id === 'palace'
          ? [4430, 7800, 22200]
          : id === 'cave'
            ? [7770, 9600, 23300]
            : [4430, 7800, 23100];
      star.x = centers[index] + shapes[index][j][0];
      star.y = (index === 0 ? 295 : 405) + shapes[index][j][1];
    }),
  );
  items.find(i => i.id === `${id}-magnet-2`)!.x = 4800;
  items.find(i => i.id === `${id}-lantern-extra-1`)!.x =
    id === 'cave'
      ? 4150
      : id === 'beach' || id === 'sea' || id === 'circe' || id === 'strait' || id === 'palace'
        ? 4300
        : 6900;
  // Spike strips from the terrain sheet: on clear ground away from every other encounter,
  // star trail, story spot and gap, so the course keeps its rhythm. Jumped like a crate.
  const plan = ADVENTURE_PLANS[id];
  // Low items stay clear of spikes; a slide under a pounding column still collects them.
  const clearGround = (x: number, w: number = SPIKES.w, lowItems = true) =>
    !quiet(x, w) &&
    !gaps.some(g => x > g.x - 450 && x < g.x + g.w + 450) &&
    !obstacles.some(o => x + w > o.x - 320 && x < o.x + o.w + 320) &&
    !enemies.some(e => x + w > e.x - 440 && x < e.x + 340) &&
    (!lowItems || !items.some(i => i.y > 360 && i.x > x - 120 && i.x < x + w + 120)) &&
    // A pillar's double jump (longer still while gliding) must land before anything to jump.
    !obstacles.some(o => o.kind === 'pillar' && x > o.x && x < o.x + o.w + 560) &&
    !plan.stories.some(st => Math.abs(st.x - x) < 500) &&
    // A compass checkpoint keeps the 400px after it clear for a safe restart.
    !items.some(i => i.checkpoint !== undefined && x + w > i.checkpoint - 100 && x < i.checkpoint + 500) &&
    // Remixed and endless courses reorder 3,200px sections, so keep clear of section edges.
    (x - 3200) % 3200 > 600 &&
    (x - 3200) % 3200 < 3200 - 700 &&
    // The high map piece is reached with a double jump that is still in the air here.
    Math.abs(x - highMapX) > 700 &&
    !platforms.some(pl => x + w > pl.x - 60 && x < pl.x + pl.w + 60);
  for (let x = 2400, placed = 0, last = -Infinity; x < 21800 && placed < 3; x += 25)
    if (x - last >= 2500 && clearGround(x)) {
      add(x, 'spikes', 'hazard', SPIKES.w, SPIKES.h);
      last = x;
      placed++;
    }
  // A pounding column: it slams down as the hero comes near and stops just above a slide.
  // (The cave has the giant's hand.)
  for (let x = 2400, placed = 0; x < 21800 && placed < POUNDERS && id !== 'cave'; x += 25)
    if (
      clearGround(x, POUNDER.w, false) &&
      !items.some(i => i.x > x - 100 && i.x < x + POUNDER.w + 100 && i.y < 340) &&
      !(id === 'circe' && SPELLS.some(s => x > s.x - 200 && x < s.x + 260)) &&
      !obstacles.some(o => o.kind === 'pounder' && Math.abs(o.x - x) < 6000)
    ) {
      add(x, 'pounder', 'hazard', POUNDER.w, POUNDER.h, POUNDER.bottom - POUNDER.h);
      placed++;
    }
  // The second gap of every island is bridged by a plank that gives way under a dawdler.
  const bridged = gaps[1];
  platforms.push({id: `${id}-crumble-1`, x: bridged.x, y: C.ground, w: bridged.w, crumble: true});
  // The last gap gets a seesaw, and the first a lift (not on the beach pier or the windy island).
  if (id !== 'wind') {
    const last = gaps[2];
    platforms.push({id: `${id}-seesaw-1`, x: last.x - 20, y: C.ground, w: last.w + 40, seesaw: true});
  }
  if (id !== 'wind' && id !== 'beach') {
    const first = gaps[0];
    platforms.push({id: `${id}-lift-1`, x: first.x + 8, y: C.ground, w: first.w - 16, lift: true});
  }
  // Circe's spell: two stretches clear of gaps and the high map piece, each inside one 3,200px
  // section so remixes move them whole; a sprig of moly lies on the ground at the start of each.
  const spells = id === 'circe' ? SPELLS.map(s => ({...s})) : [];
  spells.forEach((s, i) => items.push({id: `circe-moly-${i + 1}`, kind: 'moly', x: s.x - 60, y: 405}));
  // Charybdis's whirlpools take the place of two crab encounters on the strait: the same clear
  // stretch of ground, now crossed by jumping instead of over a monster.
  const currents: {x: number; w: number}[] = [];
  if (id === 'strait')
    for (const n of [2, 4]) {
      const i = enemies.findIndex(e => e.id === `strait-enemy-ground-${n}`);
      currents.push({x: enemies[i].x - CURRENT_W / 2, w: CURRENT_W});
      enemies.splice(i, 1);
    }
  const safe = safePoints({gaps, obstacles, enemies}, [0, 3000, 6900, 9000, 12000, 14400, 17000, 20100, 23000]);
  return {
    id,
    ...meta[id],
    gaps,
    obstacles,
    platforms,
    winds,
    ...(spells.length ? {spells} : {}),
    ...(currents.length ? {currents} : {}),
    safe,
    items,
    enemies,
  };
}
export const SPIKES = {w: 96, h: 46} as const;
export const SPELLS = [
  {x: 10100, w: 2200},
  {x: 20400, w: 1900},
] as const;
// Seconds of protection from one sprig of moly; long enough for the longest spell stretch.
export const MOLY_TIME = 9;
// The whirlpool's hold on the hero's feet, and the size and number of whirlpools on the strait.
export const CURRENT_PULL = 0.6;
const CURRENT_W = 340;
export const CRUMBLE_DELAY = 0.35;
// The column's foot stops at 404 like the giant's hand: a slide (top 410) passes, standing (376) is hit.
export const POUNDER = {w: 74, h: 190, bottom: 404} as const;
const POUNDERS = 2;
// A lift rises up to LIFT.rise above the ground and back, once every LIFT.period seconds.
export const LIFT = {rise: 120, period: 3.4} as const;
// A seesaw's middle stands SEESAW.rise above its ends while the hero is in the middle.
export const SEESAW = {rise: 28} as const;
// A fall returns to the nearest clear ground at most this far before the gap.
export const SAFE_LEAD = {min: 600, max: 2400} as const;
export function safePoints(c: Pick<Course, 'gaps' | 'obstacles' | 'enemies'>, candidates: number[]): number[] {
  const clear = (x: number) =>
    !c.gaps.some(g => x >= g.x - 200 && x <= g.x + g.w + 350) &&
    !c.obstacles.some(o => x >= o.x - 450 && x < o.x + o.w + 80) &&
    !c.enemies.some(e => e.x >= x - 120 && e.x < x + 450);
  const out = candidates.filter(clear);
  for (const g of c.gaps)
    for (let x = g.x - SAFE_LEAD.min; x >= g.x - SAFE_LEAD.max; x -= 50)
      if (clear(x)) {
        out.push(x);
        break;
      }
  return [...new Set(out)].sort((a, b) => a - b);
}
export const COURSES = Object.fromEntries(STAGES.map(id => [id, build(id)])) as Record<StageId, Course>;
export const MAP_STORIES = [
  ['귀환의 약속', '트로이를 떠난 오디세우스는 고향 이타카로 향했어요. 길고 긴 항해의 시작이에요.'],
  ['밤하늘의 길잡이', '고대의 뱃사람들은 별을 보며 바다 위에서 길을 찾았어요.'],
  ['지혜로운 영웅', '오디세우스의 가장 큰 힘은 용기와 지혜, 그리고 포기하지 않는 마음이에요.'],
  ['외눈박이 거인', '키클롭스는 커다란 눈 하나를 가진 거인이에요. 오디세우스는 동굴에서 탈출할 꾀를 냈어요.'],
  ['아무도 아닌 사람', '오디세우스는 거인에게 자신을 ‘아무도 아닌 사람’이라고 소개했어요.'],
  ['함께 찾은 출구', '영웅의 모험에는 늘 동료가 있었어요. 서로를 도와 어려움을 넘었지요.'],
  ['바람의 주인', '아이올로스는 바람을 다스렸어요. 그는 오디세우스에게 바람이 담긴 자루를 주었어요.'],
  ['고향을 향한 바람', '순풍이 불면 배는 고향으로 나아가요. 하지만 항해에는 예상하지 못한 일이 생기기도 해요.'],
  ['열린 바람 자루', '고향이 보일 즈음 선원들이 자루를 열었어요. 쏟아진 바람에 배는 다시 먼 바다로 밀려났지요.'],
  [
    '마녀 키르케',
    '키르케는 마법의 약으로 선원들을 돼지로 바꾸어 버렸어요. 오디세우스는 동료를 구하러 숲으로 들어갔어요.',
  ],
  [
    '헤르메스의 약초',
    '헤르메스는 오디세우스에게 몰리라는 하얀 꽃의 약초를 주었어요. 몰리는 키르케의 마법을 막아 주었지요.',
  ],
  ['다시 사람으로', '마법이 통하지 않자 키르케는 선원들을 다시 사람으로 돌려놓고, 다음 항해의 길을 알려 주었어요.'],
  ['세이렌의 노래', '세이렌은 아름다운 노래로 뱃사람을 바위섬으로 불렀어요. 선원들은 밀랍으로 귀를 막았어요.'],
  [
    '돛대에 묶인 영웅',
    '노래를 듣고 싶었던 오디세우스는 자신을 돛대에 묶어 달라고 했어요. 지혜로운 약속이 모두를 지켰어요.',
  ],
  [
    '노를 젓는 동료들',
    '노래를 지나온 선원들은 다시 힘을 모아 노를 저었어요. 하지만 앞에는 더 좁은 해협이 기다리고 있었지요.',
  ],
  [
    '스킬라와 카리브디스',
    '해협 한쪽 절벽에는 머리 여섯 개의 스킬라가, 다른 쪽에는 바닷물을 삼키는 소용돌이 카리브디스가 있었어요.',
  ],
  ['소용돌이를 피해', '오디세우스는 키르케의 조언대로 소용돌이에서 멀리, 절벽 쪽으로 배를 몰아 해협을 빠져나왔어요.'],
  [
    '홀로 남은 항해',
    '해협을 지난 뒤 배를 모두 잃은 오디세우스는 칼립소의 섬에 오래 머물다, 뗏목을 타고 다시 고향으로 떠났어요.',
  ],
  [
    '거지로 변장한 왕',
    '아테나는 오디세우스를 늙은 거지로 변장시켰어요. 궁전에는 그의 자리를 노리는 구혼자들이 가득했지요.',
  ],
  [
    '활 시위의 시험',
    '페넬로페는 남편의 활에 시위를 걸어 열두 도끼 구멍을 꿰뚫는 사람과 결혼하겠다고 했어요. 해낸 사람은 거지로 변장한 오디세우스뿐이었어요.',
  ],
  ['마침내 이타카', '긴 여정 끝에 돌아온 고향. 오디세우스의 귀환 이야기는 《오디세이아》에 전해져요.'],
];
