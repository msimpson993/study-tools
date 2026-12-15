import { h, clear } from './dom';
import type { AppContent, Question } from './types';
import type { Progress } from './progress';
import { quizTagOf } from './progress';
import { mountQuizFigure, type QuizFigureRegistry } from './quizfig';
import { copyRefButton, quizReference } from './copyref';
import { choiceOrder } from './choiceorder';

export interface QuizOpts {
  tags?: string[];
  title?: string;
  /** renderers for questions that carry a `figure` (see quizfig.ts) */ figures?: QuizFigureRegistry;
  openDive?(id: string): void;
  back(): void;
}

export function tagLabel(content: AppContent, tag: string): string {
  const tab = content.tabs?.find((x) => x.id === tag || x.quizTags?.includes(tag));
  if (tab) return tab.title;
  const d = content.dives.find((x) => x.id === tag);
  if (d) return d.title;
  for (const m of content.maps) { const n = m.nodes.find((x) => (x.quizTag ?? x.dive ?? x.id) === tag); if (n) return n.label; }
  for (const r of content.review ?? []) { if (r.quizTag === tag) return r.title; const sub = r.quizSubsets?.find((x) => x.tag === tag); if (sub) return sub.label; }
  const set = content.subject.quizSets?.find((x) => x.tag === tag); if (set) return set.label;
  return tag;
}

function shuffled<T>(a: T[]): T[] { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }

