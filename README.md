# Coffee Journal

Track coffee bags and espresso shots from your phone or PC. Save a bean's recipe, receive physical bags separately, and pin a best shot for each physical bag.

[Open Coffee Journal](https://rohankatara.github.io/coffee-journal/)

![Coffee Journal inventory with a fictional coffee bag](docs/inventory-desktop.png)

[See the phone layout](docs/inventory-phone.png)

## Get started

1. Add a bean profile and receive a bag, or choose **Add fictional example**.
2. Choose **Log shot**, select the bag, and save the dose, yield, grind and time. The bag's stock reflects the dose. Edits and deletions reconcile it automatically.
3. Tap an illustrated bag on **My shelf** to see its dates, stock, recipe and shots. Use **Edit bag** to record its notes and purchase link. Pin a best shot from its history or **Journal**. Archive finished bags to keep their shot history. Receive each restock as a new physical bag.

## Install and update

- **iPhone** — Open in Safari, use Share → Add to Home Screen, and launch from the icon.
- **Android** — Open in Chrome and choose Install app or Add to Home screen.
- **PC** — Open in Chrome or Edge and use the installation icon or app menu.

Open the app online first so it can cache its files. Then it can reopen and record shots offline. When **Apply update** appears, finish any edits and select it to reload with the new version. The app cache and journal are stored separately.

## Back up or move your journal

The journal lives in IndexedDB in the current browser profile. There are no accounts or automatic sync. Clearing browser data or losing the device can erase the journal.

Open **Backup → Download backup** for a complete versioned JSON file. On another device, open **Backup → Choose backup to restore**, review the counts, then choose **Replace journal**. Keep a copy of the destination journal first. A restore replaces the complete journal. Treat backup files as private and avoid attaching them to public issues.

## Develop or host it yourself

Use Node.js 24.

```sh
npm ci
npm run dev
npm test
npm run lint
npm run typecheck
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

Serve `dist/` from an HTTPS static host. For a subdirectory, set `COFFEE_BASE` to the full path with leading and trailing slashes before building. For example, `COFFEE_BASE=/coffee-journal/ npm run build`. Hash routes work on a static host without rewrite rules. On GitHub Pages, set **Settings → Pages → Source** to **GitHub Actions**. The included workflow tests the production build and deploys the main branch to the repository subpath.

## Contribute

Open an issue with your browser, device and reproduction steps, or submit a focused pull request. Use fictional data in examples, screenshots and tests. Add a regression test for accounting, backup or offline changes. The project is available under the [MIT License](LICENSE). The app icons are original and included under the same license. The production build includes [third-party notices](public/third-party-notices.txt). Update those notices when changing bundled dependencies.
