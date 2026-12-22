import {dailySpec} from '../levels/daily';
import {BOSSES} from '../levels/bosses';
import {sectionsPassed} from '../levels/endless';
import {COURSES, STAGES} from '../levels/courses';
import {VARIANT_LABELS} from '../levels/variants';
import {quizIds} from '../levels/quiz';
import {STAGE_VIEW, regionArt} from '../assets/terrain';
import {button} from './html';
import {bookNav} from './book-nav';
import {tabbed} from './tabs';
import {harborArt, harborRequirements, harborUnlocks, journalCards} from './adventure-view';
import type {App} from './app';
// The special voyages, the journal and the harbor: pages opened from the start screen's lower menu.
// Loaded just after the start screen (or on first use), so they do not weigh on it.
const endlessCards = (app: App) =>
  `<section class="endless-section"><span class="eyebrow">ENDLESS VOYAGE</span><h2>끝없는 항해</h2><p>섬의 여섯 구간이 날마다 다른 순서로 이어져요. 체력이 다할 때까지 얼마나 멀리 갈 수 있을까요? 지도는 나오지 않고 일반 기록과 따로 남겨요.</p><div class="trial-grid stages">${STAGES.map(
    id => {
      const open = app.store.data.stages[id].complete,
        r = app.store.data.endless[id];
      return `<section class="trial-card"><h2>${COURSES[id].name}</h2><p>${r ? `최고 ${Math.floor(r.bestDistance / 10).toLocaleString()}m · ${sectionsPassed(r.bestDistance)}구간 · ${r.bestScore.toLocaleString()}점` : '아직 기록 전'}</p>${button('endless:' + id, open ? '끝없는 항해 출발' : '해당 섬 완주 후 열려요', 'primary', open ? '' : 'disabled')}${open ? button('shuffle:' + id, '🔀 오늘의 셔플 항로', 'secondary') : ''}</section>`;
    },
  ).join('')}</div></section>`;
function dailyCard(app: App) {
  const d = dailySpec(),
    r = app.store.data.expeditions.daily.find(r => r.date === d.date);
  return `<section class="daily-card"><span class="eyebrow">TODAY’S VOYAGE · ${d.date} 한국 날짜</span><h2>${d.name}</h2><p>${d.description}</p><p>출항의 해변 · ${VARIANT_LABELS.beach[d.variant].name} · 약 75초</p><p>${r ? `최고 ${r.bestScore}점 · ${r.complete ? '✓ 오늘 도전 성공' : '다시 도전할 수 있어요'}` : '오늘의 첫 항해를 시작해 보세요.'}</p>${button('daily', '오늘의 항해 시작', 'primary')}<small>기기 시각을 사용해요. 최근 14일을 보관하며 온라인 순위는 제공하지 않아요.</small></section>`;
}
export const challengesMarkup = (app: App) =>
  `<div class="page challenges">${app.header('특별 항해')}<div class="page-heading"><span class="eyebrow">READ THE PATTERN</span><h1 tabindex="-1">예고를 읽고, 한 번 더!</h1><p>일반 항로의 점수·지도·해금과 별도로 기록해요.</p></div>${tabbed(
    'challenges',
    [
      [
        '⚔ 보스',
        `<div class="trial-grid stages">${STAGES.map(id => {
          const open = app.store.data.stages[id].complete,
            r = app.store.data.expeditions.bosses[id];
          return `<section class="trial-card">${regionArt(STAGE_VIEW[id], 'prepare-art')}<h2>${BOSSES[id].name}</h2><p>${BOSSES[id].description}</p><small>30초 · 체력 3 · 예고 후 공격 · 아이템 없음</small><p>${r ? `최고 ${r.bestScore}점 · ${r.complete ? '✓ 돌파' : '다시 도전'}` : '아직 도전 전'}</p>${button('boss:' + id, open ? '보스 도전' : '해당 섬 완주 후 열려요', 'primary', open ? '' : 'disabled')}</section>`;
        }).join('')}</div>`,
      ],
      ['∞ 끝없는 항해', endlessCards(app)],
      [
        '오늘 · 함께 · 만들기',
        `${dailyCard(app)}<section class="daily-card"><span class="eyebrow">PROLOGUE</span><h2>🎓 프롤로그: 트로이 탈출</h2><p>점프·숙이기·밟기·스프링·밧줄·추격을 한 칸씩 연습하는 30초 항해예요.${app.store.data.play.prologue ? ' ✓ 연습 완료' : ''}</p>${button('prologue', '연습 항해 출발', 'secondary')}</section><section class="daily-card"><span class="eyebrow">TWO SAILORS, ONE SCREEN</span><h2>👥 둘이서 번갈아 달리기</h2><p>한 화면에서 두 명이 같은 코스를 차례로 달리고 팀 점수를 만들어요.</p>${button('duo', '둘이서 달리기', 'primary')}</section><section class="daily-card"><span class="eyebrow">BUILD YOUR OWN VOYAGE</span><h2>⚒ 나만의 코스 만들기</h2><p>열 칸에 블록을 골라 코스를 만들고 QR로 친구에게 보내요.</p>${button('maker', '코스 만들기', 'primary')}</section><section class="daily-card"><span class="eyebrow">FOR TEACHERS</span><h2>교사용 대회</h2><p>코스를 정해 QR로 학생을 초대하고, 결과 QR을 찍어 순위를 모아요.</p>${button('contests', '대회 열기·순위 보기', 'secondary')}</section>`,
      ],
    ],
  )}</div>`;
