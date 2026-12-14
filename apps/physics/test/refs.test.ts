/** The four Example nodes (subject.yaml runningExample.refs, tutor-response §4). */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

const app = path.resolve(import.meta.dirname, '..');
const subj = parse(fs.readFileSync(path.join(app, 'subject.yaml'), 'utf8'));
const graph = parse(fs.readFileSync(path.join(app, 'content', 'graph.yaml'), 'utf8'));
const refs: { id: string; at: string; figure: string; about: string; numbers: string; comesBack?: Record<string, string[]>; comesBackWhy?: Record<string, string> }[] = subj.runningExample.refs;
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const ids = new Set(graph.maps[0].nodes.map((n: { id: string }) => n.id));

describe('physics Example nodes', () => {
  it('four of them, beside KIN, OSC, THERM and ESTAT, each with its own figure', () => {
    expect(refs.map((r) => r.id + '@' + r.at)).toEqual(['ball@KIN', 'osc@OSC', 'gas@THERM', 'cap@ESTAT']);
    for (const r of refs) expect(r.figure).toBe('ex-' + r.id);
  });
  it('short bullet lists under 400 words', () => {
    for (const r of refs) { expect(words(r.about + ' ' + r.numbers)).toBeLessThan(400); for (const k of ['about', 'numbers'] as const) for (const l of r[k].trim().split('\n')) expect(l, r.id + '.' + k).toMatch(/^- /); }
  });
  it('comes-back lists name real boxes after the host, each with a why', () => {
    for (const r of refs) {
      const chain = r.comesBack?.chain ?? [];
      expect(chain.length, r.id).toBeGreaterThan(0);
      for (const b of chain) { expect(ids.has(b), r.id + ' ' + b).toBe(true); expect(b).not.toBe(r.at); expect((r.comesBackWhy?.[b] ?? '').length, r.id + ' why ' + b).toBeGreaterThan(10); }
    }
  });
});
