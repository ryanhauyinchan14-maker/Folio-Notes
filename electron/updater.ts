import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { app, type BrowserWindow, dialog, ipcMain } from 'electron';
import { autoUpdater, type UpdateInfo } from 'electron-updater';
import {
  type AppUpdateStatus,
  type BuildMeta,
  evaluateLocalManifestUpdate,
  formatFriendlyUpdaterError,
  getSilentNsisUpdateArgs,
  isLocalWatchTriggerFilename,
  isQuietGitHubNoReleaseError,
  parseBuildMeta,
  parseLocalUpdateManifest,
  shouldTreatGithubErrorAsQuietWithLocalSource,
} from './updaterCore';

const LOCAL_MANIFEST_FILENAME = 'folio-local-update.json';
const LOCAL_SOURCE_CONFIG_FILENAME = 'local-update-source.json';
const LOCAL_WATCH_DEBOUNCE_MS = 500;
const LOCAL_POLL_INTERVAL_MS = 5_000;
const LOCAL_RETRY_DELAY_MS = 2_500;
const FOCUS_CHECK_DEBOUNCE_MS = 2_000;
const STARTUP_CHECK_DELAY_MS = 4_000;
const GITHUB_POLL_INTERVAL_MS = 4 * 60 * 60 * 1000;

interface InitHybridUpdaterOptions {
  getMainWindow: () => BrowserWindow | null;
  isSmokeCheck: boolean;
}

interface StoredLocalSourceConfig {
  enabled: boolean;
  releaseDir: string | null;
  updatedAt?: string;
}

function hashFileSha512Base64(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha512');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('base64')));
  });
}

function isInsideDirStrict(rootDir: string, candidatePath: string): boolean {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedCandidate = path.resolve(candidatePath);
  const rel = path.relative(resolvedRoot, resolvedCandidate);
  return (
    rel !== '' &&
    rel !== '.' &&
    rel !== '..' &&
    !rel.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(rel)
  );
}