export function journalMarkup(app: App) {
  const j = app.store.data.journal,
    [stamps, constellations, stories, combos] = journalCards(j);
  return `<div class="page journal">${app.header('모험 수첩')}<div class="page-heading"><span class="eyebrow">YOUR OWN ODYSSEY</span><h1 tabindex="-1">나만의 모험을 채워요</h1><p>도전 도장과 발견은 결과 화면에서 기록돼요. 점수와 별빛을 소비하지 않아요.</p></div>${bookNav('journal')}${tabbed(
    'journal',
    [
      ['도장', stamps],
      ['별자리', constellations],
      [
        '이야기 · 길',
        stories +
          combos +
          `<section class="journal-section"><h2>다시 달릴 항로</h2><p>${STAGES.map(id => `${COURSES[id].name}: ${j.routes.includes(id + '-upper') ? '✓ 높은 길' : '○ 높은 길'} · ${j.routes.includes(id + '-lower') ? '✓ 아래 길' : '○ 아래 길'}`).join('<br>')}</p></section>`,
      ],
      [
        '퀴즈 · 읽기',
        `<section class="journal-section"><h2>신화 퀴즈</h2><p>맞힌 문제 ${app.store.data.quiz.length} / ${quizIds.length}</p>${button('quiz', '한 문제 풀기', 'secondary')}<p>📒 오답 노트 ${app.store.data.play.missed.length}문제 · 다시 맞힌 문제 ${app.store.data.play.mastered}</p>${app.store.data.play.missed.length ? button('retry', '오답 노트 풀기', 'secondary') : ''}</section><section class="journal-section"><h2>읽기와 낱말</h2><p>완주한 섬의 짧은 글을 읽고 답해요. 다 읽은 섬 ${app.store.data.play.readings.length}/${STAGES.length}</p><div class="button-row">${button('readings', '📖 섬 이야기 읽기', 'secondary')}${button('cards', '📇 인물 낱말 카드', 'secondary')}</div></section><section class="journal-section"><h2>오디세이아 연대기</h2><p>트로이에서 이타카까지, 완주한 섬의 그림 이야기를 다시 봐요.</p>${button('chronicle', '연대기 보기', 'secondary')}</section><section class="journal-section"><h2>업적과 주간 도전</h2><p>배지·이번 주 도전·항해 달력을 한눈에 봐요.</p>${button('feats', '업적 보기', 'secondary')}</section>`,
      ],
    ],
  )}<div class="page-foot">${button('islands', '다음 모험으로 →', 'primary')}</div></div>`;
}
export function harborMarkup(app: App) {
  const save = app.store.data,
    done = STAGES.filter(id => save.stages[id].complete).length,
    maps = STAGES.reduce((n, id) => n + save.stages[id].maps.length, 0),
    unlocks = harborUnlocks(save.journal, done, maps);
  return `<div class="page harbor">${app.header('이타카 항구')}<div class="page-heading"><span class="eyebrow">A HOME WORTH RETURNING TO</span><h1 tabindex="-1">모험이 쌓이는 우리 항구</h1><p>배·등대·동료의 집·별빛 깃발·축제를 하나씩 완성해요. ${unlocks.filter(Boolean).length}/5 완성</p></div><div class="harbor-picture">${harborArt(unlocks, save.preferences.sail)}</div><div class="harbor-checklist">${harborRequirements.map((text, i) => `<span class="${unlocks[i] ? 'complete' : ''}">${unlocks[i] ? '✓' : '○'} ${text}</span>`).join('')}</div><div class="page-foot">${button('islands', '항구를 위한 모험 →', 'primary')}${button('journal', '모험 수첩', 'secondary')}</div></div>`;
}
