import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import Ajv from 'ajv';
import { sceneProblems } from '../../core/src/scenedefs';
import { createMarkdown, MathErrors } from './markdown';
import type { AppContent, MapDef, Dive, ReviewPage, Question, Term, FigureDef, Subject, TabPage, TabSection } from '../../core/src/types';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const schemaDir = path.join(repoRoot, 'schemas');

const ajv = new Ajv({ allErrors: true, strict: false });
const validators: Record<string, ReturnType<typeof ajv.compile>> = {};
function validator(name: string) {
  if (!validators[name]) {
    validators[name] = ajv.compile(JSON.parse(fs.readFileSync(path.join(schemaDir, `${name}.schema.json`), 'utf8')));
  }
  return validators[name];
}

function readYaml(file: string): unknown {
  return parseYaml(fs.readFileSync(file, 'utf8'));
}
function exists(p: string) { return fs.existsSync(p); }

export class ContentError extends Error {
  constructor(public problems: string[], app: string) {
    super(`Content errors in ${app}:\n - ${problems.join('\n - ')}`);
  }
}

function checkSchema(problems: string[], name: string, data: unknown, file: string) {
  const v = validator(name);
  if (!v(data)) {
    for (const e of v.errors ?? []) problems.push(`${file}${e.instancePath || '/'} ${e.message}${e.params && 'additionalProperty' in e.params ? ` (${e.params.additionalProperty})` : ''}`);
  }
}

function splitFrontMatter(src: string): { fm: unknown; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(src);
  if (!m) throw new Error('missing YAML front matter');
  return { fm: parseYaml(m[1]), body: m[2] };
}

/** True if the (possibly cyclic) directed graph has a cycle. */
export function hasCycle(ids: string[], edges: { from: string; to: string }[]): boolean {
  const indeg = new Map(ids.map((i) => [i, 0]));
  for (const e of edges) indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
  const q = ids.filter((i) => indeg.get(i) === 0);
  let seen = 0;
  while (q.length) {
    const u = q.pop()!; seen++;
    for (const e of edges) if (e.from === u) { indeg.set(e.to, indeg.get(e.to)! - 1); if (indeg.get(e.to) === 0) q.push(e.to); }
  }
  return seen !== ids.length;
}

export function nodeQuizTag(n: { id: string; dive?: string; quizTag?: string }): string {
  return n.quizTag ?? n.dive ?? n.id;
}

