# Seedstorm

A one-player math game, built with Vite, React, PixiJS, Tailwind CSS and Phosphor icons. It installs to a phone's home screen and works offline.

- `npm ci`, then `npm run dev` to play locally.
- `npm test` runs the tests.
- `npm run build` makes the installable web app in `dist`.
- `npm run build:artifact` makes a single self-contained `dist/index.html`.
- `icon.html` draws the app icon from the game's own shapes. Open it with `npm run dev`, then run `node scripts/icons.mjs` to redraw the files in `public/icons`.

The town is saved in the browser on each device. Settings, Backup moves it to another one.

The map grows with all the land ever cleared. `src/world.ts` has its rules: which lands can be uncovered, where buildings stand and which of them make a village. `src/village.ts` draws it.

The way to every building has five short practice steps and then a full level. The steps are listed in `src/practice.ts`; edit a building's list to change its set. `src/path.ts` decides what comes next, and every screen asks it.

Every finished building can be raised twice, to level 3. `src/save.ts` holds what a level costs and gives. A new building needs an entry in `src/town.ts`, a shape in `src/kit/iso-kit.js`, something to do in `LIFE` in `src/village.ts`, questions and five practices.
