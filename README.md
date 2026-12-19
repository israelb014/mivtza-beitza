# מבצע ביצה

משחק קלע פיזיקלי: החתולים גנבו את הביצים, והציפורים יוצאות להחזיר אותן. 30 שלבים בשלושה עולמות (אחו, מדבר, שלג), חמש ציפורים עם יכולות שונות.

- **לשחק בדפדפן:** https://israelb014.github.io/mivtza-beitza/
- **הורדה (Android, Windows, Linux):** https://israelb014.github.io/mivtza-beitza/download/

## Tech
Vite + TypeScript + Phaser 3, physics on Matter.js (`src/sim` runs the same rules in the browser and in Node tests),
Capacitor (Android), Electron (Windows NSIS, Linux AppImage), PWA service worker for the web.

## Develop
```
npm ci
npm run dev            # http://localhost:4361
npm test               # unit tests + replays a winning shot list for every level
npm run test:levels    # bot searches winning shots again (after changing levels or physics)
npx tsx scripts/levels/design.ts   # rebuild src/data/levels.json from the level designs
```
Debug URL flags: `?level=N`, `?scene=map`, `?unlock=N`, `?bot` (plays the stored solution), `?speed=N`, `?noupdate`, `?nocards`.

Controls: drag the bird back and release; tap while flying for the ability; drag the empty area to pan,
wheel / pinch to zoom. Keyboard: Esc pause, R restart.

## Release
Every push to `main` runs `.github/workflows/release.yml`: patch version = workflow run number, tests,
APK (signed in CI from repository secrets), Windows installer, AppImage, GitHub Release, GitHub Pages.

Art: see [ASSETS.md](ASSETS.md).
