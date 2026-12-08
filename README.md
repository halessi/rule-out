# Bay 4 (working title)

A daily medical case game: one fictional patient a day, the same for everyone.
Three.js + Vite + TypeScript. Educational game, not medical advice.

- `npm run dev`: local dev server
- `npm test`: case sheet sanity checks (shortest path wins, idle patient crashes, replay matches)
- `npm run build`: type-check and production build

Case sheets live in `src/cases/*.json`; the shared action catalogue is `src/game/catalogue.ts`.
`src/game/sim.ts` and `src/game/scoring.ts` have no DOM dependencies so the server can replay logs.
