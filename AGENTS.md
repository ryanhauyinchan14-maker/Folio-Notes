# Workspace Instructions — Folio Notes Desktop Packaging & Local Auto-Update

The user runs the installed Windows desktop build of **Folio Notes** and updates it in-app via the local auto-updater (`release/folio-local-update.json` + `release/Folio-Notes-Setup-*.exe`), which watches `release/` for a new `buildId` + `builtAt`.

## Mandatory Rule After Code Changes
- **ALWAYS run `npm run electron:build` before finishing any task that modifies application code** (`src/`, `electron/`, `index.html`, `public/`, or `package.json`), unless the user explicitly asks not to build or the task is strictly docs-, tests-, or git-only.
- Why: Running `npm run electron:build` generates a fresh `dist-electron/build-meta.json` (`buildId`), builds the updated Windows NSIS installer, refreshes `release/folio-local-update.json`, and registers `release/` in `%APPDATA%/goodnotes/local-update-source.json` so the user's installed app immediately shows the **Restart to Update** button.
- Note: Use `npm run electron:build:all` only when both the NSIS Setup installer and the Portable `.exe` are needed.

## PowerShell Command Chaining
- Always chain sequential PowerShell commands with `; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE };` (never `&&`).
