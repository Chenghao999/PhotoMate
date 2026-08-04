# PhotoMate Manual Testing Guide (Beginner-Friendly)

> English · [简体中文](TESTING.zh-CN.md)
>
> Purpose: run a full regression pass on PhotoMate without writing code. Click through the steps below to confirm the architecture refactor did not break anything.
> Recommendation: **test directly on the `refactor/modular-architecture` branch — no need to merge first**; merge PR #1 on GitHub only after tests pass.

## 0. Preparation (5 minutes)

1. Make sure Node.js ≥ 22.13 and pnpm ≥ 11 are installed:

   ```bash
   node -v   # should print v22.13 or newer
   pnpm -v   # should print 11 or newer
   ```

2. Enter the project directory and install dependencies (if not already done):

   ```bash
   cd /Users/lichenghao/Documents/GitHub/PhotoMate
   pnpm install
   ```

3. Prepare a test folder with 5–10 photos, ideally covering:
   - Photos **with** GPS (camera/phone JPGs usually have it)
   - Photos **without** GPS (screenshots, downloaded images)
   - A few formats (`.jpg` / `.png` / `.heic` …)

4. ⚠️ Before testing GPS **"Write in place"**, back up the original file — that feature modifies the original.

## 1. Start the app

```bash
cd /Users/lichenghao/Documents/GitHub/PhotoMate
pnpm dev
```

- The app window opens; **keep the terminal running** (closing it quits the app).
- Seeing the window means startup succeeded; wait for it before testing.

## 2. Run automated checks first (30 seconds, recommended)

In another terminal (or stop `pnpm dev` with Ctrl+C) run:

```bash
pnpm typecheck   # type check
pnpm test        # unit tests
pnpm build       # production build
```

Expected results:

| Command | Expected output |
|---------|-----------------|
| `pnpm typecheck` | No errors |
| `pnpm test` | `Test Files 5 passed | 1 skipped`, `Tests 10 passed | 3 skipped` |
| `pnpm build` | `✓ built` — main / preload / renderer bundles generated |

> Note: the 3 "skipped" database tests in `pnpm test` are **expected** locally (see section 5); they run in CI.

## 3. Manual feature tests (in order)

### 3.1 Library

| Step | Action | Expected |
|------|--------|----------|
| 1 | Open the app (Library is the default page) | Title, scan button, empty-state hint |
| 2 | Click "Scan" | Folder picker dialog opens |
| 3 | Pick the test folder | Progress bar appears, then the photo count |
| 4 | Look at the grid | Photos grouped by date, thumbnails render, no broken images |
| 5 | Click a photo | Fullscreen Lightbox preview |
| 6 | Press `→` / `←` | Next / previous photo |
| 7 | Press `Esc` | Preview closes |
| 8 | Scan the same folder again | Shows `added 0 / updated 0` (unchanged files skipped) |

### 3.2 GPS Fixer

| Step | Action | Expected |
|------|--------|----------|
| 1 | Click "GPS Fixer" in the sidebar | GPS page opens |
| 2 | Click "Scan" and pick the same folder | Photos without GPS appear on the left (name + capture time) |
| 3 | Click a photo without GPS | Up to 5 donor candidates appear on the right (time diff + coordinates) |
| 4 | Click "Copy to output folder" on a candidate | Status shows a saved path; the **original file is untouched** |
| 5 | Open that path in Finder | The new file exists |
| 6 | Click "Change" to pick a custom output folder | Later outputs go there |
| 7 | (Optional, back up first) Click the red "Write in place" | GPS written to the original file; photo removed from the no-GPS list |

### 3.3 Settings & language

| Step | Action | Expected |
|------|--------|----------|
| 1 | Click "Settings" | Language options visible |
| 2 | Click "中文" | The whole UI switches to Chinese immediately |
| 3 | Quit the app completely and reopen | Still Chinese (choice persisted) |
| 4 | Switch back to "English" | UI returns to English |

### 3.4 Other

- Click "Editor" in the sidebar: the placeholder page shows, **no errors**.
- Resize the window to the minimum: layout stays intact.

## 4. Recording results

Fill this in (or just send screenshots):

```text
Library:  □ pass   □ issue (what happened: ________)
GPS:      □ pass   □ issue (what happened: ________)
Language: □ pass   □ issue (what happened: ________)
Other:    □ pass   □ issue (what happened: ________)
```

If something fails, send the **symptom** plus the **terminal error output**.

## 5. Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `pnpm test` skips 3 database tests | `better-sqlite3` is a native module; locally it is compiled for Electron, so system Node cannot load it (expected) | Ignore it — CI runs them. To run locally: `pnpm rebuild better-sqlite3`, then restore with `pnpm exec electron-builder install-app-deps` |
| `pnpm dev` reports a better-sqlite3 ABI error | A previous `pnpm rebuild better-sqlite3` switched the module to the system-Node build | Run `pnpm exec electron-builder install-app-deps` to restore the Electron build |
| DMG says "cannot verify developer" | App unsigned / quarantine attribute | Run `pnpm sign:mac`, or right-click the app → Open → confirm |
| `pnpm dev` fails with port in use | A previous process is still running | Close the old terminal and retry |
| Scanning feels slow | Large folders / many images are expected | Test with a small folder first; performance work is planned for v1.0 |
| No "no-GPS" photos to test | All photos in the folder have GPS | Add some screenshots or downloaded images |

## 6. After testing

- **All passed** → open PR #1 (https://github.com/Chenghao999/PhotoMate/pull/1) and click **Merge pull request**. Commits are credited to their author dates in the contribution graph.
- **Issues found** → describe the symptom; fixes will be pushed to this branch and the PR updates automatically.

## 7. Daily command cheat sheet

```bash
pnpm dev              # start dev mode (hot reload)
pnpm typecheck        # type check
pnpm test             # unit tests
pnpm build            # production build
pnpm dist:mac         # package macOS (auto ad-hoc sign + verify)
pnpm sign:mac         # re-sign an existing build (fixes Gatekeeper blocks)
```
