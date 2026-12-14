# Classical Physics (apps/physics)

Map-only build (Dec 2026): a question-chain map of undergraduate classical physics, root + 14 boxes, 14 lines, four running examples
(ball at KIN, mass on a spring at OSC, gas in a piston at THERM, charged capacitor / LC circuit at ESTAT). Deep dives are added later,
topic by topic: give the box a `dive: <id>` and add `content/dives/<id>.md` (see docs/content-format.md).

- Box, line and Example-node text: the Physics Tutor's, verbatim. Do not edit it here without the tutor.
- Numbers: `src/model.ts`, pinned by `test/numbers.test.ts`. Example order: `test/exampleorder.test.ts`.
- Pictures: `src/figs/pop.ts` (box figures, quiz-figure renderers) and `src/figs/examples.ts` (Example nodes).
- Extension points: modern physics after *Where classical physics stops*; side paths reserved by the tutor (friction, energy curves,
  Doppler, engines, Gauss's law, AC circuits on MAG).