/** Load, validate and render one app's content. Throws ContentError listing every problem. */
export function loadApp(appDir: string): { content: AppContent; warnings: string[] } {
  const appName = path.basename(appDir);
  const cdir = path.join(appDir, 'content');
  const problems: string[] = [];
  const warnings: string[] = [];
  const mathErrors = new MathErrors();
  let where = appName;
  const md = createMarkdown(mathErrors, () => where);
  const inline = (s: string | undefined, w: string) => { where = w; return s ? md.renderInline(s) : ''; };
  const block = (s: string | undefined, w: string) => { where = w; return s ? md.render(s) : ''; };
  /** a box's short answer: inline as before, unless it holds a Markdown list, which renders as real paragraphs and a bullet list (CS pass 5, issue 2) */
  const shortMd = (s: string | undefined, w: string) => (s && /(^|\n)\s*([-*+]|\d+\.)\s/.test(s) ? block(s, w).trim() : inline(s, w));


  /** figures.yaml may write `options: [open, closed]`; controls.ts wants {value, label}. */
  const normalizeFigureOptions = (figures: { controls?: { options?: unknown[] }[] }[]) => {
    for (const f of figures ?? []) for (const c of f.controls ?? []) {
      if (!c.options) continue;
      c.options = c.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
    }
  };
  /** Pop-up / quiz figure params may list several values (`K: [20, 100]`); the schema is a scalar, so join them. */
  const flattenFigParams = (params?: Record<string, unknown>) => {
    if (!params) return;
    const scalar = (x: unknown) => x === null || ['number', 'string', 'boolean'].includes(typeof x);
    for (const k of Object.keys(params)) {
      const v = params[k];
      if (Array.isArray(v) && v.every(scalar)) params[k] = v.map(String).join(',');
    }
  };

  const subject = readYaml(path.join(appDir, 'subject.yaml')) as Subject & { expect?: Record<string, number> };
  checkSchema(problems, 'subject', subject, 'subject.yaml');

  const tabDir = path.join(cdir, 'tabs');
  const hasTabs = exists(tabDir) && fs.readdirSync(tabDir).some((f) => f.endsWith('.md'));

  // ---------- graph ----------
  const maps: MapDef[] = [];
  const graphFile = path.join(cdir, 'graph.yaml');
  if (exists(graphFile)) {
    const g = readYaml(graphFile) as { maps: any[] };
    for (const m of g.maps ?? []) for (const n of m.nodes ?? []) for (const f of n.pop?.figures ?? []) flattenFigParams(f.params);
    checkSchema(problems, 'graph', g, 'graph.yaml');
    for (const m of g.maps ?? []) {
      const ids = new Set<string>();
      for (const n of m.nodes ?? []) {
        if (ids.has(n.id)) problems.push(`graph.yaml ${m.id}: duplicate node id ${n.id}`);
        ids.add(n.id);
      }
      if (!ids.has('root')) problems.push(`graph.yaml ${m.id}: missing a node with id "root" (the central question)`);
      const pairs = new Set<string>();
      for (const e of m.edges ?? []) {
        if (!ids.has(e.from) || !ids.has(e.to)) problems.push(`graph.yaml ${m.id}: dangling edge ${e.from} -> ${e.to}`);
        const k = `${e.from}__${e.to}`;
        if (pairs.has(k)) problems.push(`graph.yaml ${m.id}: duplicate edge ${k}`);
        pairs.add(k);
      }
      if (hasCycle([...ids], m.edges ?? [])) problems.push(`graph.yaml ${m.id}: the map has a cycle`);
      // every node must be reachable from root
      const reach = new Set<string>(['root']);
      for (let i = 0; i < ids.size; i++) for (const e of m.edges ?? []) if (reach.has(e.from)) reach.add(e.to);
      for (const id of ids) if (!reach.has(id)) problems.push(`graph.yaml ${m.id}: node ${id} is not reachable from root`);
      maps.push({
        id: m.id, title: m.title, caption: m.caption, seriesNames: m.seriesNames,
        nodes: (m.nodes ?? []).map((n: any) => ({
          id: n.id, label: n.label, detail: n.detail, kind: n.kind, series: n.series, ...(n.shelf ? { shelf: true } : {}), ...(n.examples ? { examples: n.examples } : {}), ...(n.exampleWhy ? { exampleWhy: inline(n.exampleWhy, `graph.yaml ${m.id}/${n.id} exampleWhy`) } : {}),
          short: shortMd(n.short, `graph.yaml ${m.id}/${n.id}`),
          eq: n.eq,
          eqHtml: n.eqTex ? (where = `graph.yaml ${m.id}/${n.id} eqTex`, md.renderInline(`$${n.eqTex}$`)) : undefined,
          why: n.why ? inline(n.why, `${m.id}/${n.id}`) : undefined,
          recognize: n.recognize ? inline(n.recognize, `${m.id}/${n.id}`) : undefined,
          trap: n.trap ? inline(n.trap, `${m.id}/${n.id}`) : undefined,
          predict: n.predict ? inline(n.predict, `${m.id}/${n.id}`) : undefined,
          addsToExample: n.addsToExample ? inline(n.addsToExample, `${m.id}/${n.id}`) : undefined,
          accountsFor: n.accountsFor ? inline(n.accountsFor, `${m.id}/${n.id}`) : undefined,
          exampleScene: n.exampleScene, dive: n.dive, live: n.live, quizTag: n.quizTag, link: n.link,
          ...(n.pop ? { pop: { rough: inline(n.pop.rough, `${m.id}/${n.id} pop`), eqKey: n.pop.eqKey ? inline(n.pop.eqKey, `${m.id}/${n.id} pop`) : undefined, figures: n.pop.figures, figCaption: n.pop.figCaption ? inline(n.pop.figCaption, `${m.id}/${n.id} pop`) : undefined, audio: n.pop.audio, example: n.pop.example ? inline(n.pop.example, `${m.id}/${n.id} pop`) : undefined, next: n.pop.next ? inline(n.pop.next, `${m.id}/${n.id} pop`) : undefined, ask: n.pop.ask } } : {}),
        })),
        edges: (m.edges ?? []).map((e: any) => ({
          from: e.from, to: e.to, label: e.label, dashed: e.dashed, eq: e.eq, ...(e.reverse ? { reverse: true } : {}), ...(e.side ? { side: true } : {}), ...(e.rank !== undefined ? { rank: e.rank } : {}),
          question: inline(e.question, `graph.yaml ${m.id}/${e.from}->${e.to}`),
          idea: inline(e.idea, `graph.yaml ${m.id}/${e.from}->${e.to}`),
          ...(e.why ? { why: block(e.why, `graph.yaml ${m.id}/${e.from}->${e.to}`) } : {}),
          ...(e.whyFigures ? { whyFigures: e.whyFigures } : {}),
          ...(e.whyFigCaption ? { whyFigCaption: inline(e.whyFigCaption, `graph.yaml ${m.id}/${e.from}->${e.to}`) } : {}),
        })),
      });
    }
  } else if (!hasTabs) {
    problems.push('content/graph.yaml is required: every page opens on the question map');
  }

  // ---------- dives ----------
  const dives: Dive[] = [];
  const diveDir = path.join(cdir, 'dives');
  if (exists(diveDir)) {
    for (const f of fs.readdirSync(diveDir).filter((x) => x.endsWith('.md')).sort()) {
      try {
        const { fm, body } = splitFrontMatter(fs.readFileSync(path.join(diveDir, f), 'utf8'));
        checkSchema(problems, 'dive', fm, `dives/${f}`);
        const d = fm as any;
        if (d.id !== f.replace(/\.md$/, '')) problems.push(`dives/${f}: id "${d.id}" must equal the file name`);
        if (body.trim().length < 80) problems.push(`dives/${f}: body is empty`);
        dives.push({ id: d.id, order: d.order, title: d.title, category: d.category, chain: d.chain ?? [], neighbors: d.neighbors ?? [], matlab: d.matlab, ...(d.level ? { level: d.level } : {}), ...(d.check ? { check: d.check } : {}), addsToExample: d.addsToExample ? inline(d.addsToExample, `dives/${f}`) : undefined, accountsFor: d.accountsFor ? inline(d.accountsFor, `dives/${f}`) : undefined, exampleScene: d.exampleScene, html: block(body, `dives/${f}`) });
      } catch (e) { problems.push(`dives/${f}: ${(e as Error).message}`); }
    }
  }

  dives.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.id.localeCompare(b.id));

  // ---------- review pages (mini exams: outside the map) ----------
  const review: ReviewPage[] = [];
  const reviewDir = path.join(cdir, 'review');
  if (exists(reviewDir)) {
    for (const f of fs.readdirSync(reviewDir).filter((x) => x.endsWith('.md')).sort()) {
      try {
        const { fm, body } = splitFrontMatter(fs.readFileSync(path.join(reviewDir, f), 'utf8'));
        checkSchema(problems, 'review', fm, `review/${f}`);
        const r = fm as any;
        if (r.id !== f.replace(/\.md$/, '')) problems.push(`review/${f}: id "${r.id}" must equal the file name`);
        if (body.trim().length < 80) problems.push(`review/${f}: body is empty`);
        review.push({ id: r.id, order: r.order, title: r.title, summary: inline(r.summary, `review/${f}`), covers: r.covers, quizTag: r.quizTag, quizSubsets: r.quizSubsets, html: block(body, `review/${f}`) });
      } catch (e) { problems.push(`review/${f}: ${(e as Error).message}`); }
    }
  }
  review.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.id.localeCompare(b.id));

  // ---------- quiz / glossary / figures ----------
  const quizRaw = exists(path.join(cdir, 'quiz.yaml')) ? (readYaml(path.join(cdir, 'quiz.yaml')) as any[]) : [];
  for (const q of quizRaw as { figure?: { params?: Record<string, unknown> } }[]) flattenFigParams(q.figure?.params);
  checkSchema(problems, 'quiz', quizRaw, 'quiz.yaml');
  const quiz: Question[] = quizRaw.map((q) => ({
    id: q.id, tags: q.tags, kind: q.kind,
    q: inline(q.q, `quiz ${q.id}`), choices: q.choices?.map((c: string) => inline(c, `quiz ${q.id}`)), answer: q.answer,
    a: q.a ? block(q.a, `quiz ${q.id}`) : undefined, why: q.why ? block(q.why, `quiz ${q.id}`) : undefined,
    figure: q.figure, ...(q.fixedOrder ? { fixedOrder: true } : {}),
  }));
  const qids = new Set<string>();
  for (const q of quizRaw) {
    if (qids.has(q.id)) problems.push(`quiz.yaml: duplicate id ${q.id}`);
    qids.add(q.id);
    if (q.kind !== 'recall' && q.choices && !(q.answer !== undefined && q.answer >= 0 && q.answer < q.choices.length)) {
      problems.push(`quiz.yaml ${q.id}: answer ${q.answer} is not one of the ${q.choices.length} choices`);
    }
  }

  // opt-in pop-up template and dive template: quiz ids must exist, pop-up figures must be registered when the app lists them
  for (const m of maps) for (const n of m.nodes) {
    if (n.pop?.ask && !qids.has(n.pop.ask)) problems.push(`graph.yaml ${m.id}/${n.id}: pop.ask "${n.pop.ask}" is not a quiz id`);
    const listed = subject.quizFigures;
    for (const f of n.pop?.figures ?? []) if (listed && !listed.includes(f.id)) problems.push(`graph.yaml ${m.id}/${n.id}: pop figure "${f.id}" is not in subject.yaml quizFigures`);
    for (const a of n.pop?.audio ?? []) if (!subject.audio?.includes(a)) problems.push(`graph.yaml ${m.id}/${n.id}: pop audio "${a}" is not in subject.yaml audio`);
  }
  for (const d of dives) for (const id of d.check ?? []) if (!qids.has(id)) problems.push(`dives/${d.id}.md: check "${id}" is not a quiz id`);

  const glossary: Term[] = exists(path.join(cdir, 'glossary.yaml')) ? (readYaml(path.join(cdir, 'glossary.yaml')) as Term[]) : [];
  checkSchema(problems, 'glossary', glossary, 'glossary.yaml');
  const glossaryR = glossary.map((t) => ({ ...t, meaning: inline(t.meaning, `glossary ${t.term}`) }));

  const figures: FigureDef[] = exists(path.join(cdir, 'figures.yaml')) ? (readYaml(path.join(cdir, 'figures.yaml')) as FigureDef[]) : [];
  normalizeFigureOptions(figures);
  checkSchema(problems, 'figures', figures, 'figures.yaml');
  const figuresR = figures.map((f) => ({
    ...f,
    howToRead: typeof f.howToRead === 'string'
      ? inline(f.howToRead, `figure ${f.id}`)
      : Object.fromEntries(Object.entries(f.howToRead ?? {}).map(([k, v]) => [k, inline(v, `figure ${f.id}/${k}`)])),
    presets: f.presets.map((p) => ({ ...p, about: p.about ? inline(p.about, `figure ${f.id}/${p.id}`) : undefined })),
  }));
  for (const f of figures) {
    const ids = new Set(f.controls.map((c) => c.id));
    for (const p of f.presets) for (const k of Object.keys(p.set)) if (!ids.has(k)) problems.push(`figures.yaml ${f.id}/${p.id}: preset sets "${k}", which is not a visible control`);
  }

  // ---------- tabs (optional one-off layout: no question map) ----------
  const tabs: TabPage[] = [];
  const slug = (title: string) => title.toLowerCase().replace(/[()]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const headingIds = (html: string): { html: string; sections: TabSection[] } => {
    const sections: TabSection[] = [];
    const next = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (_m, inner: string) => {
      const title = String(inner).replace(/<[^>]+>/g, '').trim();
      const id = slug(title);
      sections.push({ id, title });
      return `<h2 id="${id}">${inner}</h2>`;
    });
    return { html: next, sections };
  };
  if (hasTabs) {
    const seen = new Set<string>();
    for (const f of fs.readdirSync(tabDir).filter((x) => x.endsWith('.md')).sort()) {
      try {
        const { fm, body } = splitFrontMatter(fs.readFileSync(path.join(tabDir, f), 'utf8'));
        const d = fm as { id: string; order?: number; title: string; summary?: string; figures?: string[]; quizTags?: string[] };
        if (!d.id || !d.title) problems.push(`tabs/${f}: front matter needs id and title`);
        if (d.id && seen.has(d.id)) problems.push(`tabs/${f}: duplicate tab id ${d.id}`);
        if (d.id) seen.add(d.id);
        const rendered = headingIds(block(body, `tabs/${f}`));
        tabs.push({
          id: d.id, order: d.order ?? 999, title: d.title, summary: inline(d.summary, `tabs/${f}`),
          ...(d.figures ? { figures: d.figures } : {}), ...(d.quizTags ? { quizTags: d.quizTags } : {}),
          html: rendered.html, sections: rendered.sections,
        });
      } catch (e) { problems.push(`tabs/${f}: ${(e as Error).message}`); }
    }
    tabs.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    if (!tabs.length) problems.push('content/tabs/: no tab markdown files');
    const ids = new Set(tabs.map((x) => x.id));
    for (const tab of tabs) {
      for (const fig of tab.figures ?? []) if (!figures.some((f) => f.id === fig)) problems.push(`tabs/${tab.id}: figures lists "${fig}", which is not in figures.yaml`);
    }
  }

  // ---------- extra (examples.yaml) ----------
  const extra: Record<string, unknown> = {};
  if (exists(path.join(cdir, 'examples.yaml'))) {
    const ex = readYaml(path.join(cdir, 'examples.yaml')) as any;
    checkSchema(problems, 'examples', ex, 'examples.yaml');
    extra.examples = ex;
    const ids = new Set<string>();
    for (const e of ex.examples ?? []) {
      if (ids.has(e.id)) problems.push(`examples.yaml: duplicate id ${e.id}`);
      ids.add(e.id);
      if (e.extra && !ex.defs?.[e.extra]) problems.push(`examples.yaml ${e.id}: unknown extra "${e.extra}"`);
      if (e.cat >= ex.categories.length) problems.push(`examples.yaml ${e.id}: cat ${e.cat} out of range`);
      if (subject.board && !subject.board.pairs.includes(e.sel)) problems.push(`examples.yaml ${e.id}: sel "${e.sel}" is not a board transform`);
    }
    for (const t of ex.tryThis ?? []) if (!ids.has(t.id)) problems.push(`examples.yaml tryThis: unknown example ${t.id}`);
  }

  // ---------- sections ----------
  const sectionsR = (subject.sections ?? []).map((s: any) => {
    if (s.kind === 'md') {
      const f = path.join(cdir, 'sections', s.file ?? `${s.id}.md`);
      if (!exists(f)) { problems.push(`sections: missing ${path.relative(appDir, f)}`); return s; }
      return { id: s.id, title: s.title, kind: s.kind, html: block(fs.readFileSync(f, 'utf8'), `sections/${s.id}.md`) };
    }
    return { id: s.id, title: s.title, kind: s.kind, ...(s.intro ? { intro: s.intro } : {}) };
  });
  if (!hasTabs && subject.sections && subject.sections[0] && subject.sections[0].kind !== 'map') problems.push('subject.yaml: the first section must be the map (map-first rule)');

  // ---------- colour families (node.series) ----------
  // The accent bar on a box means nothing unless the legend names it: warn when `series` is used without `seriesNames`; fail on an index with no name.
  for (const m of maps) {
    const used = [...new Set(m.nodes.map((n) => n.series).filter((x): x is number => x !== undefined))].sort();
    if (!used.length) continue;
    if (!m.seriesNames) { warnings.push(`graph.yaml ${m.id}: nodes use series ${used.join(', ')} but the map has no seriesNames (the legend cannot name the colours)`); continue; }
    for (const s of used) if (s >= m.seriesNames.length) problems.push(`graph.yaml ${m.id}: series ${s} is used but seriesNames has only ${m.seriesNames.length} names`);
    if (m.seriesNames.length > used[used.length - 1] + 1) warnings.push(`graph.yaml ${m.id}: seriesNames lists ${m.seriesNames.length} names but only series ${used.join(', ')} are used`);
  }

  // ---------- running example ----------
  // Policy: if subject.yaml declares `runningExample`, every non-root map node MUST carry `addsToExample` and every dive must have
  // one (own front matter, or inherited from a node that links to it): the build FAILS. If it declares none, we only WARN per map.
  const re = subject.runningExample;
  for (const m of maps) {
    const missing = m.nodes.filter((n) => n.id !== 'root' && !n.addsToExample).map((n) => n.id);
    if (!missing.length) continue;
    if (re) problems.push(`graph.yaml ${m.id}: nodes without addsToExample (running example "${re.title}"): ${missing.join(', ')}`);
    else warnings.push(`graph.yaml ${m.id}: no runningExample in subject.yaml; ${missing.length} nodes have no addsToExample`);
  }
  for (const d of dives) {
    if (!d.addsToExample) {
      const n = maps.flatMap((m) => m.nodes).find((x) => x.dive === d.id && x.addsToExample);
      if (n) { d.addsToExample = n.addsToExample; d.accountsFor ??= n.accountsFor; }
    }
    if (!d.exampleScene) { const n = maps.flatMap((m) => m.nodes).find((x) => x.dive === d.id && x.exampleScene); if (n) d.exampleScene = n.exampleScene; }
    if (re && !d.addsToExample) problems.push(`dives/${d.id}: no addsToExample (front matter, or a map node with dive: ${d.id} that has one)`);
  }
  // Example scenes: scene id and overlay names are checked against core's catalogue (packages/core/src/scenedefs.ts).
  const sceneId = re?.scene?.id;
  if (re?.scene) problems.push(...sceneProblems(re.scene.id, re.scene.overlays, 'subject.yaml runningExample.scene', re.scene.params, re.scene.diagram));
  const more = (re as { moreScenes?: { id: string; overlays?: string[]; params?: Record<string, number>; diagram?: unknown }[] } | undefined)?.moreScenes ?? [];
  if (more.length && !sceneId) problems.push('subject.yaml runningExample.moreScenes needs runningExample.scene');
  more.forEach((m, i) => problems.push(...sceneProblems(m.id, m.overlays, `subject.yaml runningExample.moreScenes[${i}]`, m.params, m.diagram)));
  // Example nodes: each sits on a real box, and draws exactly one live thing (a core scene, or a figure the app registers)
  const refs = (re as { refs?: { id: string; at: string; label: string; title: string; scene?: { id: string; overlays?: string[]; params?: Record<string, number>; diagram?: unknown }; figure?: string; preset?: string; panels?: string[]; caption?: string; question?: string; about: string; numbers: string }[] } | undefined)?.refs ?? [];
  const refsR = refs.map((r) => ({ ...r, about: block(r.about, `runningExample.refs.${r.id}.about`), numbers: block(r.numbers, `runningExample.refs.${r.id}.numbers`), caption: r.caption ? inline(r.caption, `runningExample.refs.${r.id}.caption`) : undefined, comesBackWhy: (r as { comesBackWhy?: Record<string, string> }).comesBackWhy ? Object.fromEntries(Object.entries((r as { comesBackWhy?: Record<string, string> }).comesBackWhy!).map(([k, v]) => [k, inline(v, `runningExample.refs.${r.id}.comesBackWhy.${k}`)])) : undefined }));
  { const seenRef = new Set<string>();
    refs.forEach((r, i) => {
      const where = `subject.yaml runningExample.refs[${i}] (${r.id})`;
      if (seenRef.has(r.id)) problems.push(`${where}: duplicate id`); seenRef.add(r.id);
      if (!maps.some((m) => m.nodes.some((n) => n.id === r.at))) problems.push(`${where}: at "${r.at}" is not a box on any map`);
      if (!!r.scene === !!r.figure) problems.push(`${where}: give exactly one of scene or figure`);
      if (r.scene) problems.push(...sceneProblems(r.scene.id, r.scene.overlays, where, r.scene.params, r.scene.diagram as never));
      // the example's introduction follows the map's pop-up rules: under 400 words of body, bullets (no block paragraphs)
      { const words = `${r.about} ${r.numbers}`.split(/\s+/).filter(Boolean).length; if (words > 400) problems.push(`${where}: about + numbers is ${words} words (keep the introduction under 400)`); }
      for (const k of ['about', 'numbers'] as const) if (r[k] && !/^\s*- /.test(r[k])) problems.push(`${where}: ${k} should be markdown bullets ("- **Lead:** …")`);
      if (r.panels && !r.figure) problems.push(`${where}: panels only apply to a figure`);
      for (const [mid, ids] of Object.entries((r as { comesBack?: Record<string, string[]> }).comesBack ?? {})) {
        const mm = maps.find((x) => x.id === mid); if (!mm) { problems.push(`${where}: comesBack map "${mid}" is not a map`); continue; }
        for (const b of ids) { const n = mm.nodes.find((x) => x.id === b); if (!n) problems.push(`${where}: comesBack.${mid} "${b}" is not a box on that map`); else if (!(n.examples ?? []).includes(r.id)) problems.push(`${where}: comesBack.${mid} "${b}" does not list ${r.id} in its examples`); }
      }
      { const cbw = (r as { comesBackWhy?: Record<string, string> }).comesBackWhy, cbIds = new Set(Object.values((r as { comesBack?: Record<string, string[]> }).comesBack ?? {}).flat());
        for (const b of Object.keys(cbw ?? {})) if (!cbIds.has(b)) problems.push(`${where}: comesBackWhy "${b}" is not in its comesBack list`); }
      if (r.figure) { const fd = figuresR.find((f: any) => f.id === r.figure) as any; if (!fd) problems.push(`${where}: figure "${r.figure}" is not in figures.yaml`); else if (r.preset && !(fd.presets ?? []).some((p: any) => p.id === r.preset)) problems.push(`${where}: figure "${r.figure}" has no preset "${r.preset}"`); }
    }); }
  // boxes' `examples` name real Example nodes, and a host box always uses its own example
  // (with no Example nodes at all the field is ignored: a warning, as for the other running-example fields)
  if (!refs.length) { const n = maps.reduce((k, m) => k + m.nodes.filter((x) => x.examples?.length).length, 0); if (n) warnings.push(`graph.yaml: ${n} boxes list examples, ignored: subject.yaml has no runningExample.refs`); }
  else for (const m of maps) for (const n of m.nodes) for (const x of n.examples ?? []) if (!refs.some((r) => r.id === x)) problems.push(`graph.yaml ${m.id}/${n.id}: examples: "${x}" is not a runningExample.refs id`);
  if (maps.some((m) => m.nodes.some((n) => n.examples))) for (const r of refs) for (const m of maps) { const host = m.nodes.find((n) => n.id === r.at); if (host && !(host.examples ?? []).includes(r.id)) problems.push(`graph.yaml ${m.id}/${r.at}: host of Example node "${r.id}" must list it in examples`); }
  for (const [id, sec] of Object.entries(subject.glossaryTopics ?? {})) {
    if (!maps.some((m) => m.nodes.some((n) => n.id === id))) problems.push(`subject.yaml glossaryTopics: "${id}" is not a box`);
    if (!glossary.some((t: any) => t.section === sec)) problems.push(`subject.yaml glossaryTopics.${id}: "${sec}" is not a glossary section`);
  }
  const allowed = new Set([sceneId, ...more.map((m) => m.id)].filter(Boolean) as string[]);
  /** the scene a node/dive draws: its own `scene` (must be one of the subject's) or the subject's first */
  const sceneOf = (ref: { scene?: string }, where: string): string => { if (ref.scene && !allowed.has(ref.scene)) problems.push(`${where}: exampleScene.scene "${ref.scene}" is not one of the subject's scenes (${[...allowed].join(', ')})`); return ref.scene ?? sceneId!; };
  for (const m of maps) for (const n of m.nodes) if (n.exampleScene) { if (!sceneId) warnings.push(`graph.yaml ${m.id}/${n.id}: exampleScene is ignored: subject.yaml has no runningExample.scene`); else problems.push(...sceneProblems(sceneOf(n.exampleScene, `graph.yaml ${m.id}/${n.id}`), n.exampleScene.overlays, `graph.yaml ${m.id}/${n.id} exampleScene`, n.exampleScene.params, n.exampleScene.diagram)); }
  for (const d of dives) {
    if (d.exampleScene) { if (!sceneId) warnings.push(`dives/${d.id}: exampleScene is ignored: subject.yaml has no runningExample.scene`); else problems.push(...sceneProblems(sceneOf(d.exampleScene, `dives/${d.id}`), d.exampleScene.overlays, `dives/${d.id} exampleScene`, d.exampleScene.params, d.exampleScene.diagram)); }
    else if (sceneId) warnings.push(`dives/${d.id}: no exampleScene; the scene's default overlays are shown`);
  }
  for (const ref of mathErrors.figureRefs) {
    const f = figures.find((x) => x.id === ref.id);
    if (!f) problems.push(`${ref.where}: figure:${ref.id} is not in figures.yaml`);
    else if (ref.preset && !f.presets.some((p) => p.id === ref.preset)) problems.push(`${ref.where}: figure:${ref.id} has no preset "${ref.preset}"`);
  }
  for (const ref of mathErrors.pictureRefs) if (subject.quizFigures && !subject.quizFigures.includes(ref.id)) problems.push(`${ref.where}: picture:${ref.id} is not in subject.yaml quizFigures`);

  // ---------- cross checks ----------
  const diveIds = new Set(dives.map((d) => d.id));
  const cats = new Set((subject.categories ?? []).map((c) => c.id));
  for (const d of dives) {
    if (subject.categories && !cats.has(d.category)) problems.push(`dives/${d.id}: unknown category ${d.category}`);
    for (const nb of d.neighbors) if (!diveIds.has(nb)) problems.push(`dives/${d.id}: neighbor "${nb}" is not a dive`);
  }
  const figIds = new Set(figures.map((f) => f.id));
  const tags = new Set<string>();
  for (const m of maps) {
    for (const n of m.nodes) {
      tags.add(nodeQuizTag(n));
      if (n.dive && !diveIds.has(n.dive)) problems.push(`graph.yaml ${m.id}/${n.id}: dive "${n.dive}" does not exist`);
      if (!n.short.trim()) problems.push(`graph.yaml ${m.id}/${n.id}: empty short answer`);
      if (n.live) {
        const [kind, rest] = n.live.split(':');
        const ref = rest.split('?')[0];
        if (kind === 'figure' && !figIds.has(ref)) problems.push(`graph.yaml ${m.id}/${n.id}: live figure "${ref}" not in figures.yaml`);
        if (kind === 'board') {
          if (!subject.board?.pairs.includes(ref)) problems.push(`graph.yaml ${m.id}/${n.id}: live board pair "${ref}" is not in subject.board.pairs`);
          const pre = /preset=([A-Za-z0-9_-]+)/.exec(rest);
          const exs = ((extra.examples as any)?.examples ?? []).map((e: any) => e.id);
          if (pre && !exs.includes(pre[1])) problems.push(`graph.yaml ${m.id}/${n.id}: live preset "${pre[1]}" not in examples.yaml`);
        }
      }
      if (n.link?.href && n.link.href.startsWith('../')) {
        const target = n.link.href.split('/')[1];
        if (!exists(path.join(appDir, '..', target, 'subject.yaml'))) problems.push(`graph.yaml ${m.id}/${n.id}: link to unknown app "${target}"`);
      }
    }
  }
  // quiz figures: when the subject lists its renderers, every figure.id must be one of them (otherwise ids are checked at runtime, with a visible fallback)
  for (const q of quiz) if (q.figure && subject.quizFigures && !subject.quizFigures.includes(q.figure.id)) problems.push(`quiz.yaml ${q.id}: figure "${q.figure.id}" is not in subject.yaml quizFigures [${subject.quizFigures.join(', ')}]`);
  const reviewTags = new Set(review.flatMap((r) => [r.quizTag, ...(r.quizSubsets ?? []).map((x) => x.tag)]).filter(Boolean) as string[]);
  for (const s of (subject as { quizSets?: { tag: string }[] }).quizSets ?? []) reviewTags.add(s.tag); // off-map practice sets
  if (hasTabs) {
    const tabTags = new Set(tabs.flatMap((tab) => tab.quizTags?.length ? tab.quizTags : [tab.id]));
    for (const q of quiz) if (!q.tags.some((tg) => tabTags.has(tg))) problems.push(`quiz.yaml ${q.id}: has no tab tag (one of ${[...tabTags].join(', ')})`);
  } else {
    for (const q of quiz) {
      for (const t of q.tags) if (!tags.has(t) && !diveIds.has(t) && !reviewTags.has(t)) problems.push(`quiz.yaml ${q.id}: tag "${t}" matches no node/dive/review page`);
    }
  }
  // review pages: their self-test must exist, and in-page links to dives/nodes must resolve
  const nodeIds = new Set(maps.flatMap((m) => m.nodes.map((n) => n.id)));
  for (const r of review) {
    if (r.quizTag && !quiz.some((q) => q.tags.includes(r.quizTag!))) problems.push(`review/${r.id}: quizTag "${r.quizTag}" has no questions`);
    for (const sub of r.quizSubsets ?? []) {
      const inSet = quiz.filter((q) => q.tags.includes(sub.tag));
      if (!inSet.length) problems.push(`review/${r.id}: quizSubset "${sub.tag}" has no questions`);
      if (r.quizTag && inSet.some((q) => !q.tags.includes(r.quizTag!))) problems.push(`review/${r.id}: quizSubset "${sub.tag}" has questions outside the "${r.quizTag}" self-test`);
    }
    for (const m of r.html.matchAll(/href="#\/(dive|node)\/([A-Za-z0-9_-]+)/g)) {
      if (m[1] === 'dive' && !diveIds.has(m[2])) problems.push(`review/${r.id}: link to unknown dive "${m[2]}"`);
      if (m[1] === 'node' && !nodeIds.has(m[2])) problems.push(`review/${r.id}: link to unknown node "${m[2]}"`);
    }
  }
  if (subject.sections.some((s) => s.kind === 'review') && !review.length) problems.push('subject.yaml has a review section but content/review/ has no pages');

  // ---------- porting guard ----------
  const exp = subject.expect;
  if (exp) {
    const got = {
      maps: maps.length, nodes: maps.reduce((a, m) => a + m.nodes.length, 0), edges: maps.reduce((a, m) => a + m.edges.length, 0),
      dives: dives.length, review: review.length, quiz: quiz.length, examples: ((extra.examples as any)?.examples ?? []).length,
      tabs: tabs.length, glossary: glossaryR.length, figures: figuresR.length,
    } as Record<string, number>;
    for (const [k, v] of Object.entries(exp)) if (got[k] !== v) problems.push(`subject.yaml expect.${k} = ${v} but found ${got[k]} (content was dropped or added; update expect deliberately)`);
  }

  problems.push(...mathErrors.list);
  if (problems.length) throw new ContentError(problems, appName);

  const content: AppContent = {
    subject: { ...subject, sections: sectionsR as any, runningExample: re ? { title: re.title, summary: inline(re.summary, 'runningExample'), details: re.details ? block(re.details, 'runningExample.details') : undefined, scene: re.scene, moreScenes: (re as { moreScenes?: unknown[] }).moreScenes as never, refs: refsR.length ? refsR as never : undefined, ...((re as { comesBackSeenOnly?: boolean }).comesBackSeenOnly ? { comesBackSeenOnly: true } : {}) } : undefined },
    maps, dives, review, quiz, glossary: glossaryR as Term[], figures: figuresR as FigureDef[], extra, ...(tabs.length ? { tabs } : {}),
  };
  return { content, warnings };
}

export function listApps(): string[] {
  const dir = path.join(repoRoot, 'apps');
  return fs.readdirSync(dir).filter((d) => exists(path.join(dir, d, 'subject.yaml')) && !d.startsWith('_')).sort();
}
