import {C} from '../config';
import type {Course} from './courses';
import type {Mission} from './play-dynamics';
// 처음 모드 captions on an ordinary run: each new thing is named once, just before it comes up,
// in one short line (shown over the course and read by screen readers).
export interface Caption {
  x: number;
  until: number;
  text: string;
}
export function firstRunGuide(
  course: Course,
  moves: {springs: number[]; ropes: number[]; missions: Mission[]},
): Caption[] {
  // The course's own hints fill the first 3200 px (jump, double jump, duck).
  const out: Caption[] = [{x: 3300, until: 4300, text: '✦ 별을 모으면 점수가 올라가요 · 하트 3개를 지켜요'}];
  const map = course.items.find(i => i.kind === 'map' && i.x - 700 > 4300);
  if (map) out.push({x: map.x - 700, until: map.x + 150, text: '🗺 지도 조각! 섬마다 3개 숨어 있어요'});
  const enemy = course.enemies.find(e => e.x - 900 > 3300);
  if (enemy)
    out.push({x: enemy.x - 900, until: enemy.x, text: '빨간 ❗가 붙은 건 몬스터: 점프로 넘거나 위에서 밟아요'});
  const power = course.items.find(i => !['star', 'map'].includes(i.kind) && i.x - 800 > 3300);
  if (power) out.push({x: power.x - 800, until: power.x, text: '금빛 동그라미 안은 먹으면 좋은 아이템이에요'});
  const combo = Math.max(4200, (enemy?.x ?? 0) + 600);
  out.push({x: combo, until: combo + 1400, text: '🔥 쉬지 않고 별을 모으면 콤보! 불꽃 막대가 차면 잠깐 무적이에요'});
  const mission = moves.missions[0];
  if (mission)
    out.push({x: mission.at - 1000, until: mission.at, text: '🎯 곧 돌발 미션! 화면 위 글자를 보고 해내 보세요'});
  const spring = moves.springs[0];
  if (spring !== undefined) out.push({x: spring - 900, until: spring, text: '스프링은 밟기만 하면 높이 튀어 올라요'});
  const rope = moves.ropes[0];
  if (rope !== undefined) out.push({x: rope - 900, until: rope, text: '밧줄은 점프해서 잡아요'});
  const length = course.length ?? C.length;
  // One at a time, with room between them (at least 600 px, about two seconds), and no more than six:
  // taken in the order they were added (the most useful first), then shown along the course.
  const spaced: Caption[] = [],
    room = (c: Caption) => spaced.every(o => c.x >= o.until + 600 || c.until + 600 <= o.x);
  for (const c of out.filter(c => c.x >= 3300 && c.until <= length)) if (spaced.length < 6 && room(c)) spaced.push(c);
  return spaced.sort((a, b) => a.x - b.x);
}
