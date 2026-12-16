# 奶妮数独 (Sudoku for Mum)

A sudoku web app made for mum. Plain HTML/CSS/JS with no build step, hosted on GitHub Pages, and playable on phones, tablets and computers. The user interface is in Chinese.

## Features

- **Three difficulties, graded by technique.** Easy needs only singles; medium needs locked candidates or pairs; hard gives fewer clues and may need triples or X-Wing. Puzzles are generated on the device and always have a unique solution.
- **Easy to read.** Large text and buttons. Selecting a cell highlights its row, column, box and matching digits.
- **Helpful tools.** Notes, one-tap fill notes, undo, erase, hints and pause (the timer also stops when the app is in the background). Wrong digits turn red (can be turned off), and the number pad shows how many of each digit are left.
- **Autosave.** Leave mid-game and pick up where you left off.
- **Daily puzzle.** Everyone gets the same puzzle on the same day.
- **Progress and motivation:**
  - 🔥 Daily streak, with one free streak freeze per week so a single missed day doesn't reset it
  - 📅 Calendar: ✓ played, ⭐ daily puzzle done, 🛡 day covered by a freeze
  - ⭐ XP and levels
  - 🎯 Weekly goal of 5 games
  - 🏅 14 badges (first win, 7-day streak, no hints, first hard win, and more)
  - 📊 Games, best and average time per difficulty
  - 🎉 Confetti and an encouraging message on every win. The family can add their own messages in the sheet's 留言 tab.
- **Font size and themes.** Three sizes; warm, eye-friendly green, dark and high-contrast colour schemes.
- **Google Sheet sync (optional).** Each finished game is written as a row, so you can see whether mum played today. Devices (e.g. iPad and iPhone) share progress through the sheet, and a new device restores it automatically. A passcode keeps strangers out. See [docs/google-sheet-setup.md](docs/google-sheet-setup.md).
- **Backup file.** Save and load progress as a file.
- **Installable (PWA).** Add to the home screen and play offline. The settings screen shows the install steps, and the app offers a refresh when a new version is live.

## Deploying

1. Pushing to `main` runs the tests and deploys with GitHub Actions.
2. Repository **Settings → Pages → Source** must be set to **GitHub Actions**.
3. The site is at `https://cheng-yan.github.io/sudoku-for-mum/`.

## Adding it to mum's home screen

- **iPhone / iPad:** open the site in Safari → Share → "Add to Home Screen".
- **Android:** open the site in Chrome → ⋮ → "Add to Home screen" / "Install app".

Progress is stored in the browser. Clearing Safari/Chrome website data removes the local copy, but synced games come back from the sheet.

## Configuration

[`js/config.js`](js/config.js):

- `playerName`: name used in the greeting
- `dailyDifficulty`: daily puzzle difficulty (easy by default, so the streak is easy to keep)
- `sheetUrl`: Google Sheet sync URL

## Running and testing locally

```bash
python3 -m http.server 8000   # then open http://localhost:8000
node --test "tests/*.test.js"
```

## Conventions

Everything in this repository is in English (code, comments, docs, commits and pull requests), except user-facing UI text, which is in Chinese.