/** Quiz engine: multiple choice with instant feedback, recall flashcards (tap to flip), topic filter, missed-only, shuffle. */
export function mountQuiz(host: HTMLElement, content: AppContent, progress: Progress, opts: QuizOpts): () => void {
  const root = h('div', { class: 'quiz', dataset: { testid: 'quiz' } });
  host.append(root);
  let flash = false;
  let missedOnly = false;
  let shuffle = false;
  let activeTags: Set<string> | null = opts.tags && opts.tags.length ? new Set(opts.tags) : null;
  const tabIds = (content.tabs ?? []).map((x) => x.id);
  const tabTagSet = new Set((content.tabs ?? []).flatMap((x) => x.quizTags?.length ? x.quizTags : [x.id]));
  let tabFilter: string | null = null; // null = All tabs
  let list: Question[] = [];
  let idx = 0;
  let chosen: number | null = null;
  let revealed = false;
  let graded: boolean | null = null;
  let session: { ok: number; bad: number } = { ok: 0, bad: 0 };
  /** display order of each question's choices for this run: order[pos] = authored index. Fixed once per presentation so a re-render never reshuffles. */
  let orders = new Map<string, number[]>();
  const orderOf = (q: Question): number[] => { let o = orders.get(q.id); if (!o) { o = choiceOrder(q); orders.set(q.id, o); } return o; };
  const allTags = [...new Set(content.quiz.flatMap((q) => q.tags))];

  // a copied reference (#/quiz?qid=…) opens on that question, once
  let pendingQid: string | null = typeof location !== 'undefined' ? new URLSearchParams(location.hash.split('?')[1] ?? '').get('qid') : null;

  const subsetLabel = (q: Question) => [...(content.review ?? []).flatMap((r) => r.quizSubsets ?? []), ...(content.subject.quizSets ?? [])].find((x) => q.tags.includes(x.tag))?.label ?? '';

  /** map order: rank each question by the first box (on the first map, main chain order) whose quiz tag it carries; a box's own quick check leads its group */
  function chainOrder(qs: Question[]): Question[] {
    const nodes = content.maps[0]?.nodes ?? [];
    const rank = (q: Question) => { const i = nodes.findIndex((n) => q.tags.includes(quizTagOf(n))); return i < 0 ? nodes.length : i; };
    const askOf = new Map<string, number>(); nodes.forEach((n, i) => { if (n.pop?.ask && !askOf.has(n.pop.ask)) askOf.set(n.pop.ask, i); });
    return qs.map((q, i) => ({ q, i, r: askOf.get(q.id) ?? rank(q), a: askOf.has(q.id) ? 0 : 1 })).sort((x, y) => x.r - y.r || x.a - y.a || x.i - y.i).map((x) => x.q);
  }

  function rebuild() {
    let qs = content.quiz.filter((q) => (!tabFilter || q.tags.includes(tabFilter)) && (!activeTags || q.tags.some((tg) => activeTags!.has(tg))));
    if (missedOnly) qs = qs.filter((q) => progress.answer(q.id) === 'm');
    list = shuffle ? shuffled(qs) : content.subject.quizOrder === 'chain' ? chainOrder(qs) : qs;
    idx = 0;
    if (pendingQid) { const at = list.findIndex((q) => q.id === pendingQid); if (at >= 0) idx = at; pendingQid = null; }
    chosen = null; revealed = false; graded = null; session = { ok: 0, bad: 0 }; orders = new Map();
  }

  function grade(q: Question, ok: boolean) {
    graded = ok; progress.setAnswer(q.id, ok);
    if (ok) session.ok++; else session.bad++;
  }

  function next() { idx++; chosen = null; revealed = false; graded = null; render(); }

  let figCleanups: (() => void)[] = [];
  function render() {
    figCleanups.forEach((f) => f()); figCleanups = [];
    clear(root);
    const title = opts.title ?? 'Self-check';
    root.append(h('div', { class: 'row' },
      h('button', { class: 'tbtn', onclick: opts.back }, '← Back'),
      h('b', null, title),
      h('span', { style: 'flex:1' }),
      h('div', { class: 'st-seg', style: 'flex:0 0 auto;min-width:200px' },
        h('button', { class: flash ? '' : 'on', dataset: { mode: 'quiz' }, onclick: () => { flash = false; rebuild(); render(); } }, 'Quiz'),
        h('button', { class: flash ? 'on' : '', dataset: { mode: 'flash' }, onclick: () => { flash = true; rebuild(); render(); } }, 'Flashcards'))));
    // filters
    if (tabIds.length) {
      const tabRow = h('div', { class: 'chips quiz-tab-filter', dataset: { testid: 'quiz-tab-filter' }, role: 'group', 'aria-label': 'Filter by tab' });
      tabRow.append(h('button', { class: `chip${!tabFilter ? ' on' : ''}`, dataset: { tab: 'all' }, onclick: () => { tabFilter = null; rebuild(); render(); } }, 'All'));
      for (const id of tabIds) {
        const tab = content.tabs!.find((x) => x.id === id)!;
        const short = ({ overview: 'Overview', motor: 'Motor', borer: 'Boring machine', disk: 'Disk head', engine: 'Engine' } as Record<string, string>)[id] ?? tab.title;
        tabRow.append(h('button', { class: `chip${tabFilter === id ? ' on' : ''}`, dataset: { tab: id }, onclick: () => { tabFilter = id; rebuild(); render(); } }, short));
      }
      root.append(tabRow);
    }
    const chips = h('div', { class: 'chips' });
    chips.append(h('button', { class: `chip${!activeTags ? ' on' : ''}`, onclick: () => { activeTags = null; rebuild(); render(); } }, 'All topics'));
    for (const t of allTags.filter((tg) => !tabTagSet.has(tg))) chips.append(h('button', { class: `chip${activeTags?.has(t) ? ' on' : ''}`, dataset: { tag: t }, onclick: () => { const n = new Set(activeTags ?? []); if (n.has(t)) n.delete(t); else n.add(t); activeTags = n.size ? n : null; rebuild(); render(); } }, tagLabel(content, t)));
    root.append(h('details', { class: 'fold', open: opts.tags && opts.tags.length ? undefined : undefined }, h('summary', null, 'Filter topics'), h('div', null, chips)));
    root.append(h('div', { class: 'row' },
      h('button', { class: `chip${missedOnly ? ' on' : ''}`, dataset: { testid: 'missed-only' }, onclick: () => { missedOnly = !missedOnly; rebuild(); render(); } }, 'Missed only'),
      h('button', { class: `chip${shuffle ? ' on' : ''}`, onclick: () => { shuffle = !shuffle; rebuild(); render(); } }, 'Shuffle')));
    if (!list.length) {
      root.append(h('div', { class: 'qcard' }, missedOnly ? 'Nothing missed in this selection. 🎉' : 'No questions are tagged to this selection yet. Pick another topic, or add questions to quiz.yaml.'));
      return;
    }
    if (idx >= list.length) {
      root.append(h('div', { class: 'qcard', dataset: { testid: 'quiz-done' } }, h('h3', null, 'Done'), h('p', null, `${session.ok} right, ${session.bad} missed out of ${list.length}.`),
        h('div', { class: 'row' }, h('button', { class: 'tbtn on', onclick: () => { rebuild(); render(); } }, 'Again'),
          session.bad ? h('button', { class: 'tbtn', onclick: () => { missedOnly = true; rebuild(); render(); } }, 'Missed only') : null,
          h('button', { class: 'tbtn', onclick: opts.back }, 'Back'))));
      return;
    }
    const q = list[idx];
    root.append(h('div', { class: 'prog' }, h('i', { style: `width:${(idx / list.length) * 100}%` })), h('div', { class: 'cm-sum' }, `Question ${idx + 1} of ${list.length}${content.subject.quizHideKind ? '' : ` · ${q.kind}`}${subsetLabel(q) ? ` · ${subsetLabel(q)}` : ''}`));
    const card = h('div', { class: 'qcard', dataset: { testid: 'qcard', qid: q.id } });
    card.append(h('div', { class: 'qcard-head' }, copyRefButton(() => quizReference(content, q))), h('div', { class: 'qtext', html: q.q }));
    if (q.figure) { const mf = mountQuizFigure(q.figure, opts.figures); figCleanups.push(mf.destroy); card.append(mf.el); }
    const isMcq = q.kind !== 'recall' && !!q.choices;
    if (flash || !isMcq) {
      // flashcard / recall: tap to flip, then self-grade
      const face = h('div', { class: 'flip', tabindex: 0, role: 'button', 'aria-label': 'Flip card', dataset: { testid: 'flip' }, onclick: () => { revealed = !revealed; render(); }, onkeydown: (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); revealed = !revealed; render(); } } });
      if (revealed) {
        const ans = isMcq ? `<p><b>${q.choices![q.answer!]}</b></p>${q.why ?? ''}` : (q.a ?? '');
        face.append(h('div', { class: 'why', html: ans }));
      } else face.append(h('div', { class: 'cm-sum' }, 'Tap or press Space to flip'));
      card.append(face);
      if (revealed) card.append(h('div', { class: 'row' },
        h('button', { class: 'tbtn on', dataset: { testid: 'got-it' }, onclick: () => { grade(q, true); next(); } }, 'I got it'),
        h('button', { class: 'tbtn', dataset: { testid: 'missed-it' }, onclick: () => { grade(q, false); next(); } }, 'Missed it')));
    } else {
      // `chosen` and data-choice are authored indices (grading is order-independent); the letter is the display position
      orderOf(q).forEach((i, pos) => {
        const c = q.choices![i];
        const cls = chosen === null ? '' : i === q.answer ? ' right' : i === chosen ? ' wrong' : '';
        card.append(h('button', { class: `choice${cls}`, disabled: chosen !== null, dataset: { choice: String(i), pos: String(pos) }, onclick: () => { chosen = i; grade(q, i === q.answer); render(); } }, h('b', null, String.fromCharCode(65 + pos)), h('span', { html: c })));
      });
      if (chosen !== null) {
        const wrong = chosen !== q.answer;
        card.append(h('div', { class: 'why', dataset: { testid: 'why' }, html: `<b>${wrong ? 'Not quite.' : 'Right.'}</b> ${q.why ?? ''}` }));
        const link = q.tags.find((t) => content.dives.some((d) => d.id === t));
        card.append(h('div', { class: 'row' },
          wrong && link ? h('button', { class: 'tbtn', dataset: { testid: 'review-link' }, onclick: () => opts.openDive?.(link) }, `Review: ${tagLabel(content, link)}`) : null,
          h('button', { class: 'tbtn on', dataset: { testid: 'next' }, onclick: next }, idx + 1 >= list.length ? 'Finish' : 'Next')));
      }
    }
    root.append(card);
  }

  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest?.('input,select,textarea')) return;
    const q = list[idx];
    if (!q) return;
    const isMcq = q.kind !== 'recall' && !!q.choices;
    if (!flash && isMcq) {
      const k = e.key.toLowerCase();
      const i = /^[1-6]$/.test(k) ? +k - 1 : /^[a-f]$/.test(k) ? k.charCodeAt(0) - 97 : -1;
      if (chosen === null && i >= 0 && i < q.choices!.length) { const a = orderOf(q)[i]; chosen = a; grade(q, a === q.answer); render(); }
      else if (chosen !== null && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); next(); }
    } else if (e.key === ' ' && !revealed) { e.preventDefault(); revealed = true; render(); }
  };
  document.addEventListener('keydown', onKey);
  rebuild();
  render();
  return () => { document.removeEventListener('keydown', onKey); figCleanups.forEach((f) => f()); root.remove(); };
}