function readJsonFileSafe(filePath: string): unknown {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function initHybridUpdater({
  getMainWindow,
  isSmokeCheck,
}: InitHybridUpdaterOptions): { cleanup: () => void } {
  const isPackaged = app.isPackaged;
  const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
  const justUpdated = process.argv.includes('--updated');
  const supported = process.platform === 'win32' || isPackaged;

  const buildMetaRaw = readJsonFileSafe(path.resolve(__dirname, 'build-meta.json'));
  const buildMeta: BuildMeta = parseBuildMeta(buildMetaRaw, app.getVersion());

  const localSourceConfigPath = path.join(app.getPath('userData'), LOCAL_SOURCE_CONFIG_FILENAME);

  const loadLocalSourceConfig = (): StoredLocalSourceConfig => {
    if (isSmokeCheck) {
      return { enabled: false, releaseDir: null };
    }
    const raw = readJsonFileSafe(localSourceConfigPath);
    if (!raw || typeof raw !== 'object') {
      return { enabled: false, releaseDir: null };
    }
    const obj = raw as Record<string, unknown>;
    const releaseDir =
      typeof obj.releaseDir === 'string' && obj.releaseDir.trim()
        ? path.resolve(obj.releaseDir.trim())
        : null;
    const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : Boolean(releaseDir);
    return { enabled, releaseDir };
  };

  let localSourceConfig = loadLocalSourceConfig();

  const saveLocalSourceConfig = (next: StoredLocalSourceConfig): void => {
    localSourceConfig = next;
    if (isSmokeCheck) return;
    writeJsonAtomic(localSourceConfigPath, {
      enabled: next.enabled,
      releaseDir: next.releaseDir,
      updatedAt: new Date().toISOString(),
    });
  };

  let status: AppUpdateStatus = {
    supported,
    isPackaged,
    isPortable,
    justUpdated,
    currentVersion: buildMeta.version,
    currentBuildId: buildMeta.buildId,
    currentBuiltAt: buildMeta.builtAt,
    phase: supported ? 'idle' : 'unsupported',
    source: 'none',
    availableVersion: null,
    availableBuildId: null,
    downloadProgress: null,
    message: justUpdated
      ? `Updated to v${buildMeta.version}`
      : `Folio Notes v${buildMeta.version} is up to date.`,
    error: null,
    lastCheckedAt: null,
    localReleaseDir: localSourceConfig.releaseDir,
    localWatchEnabled: localSourceConfig.enabled,
  };

  type LocalCheckOutcome = 'ready' | 'up-to-date' | 'invalid' | 'unconfigured';

  interface VerifiedLocalCacheEntry {
    installerPath: string;
    size: number;
    mtimeMs: number;
    buildId: string;
    version: string;
    sha512: string;
  }

  let readyLocalInstallerPath: string | null = null;
  let verifiedLocalCache: VerifiedLocalCacheEntry | null = null;
  let localWatcher: fs.FSWatcher | null = null;
  let watchedReleaseDir: string | null = null;
  let localWatchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let localRetryTimer: ReturnType<typeof setTimeout> | null = null;
  let localPollTimer: ReturnType<typeof setInterval> | null = null;
  let startupTimer: ReturnType<typeof setTimeout> | null = null;
  let githubPollTimer: ReturnType<typeof setInterval> | null = null;
  let lastFocusCheckAt = 0;
  let lastLocalHealthy = false;
  let localCheckInFlight: Promise<LocalCheckOutcome> | null = null;
  let checkInFlight: Promise<AppUpdateStatus> | null = null;
  let githubCheckMode: 'background' | 'interactive' = 'background';
  let githubHooksWired = false;
  let disposed = false;

  const broadcastStatus = () => {
    const win = getMainWindow();
    if (!win || win.isDestroyed()) return;
    if (win.webContents.isDestroyed()) return;
    win.webContents.send('updater:status-changed', status);
  };

  const setStatus = (patch: Partial<AppUpdateStatus>) => {
    status = { ...status, ...patch };
    broadcastStatus();
  };

  const clearLocalRetryTimer = () => {
    if (localRetryTimer) {
      clearTimeout(localRetryTimer);
      localRetryTimer = null;
    }
  };

  const closeFsWatcher = () => {
    if (localWatchDebounceTimer) {
      clearTimeout(localWatchDebounceTimer);
      localWatchDebounceTimer = null;
    }
    if (localWatcher) {
      try {
        localWatcher.close();
      } catch {
        // Ignore watcher shutdown error
      }
      localWatcher = null;
    }
    watchedReleaseDir = null;
  };

  const verifyLocalBuildReady = async (
    releaseDir: string,
    options?: { bypassCache?: boolean },
  ): Promise<{
    state: 'ready' | 'up-to-date' | 'invalid';
    version?: string;
    buildId?: string;
    installerPath?: string;
    reason?: string;
  }> => {
    const resolvedDir = path.resolve(releaseDir);
    const manifestPath = path.join(resolvedDir, LOCAL_MANIFEST_FILENAME);
    if (!fs.existsSync(manifestPath)) {
      return { state: 'up-to-date' };
    }

    const parsedManifest = parseLocalUpdateManifest(readJsonFileSafe(manifestPath));
    if (!parsedManifest) {
      return { state: 'invalid', reason: 'Local update manifest is incomplete or malformed.' };
    }

    const evaluation = evaluateLocalManifestUpdate(buildMeta, parsedManifest);
    if (!evaluation.hasUpdate) {
      return { state: 'up-to-date' };
    }

    const candidateInstaller = path.resolve(resolvedDir, parsedManifest.installerFile);
    if (!isInsideDirStrict(resolvedDir, candidateInstaller)) {
      return { state: 'invalid', reason: 'Blocked unsafe local installer path.' };
    }

    try {
      const stat = await fs.promises.stat(candidateInstaller);
      if (!stat.isFile() || stat.size !== parsedManifest.size) {
        verifiedLocalCache = null;
        return {
          state: 'invalid',
          reason: `Local installer size mismatch for ${parsedManifest.installerFile}.`,
        };
      }

      if (
        !options?.bypassCache &&
        verifiedLocalCache &&
        verifiedLocalCache.installerPath === candidateInstaller &&
        verifiedLocalCache.size === stat.size &&
        verifiedLocalCache.mtimeMs === stat.mtimeMs &&
        verifiedLocalCache.buildId === parsedManifest.buildId &&
        verifiedLocalCache.version === parsedManifest.version &&
        verifiedLocalCache.sha512 === parsedManifest.sha512
      ) {
        return {
          state: 'ready',
          version: parsedManifest.version,
          buildId: parsedManifest.buildId,
          installerPath: candidateInstaller,
        };
      }

      const actualSha = await hashFileSha512Base64(candidateInstaller);
      if (actualSha !== parsedManifest.sha512) {
        verifiedLocalCache = null;
        return {
          state: 'invalid',
          reason: `Local installer SHA-512 mismatch for ${parsedManifest.installerFile}.`,
        };
      }

      verifiedLocalCache = {
        installerPath: candidateInstaller,
        size: stat.size,
        mtimeMs: stat.mtimeMs,
        buildId: parsedManifest.buildId,
        version: parsedManifest.version,
        sha512: parsedManifest.sha512,
      };
    } catch {
      verifiedLocalCache = null;
      return {
        state: 'invalid',
        reason: `Local installer ${parsedManifest.installerFile} is missing or unreadable.`,
      };
    }

    return {
      state: 'ready',
      version: parsedManifest.version,
      buildId: parsedManifest.buildId,
      installerPath: candidateInstaller,
    };
  };

  let attachFsWatcherRef: ((releaseDir: string) => void) | null = null;
  let scheduleLocalRetryRef: (() => void) | null = null;

  const performLocalUpdateCheck = async (interactive: boolean): Promise<LocalCheckOutcome> => {
    localSourceConfig = loadLocalSourceConfig();
    const { enabled, releaseDir } = localSourceConfig;

    if (status.localReleaseDir !== releaseDir || status.localWatchEnabled !== enabled) {
      setStatus({
        localReleaseDir: releaseDir,
        localWatchEnabled: enabled,
      });
    }

    if (!enabled || !releaseDir || !fs.existsSync(releaseDir)) {
      closeFsWatcher();
      clearLocalRetryTimer();
      verifiedLocalCache = null;
      lastLocalHealthy = false;
      readyLocalInstallerPath = null;
      if (status.source === 'local') {
        setStatus({
          phase: 'idle',
          source: 'none',
          availableVersion: null,
          availableBuildId: null,
          downloadProgress: null,
          error: null,
          message: `Folio Notes v${buildMeta.version}`,
        });
      }
      return 'unconfigured';
    }

    attachFsWatcherRef?.(releaseDir);

    const result = await verifyLocalBuildReady(releaseDir);
    if (disposed) return 'up-to-date';

    const checkedAt = new Date().toISOString();
    if (result.state === 'ready' && result.installerPath && result.version && result.buildId) {
      clearLocalRetryTimer();
      lastLocalHealthy = true;
      readyLocalInstallerPath = result.installerPath;
      const alreadyAdvertisingThisBuild =
        status.phase === 'ready' &&
        status.source === 'local' &&
        status.availableVersion === result.version &&
        status.availableBuildId === result.buildId;
      if (interactive || !alreadyAdvertisingThisBuild) {
        setStatus({
          phase: 'ready',
          source: 'local',
          availableVersion: result.version,
          availableBuildId: result.buildId,
          downloadProgress: 100,
          message: `Local build v${result.version} ready · Restart to update`,
          error: null,
          lastCheckedAt: checkedAt,
        });
      } else if (status.lastCheckedAt === null) {
        setStatus({ lastCheckedAt: checkedAt });
      }
      return 'ready';
    }

    readyLocalInstallerPath = null;
    if (result.state === 'invalid') {
      verifiedLocalCache = null;
      lastLocalHealthy = false;
      if (interactive) {
        clearLocalRetryTimer();
        setStatus({
          phase: 'error',
          source: 'local',
          availableVersion: null,
          availableBuildId: null,
          downloadProgress: null,
          message: result.reason ?? 'Local build check failed.',
          error: result.reason ?? 'Local build check failed.',
          lastCheckedAt: checkedAt,
        });
      } else {
        scheduleLocalRetryRef?.();
      }
      return 'invalid';
    }

    clearLocalRetryTimer();
    verifiedLocalCache = null;
    lastLocalHealthy = true;
    if ((status.source === 'local' && status.phase === 'ready') || interactive) {
      setStatus({
        phase: 'up-to-date',
        source: 'none',
        availableVersion: null,
        availableBuildId: null,
        downloadProgress: null,
        message: `Folio Notes v${buildMeta.version} is up to date.`,
        error: null,
        lastCheckedAt: checkedAt,
      });
    } else if (status.lastCheckedAt === null) {
      setStatus({ lastCheckedAt: checkedAt });
    }
    return 'up-to-date';
  };

  const checkLocalUpdate = async (interactive: boolean): Promise<LocalCheckOutcome> => {
    if (localCheckInFlight) {
      if (!interactive) return localCheckInFlight;
      await localCheckInFlight;
    }
    const run = performLocalUpdateCheck(interactive).finally(() => {
      if (localCheckInFlight === run) {
        localCheckInFlight = null;
      }
    });
    localCheckInFlight = run;
    return run;
  };

  scheduleLocalRetryRef = () => {
    if (disposed || isSmokeCheck || localRetryTimer) return;
    localRetryTimer = setTimeout(() => {
      localRetryTimer = null;
      void checkLocalUpdate(false);
    }, LOCAL_RETRY_DELAY_MS);
    if (typeof localRetryTimer.unref === 'function') {
      localRetryTimer.unref();
    }
  };

  const triggerDebouncedLocalCheck = () => {
    if (localWatchDebounceTimer) {
      clearTimeout(localWatchDebounceTimer);
    }
    localWatchDebounceTimer = setTimeout(() => {
      localWatchDebounceTimer = null;
      void checkLocalUpdate(false);
    }, LOCAL_WATCH_DEBOUNCE_MS);
  };

  const attachFsWatcher = (releaseDir: string) => {
    if (disposed || isSmokeCheck) return;
    const resolvedDir = path.resolve(releaseDir);
    if (localWatcher && watchedReleaseDir === resolvedDir) return;

    closeFsWatcher();
    if (!fs.existsSync(resolvedDir)) return;

    try {
      localWatcher = fs.watch(resolvedDir, { persistent: false }, (_event, file) => {
        if (isLocalWatchTriggerFilename(file, LOCAL_MANIFEST_FILENAME)) {
          triggerDebouncedLocalCheck();
        }
      });
      watchedReleaseDir = resolvedDir;
      localWatcher.on('error', () => {
        // Close broken handle so next 5s poll cleanly reattaches
        closeFsWatcher();
      });
    } catch {
      closeFsWatcher();
    }
  };
  attachFsWatcherRef = attachFsWatcher;

  const ensureGithubAutoUpdater = () => {
    if (githubHooksWired || isSmokeCheck || !isPackaged || isPortable) return;
    githubHooksWired = true;

    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.logger = null;

    autoUpdater.on('checking-for-update', () => {
      if (status.source === 'local' && status.phase === 'ready') return;
      setStatus({
        phase: 'checking',
        source: 'github',
        message: 'Checking GitHub Releases…',
        error: null,
      });
    });

    autoUpdater.on('update-available', (info: UpdateInfo) => {
      if (status.source === 'local' && status.phase === 'ready') return;
      setStatus({
        phase: 'downloading',
        source: 'github',
        availableVersion: info.version,
        availableBuildId: info.version,
        downloadProgress: 0,
        message: `Downloading Folio Notes v${info.version}…`,
        error: null,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      if (status.source === 'local' && status.phase === 'ready') return;
      const pct = Math.max(0, Math.min(100, Math.round(progress.percent)));
      setStatus({
        phase: 'downloading',
        source: 'github',
        downloadProgress: pct,
        message: `Downloading update (${pct}%)…`,
        error: null,
      });
    });

    autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
      if (status.source === 'local' && status.phase === 'ready') return;
      setStatus({
        phase: 'ready',
        source: 'github',
        availableVersion: info.version,
        availableBuildId: info.version,
        downloadProgress: 100,
        message: `Folio Notes v${info.version} downloaded · Restart to update`,
        error: null,
        lastCheckedAt: new Date().toISOString(),
      });
    });

    autoUpdater.on('update-not-available', () => {
      if (status.source === 'local' && status.phase === 'ready') return;
      setStatus({
        phase: 'up-to-date',
        source: 'none',
        availableVersion: null,
        availableBuildId: null,
        downloadProgress: null,
        message: `Folio Notes v${buildMeta.version} is up to date.`,
        error: null,
        lastCheckedAt: new Date().toISOString(),
      });
    });

    autoUpdater.on('error', (err: Error) => {
      if (status.source === 'local' && status.phase === 'ready') return;
      const rawMessage = err?.message ? String(err.message) : 'Unknown updater error';
      const checkedAt = new Date().toISOString();
      if (shouldTreatGithubErrorAsQuietWithLocalSource(rawMessage, lastLocalHealthy)) {
        setStatus({
          phase: 'up-to-date',
          source: 'none',
          availableVersion: null,
          availableBuildId: null,
          downloadProgress: null,
          message: `Folio Notes v${buildMeta.version} is up to date (Local Build Folder active).`,
          error: null,
          lastCheckedAt: checkedAt,
        });
        return;
      }

      if (githubCheckMode === 'background' && isQuietGitHubNoReleaseError(rawMessage)) {
        setStatus({
          phase: 'idle',
          source: 'none',
          downloadProgress: null,
          message: `Folio Notes v${buildMeta.version} is up to date.`,
          error: null,
          lastCheckedAt: checkedAt,
        });
        return;
      }

      const friendly = formatFriendlyUpdaterError(rawMessage);
      setStatus({
        phase: 'error',
        source: 'github',
        downloadProgress: null,
        message: friendly,
        error: friendly,
        lastCheckedAt: checkedAt,
      });
    });
  };

  const runCheck = async (interactive: boolean): Promise<AppUpdateStatus> => {
    if (disposed || isSmokeCheck) return status;
    if (checkInFlight) return checkInFlight;

    checkInFlight = (async () => {
      if (interactive) {
        setStatus({
          phase: 'checking',
          error: null,
          message: 'Checking for updates…',
        });
      }

      const localOutcome = await checkLocalUpdate(interactive);
      if (localOutcome === 'ready' || disposed) {
        return status;
      }

      // Preserve interactive local validation error if one occurred
      if (interactive && localOutcome === 'invalid') {
        return status;
      }

      if (isPackaged && !isPortable) {
        ensureGithubAutoUpdater();
        githubCheckMode = interactive ? 'interactive' : 'background';
        try {
          await autoUpdater.checkForUpdates();
        } catch (err) {
          const rawMessage = err instanceof Error ? err.message : String(err ?? '');
          if (status.source === 'local' && status.phase === 'ready') {
            return status;
          }
          const checkedAt = new Date().toISOString();
          if (shouldTreatGithubErrorAsQuietWithLocalSource(rawMessage, lastLocalHealthy)) {
            setStatus({
              phase: 'up-to-date',
              source: 'none',
              availableVersion: null,
              availableBuildId: null,
              downloadProgress: null,
              message: `Folio Notes v${buildMeta.version} is up to date (Local Build Folder active).`,
              error: null,
              lastCheckedAt: checkedAt,
            });
          } else if (!interactive && isQuietGitHubNoReleaseError(rawMessage)) {
            setStatus({
              phase: 'idle',
              source: 'none',
              message: `Folio Notes v${buildMeta.version} is up to date.`,
              error: null,
              lastCheckedAt: checkedAt,
            });
          } else {
            const friendly = formatFriendlyUpdaterError(rawMessage);
            setStatus({
              phase: 'error',
              source: 'github',
              message: friendly,
              error: friendly,
              lastCheckedAt: checkedAt,
            });
          }
        }
        return status;
      }

      if (interactive) {
        const devOrPortableNote = isPortable
          ? `Portable v${buildMeta.version} · Use the NSIS Setup installer or a Local Build Folder for 1-click updates.`
          : `Dev build v${buildMeta.version} · Watching Local Build Folder (GitHub auto-check runs in packaged builds).`;
        setStatus({
          phase: 'up-to-date',
          source: 'none',
          downloadProgress: null,
          message: devOrPortableNote,
          error: null,
          lastCheckedAt: new Date().toISOString(),
        });
      }

      return status;
    })().finally(() => {
      checkInFlight = null;
    });

    return checkInFlight;
  };

  const stopLocalWatch = () => {
    clearLocalRetryTimer();
    closeFsWatcher();
    if (localPollTimer) {
      clearInterval(localPollTimer);
      localPollTimer = null;
    }
  };

  const startLocalWatch = () => {
    stopLocalWatch();
    if (disposed || isSmokeCheck) return;

    if (localSourceConfig.enabled && localSourceConfig.releaseDir) {
      attachFsWatcher(localSourceConfig.releaseDir);
    }

    localPollTimer = setInterval(() => {
      void checkLocalUpdate(false);
    }, LOCAL_POLL_INTERVAL_MS);
    if (typeof localPollTimer.unref === 'function') {
      localPollTimer.unref();
    }
  };

  const restartAndInstall = async (): Promise<{ ok: boolean; error?: string }> => {
    if (status.phase !== 'ready') {
      return { ok: false, error: 'No ready update is available to install.' };
    }

    if (status.source === 'local') {
      const releaseDir = localSourceConfig.releaseDir;
      if (!releaseDir || !readyLocalInstallerPath) {
        return { ok: false, error: 'Local installer path is no longer available.' };
      }

      verifiedLocalCache = null;
      const verified = await verifyLocalBuildReady(releaseDir, { bypassCache: true });
      if (verified.state !== 'ready' || !verified.installerPath) {
        readyLocalInstallerPath = null;
        const reason = verified.reason ?? 'Local update package could not be verified.';
        setStatus({
          phase: 'error',
          source: 'local',
          message: reason,
          error: reason,
        });
        return { ok: false, error: reason };
      }

      setStatus({
        message: 'Restarting to install update…',
        error: null,
      });

      try {
        const child = spawn(verified.installerPath, getSilentNsisUpdateArgs(), {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
        child.on('error', () => {
          // App may already be quitting cleanly
        });
        child.unref();

        setTimeout(() => {
          app.quit();
        }, 150);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to launch local installer.';
        setStatus({
          phase: 'error',
          source: 'local',
          message: msg,
          error: msg,
        });
        return { ok: false, error: msg };
      }
    }

    if (status.source === 'github') {
      setStatus({
        message: 'Restarting to install update…',
        error: null,
      });
      setTimeout(() => {
        autoUpdater.quitAndInstall(true, true);
      }, 120);
      return { ok: true };
    }

    return { ok: false, error: 'No ready update source selected.' };
  };

  // Register IPC bridge handlers
  ipcMain.handle('updater:get-status', async () => {
    if (!isSmokeCheck && !disposed && status.lastCheckedAt === null) {
      await checkLocalUpdate(false);
    }
    return status;
  });

  ipcMain.handle('updater:check-now', async () => runCheck(true));

  ipcMain.handle('updater:restart-and-install', async () => restartAndInstall());

  ipcMain.handle(
    'updater:set-local-config',
    async (_event, rawConfig: { enabled?: unknown; releaseDir?: unknown }) => {
      const nextEnabled =
        typeof rawConfig?.enabled === 'boolean' ? rawConfig.enabled : localSourceConfig.enabled;
      const nextDir =
        rawConfig?.releaseDir === null
          ? null
          : typeof rawConfig?.releaseDir === 'string' && rawConfig.releaseDir.trim()
            ? path.resolve(rawConfig.releaseDir.trim())
            : localSourceConfig.releaseDir;

      saveLocalSourceConfig({
        enabled: nextEnabled,
        releaseDir: nextDir,
      });
      verifiedLocalCache = null;
      setStatus({
        localReleaseDir: nextDir,
        localWatchEnabled: nextEnabled,
      });
      startLocalWatch();
      await checkLocalUpdate(false);
      return status;
    },
  );

  ipcMain.handle('updater:pick-local-dir', async () => {
    const win = getMainWindow();
    const dialogOptions: Electron.OpenDialogOptions = {
      title: 'Select Folio Notes Local Release Folder',
      properties: ['openDirectory'],
      defaultPath: localSourceConfig.releaseDir ?? undefined,
    };
    const result = win
      ? await dialog.showOpenDialog(win, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);

    if (result.canceled || result.filePaths.length === 0) {
      return status;
    }

    const pickedDir = path.resolve(result.filePaths[0]);
    saveLocalSourceConfig({
      enabled: true,
      releaseDir: pickedDir,
    });
    verifiedLocalCache = null;
    setStatus({
      localReleaseDir: pickedDir,
      localWatchEnabled: true,
    });
    startLocalWatch();
    await checkLocalUpdate(true);
    return status;
  });

  if (!isSmokeCheck) {
    startLocalWatch();
    void checkLocalUpdate(false);

    if (isPackaged && !isPortable) {
      startupTimer = setTimeout(() => {
        startupTimer = null;
        void runCheck(false);
      }, STARTUP_CHECK_DELAY_MS);
      if (typeof startupTimer.unref === 'function') {
        startupTimer.unref();
      }

      githubPollTimer = setInterval(() => {
        void runCheck(false);
      }, GITHUB_POLL_INTERVAL_MS);
      if (typeof githubPollTimer.unref === 'function') {
        githubPollTimer.unref();
      }
    }

    app.on('browser-window-focus', () => {
      if (disposed) return;
      const now = Date.now();
      if (now - lastFocusCheckAt < FOCUS_CHECK_DEBOUNCE_MS) return;
      lastFocusCheckAt = now;
      localSourceConfig = loadLocalSourceConfig();
      if (localSourceConfig.enabled && localSourceConfig.releaseDir) {
        void checkLocalUpdate(false);
      }
    });
  }

  const cleanup = () => {
    disposed = true;
    stopLocalWatch();
    if (startupTimer) {
      clearTimeout(startupTimer);
      startupTimer = null;
    }
    if (githubPollTimer) {
      clearInterval(githubPollTimer);
      githubPollTimer = null;
    }
  };

  return { cleanup };
}
