import './physics.css';
import content from 'virtual:study-content';
import { mountApp } from '@study/core';
import { popFigures } from './figs/pop';
import { exBall, exOsc, exGas, exCap } from './figs/examples';

// Map-only build (Dec 2026): box pop-up figures and the four Example-node drawings; no dives yet.
mountApp(content, {
  quizFigures: popFigures,
  figures: { 'ex-ball': exBall, 'ex-osc': exOsc, 'ex-gas': exGas, 'ex-cap': exCap },
});
