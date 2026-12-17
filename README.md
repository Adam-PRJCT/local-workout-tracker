# MY MUSKLES

A zero-cost, offline-first workout & weight tracker PWA (with a Polish UI) built for a friend who started going to the gym with me and wanted a simple, free offline app for his iPhone.

**Live app:** https://adam-prjct.github.io/local-workout-tracker/

## How it works

**MY MUSKLES** is a zero-cost, offline-first **Progressive Web App (PWA)** built with vanilla **HTML5, CSS3, and JavaScript**, hosted statically on **GitHub Pages**.

- Uses a **Web App Manifest** and iOS meta tags so it installs directly onto an iPhone or Android Home Screen like a native app—without needing the App Store.
- Uses a **Service Worker** to cache all app files in **Cache Storage**, allowing it to launch and run reliably without internet access while updating in the background when online.
- Stores all workout days, exercises, weights (`kg`), sets, notes, and theme preference strictly on the device via **`localStorage`** (with JSON export/import for backups), keeping hosting free and user data private.

## Features

- Custom workout days and exercise lists (add, edit, reorder, delete)
- Quick weight stepper (`+/−` in `1.25`, `2.5`, or `5 kg` steps) or direct input
- Session progress tracking and weight-increase delta indicators
- Light and dark mode
- Local JSON backup export & import

## How to install

Open **https://adam-prjct.github.io/local-workout-tracker/** on your phone:

### iOS (Safari)
1. Tap the **Share** button (or the **`•••`** menu → **Share**).
2. Scroll down and tap **Add to Home Screen**.
3. Tap **Add** — the app is now on your Home Screen and works offline.

### Android (Chrome)
1. Tap the **`⋮`** menu in the top right corner.
2. Tap **Add to Home screen** → **Install**.
