/** Example-order guard for physics (core exampleguard.ts): the spring, the gas and the capacitor are not named, and their
 *  numbers are not used, on any path before the box that introduces them (tutor-response §6 guard words). */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { exampleLeaks, formatLeaks, type ExampleGuard } from '../../../packages/core/src/exampleguard';

const app = path.resolve(import.meta.dirname, '..');
const graph = parse(fs.readFileSync(path.join(app, 'content', 'graph.yaml'), 'utf8'));
const subj = parse(fs.readFileSync(path.join(app, 'subject.yaml'), 'utf8'));
const host = (id: string) => (subj.runningExample.refs as { id: string; at: string }[]).find((r) => r.id === id)!.at;
const map = graph.maps[0];

export const GUARDS: ExampleGuard[] = [
  { id: 'osc', at: host('osc'), words: ['spring', 'pendulum', 'Hooke'], numbers: ['20 N/m', '0.50 kg', '0.10 m'], figureIds: /^pop-osc/ },
  { id: 'gas', at: host('gas'), words: ['piston', 'ideal gas', 'Boltzmann', 'gas'], numbers: ['0.0406 mol', '101.3 kPa'], figureIds: /^pop-therm/ },
  { id: 'cap', at: host('cap'), words: ['capacitor', 'plates'], numbers: ['88.5 pF', '100 V'], figureIds: /^pop-estat/ },
];

describe('physics example order', () => {
  it('hosts: osc at OSC, gas at THERM, cap at ESTAT', () => expect(GUARDS.map((g) => g.at)).toEqual(['OSC', 'THERM', 'ESTAT']));
  for (const g of GUARDS) it(g.id + ' is not used before ' + g.at, () => {
    const leaks = exampleLeaks(map, g);
    expect(leaks, formatLeaks(leaks)).toEqual([]);
  });
});
