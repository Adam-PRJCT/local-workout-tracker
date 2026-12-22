# MY MUSKLES

A zero-cost, offline-first workout & weight tracker PWA (with a Polish UI) built for a friend who started going to the gym with me and wanted a simple, free offline app for his iPhone.

**Live app:** https://adam-prjct.github.io/local-workout-tracker/

<p align="center">
  <img src="screenshots/HomeDARK.jpeg" width="195" alt="Home screen dark mode" />
  <img src="screenshots/HomeLIGHT.jpeg" width="195" alt="Home screen light mode" />
  <img src="screenshots/Excercise.jpeg" width="195" alt="Exercise screen" />
  <img src="screenshots/Timer.jpeg" width="195" alt="Rest timer" />
</p>

## How it works

**MY MUSKLES** is built with pure vanilla **HTML5, CSS3, and JavaScript**—no frameworks, no build step, and no backend—hosted statically on **GitHub Pages**.

- **Installable like a native app:** Uses a Web App Manifest, custom icons, iOS standalone meta tags, and static iOS launch splash screens (`apple-touch-startup-image`) so it installs directly onto an iPhone or Android Home Screen without the App Store.
- **Offline-first:** A Service Worker (`sw.js`) caches all app assets in Cache Storage using a stale-while-revalidate strategy, so it launches reliably in gyms with zero signal while pulling updates automatically when online.
- **Private local storage:** All workout plans, exercises, weights (`kg`), history, notes, and theme settings are saved strictly on the user's device via `localStorage` (with JSON export/import for manual backups).

## Features

- **Workout days & exercises:** Create, edit, reorder, duplicate, and delete workout days and exercises (with custom confirmation dialogs and instant Undo).
- **Compact workout view:** Step through exercises with quick `−` / `+` weight controls (`1.25`, `2.5`, or `5 kg` steps), direct numeric input, session progress bar, and weight-increase delta indicators.
- **Rest timer:** Built-in `60s`, `90s`, and `3 min` rest timer dock (`+15s` extension) using wall-clock timestamps so it stays accurate even after locking the phone, with vibration (Android) and a subtle Web Audio chime on completion.
- **Weight history & PR tracking:** Automatically logs finished workouts per exercise and highlights your all-time personal record (`PR`).
- **Light & dark themes:** Minimalist gray/white and dark-gray themes with red accents, seamless iOS Dynamic Island header blending, and a custom weight-loading splash animation.
- **Local backups:** One-tap JSON export and import.

## How to install

Open **https://adam-prjct.github.io/local-workout-tracker/** on your phone:

### iOS (Safari)
1. Tap the **Share** button (or **`•••`** → **Share**).
2. Scroll down and tap **Add to Home Screen**.
3. Tap **Add** — the app is now on your Home Screen and works offline.

### Android (Chrome)
1. Tap the **`⋮`** menu in the top right corner.
2. Tap **Add to Home screen** → **Install**.
