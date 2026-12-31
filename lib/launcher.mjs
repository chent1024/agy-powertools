import { getLocalePack } from './locales/index.mjs';
import { toZhTw } from './zh-tw.mjs';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, unlinkSync, renameSync, chmodSync, statSync, lstatSync, copyFileSync, utimesSync, realpathSync, openSync, readSync, closeSync } from 'node:fs';
import { lstat as lstatAsync, stat as statAsync } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, parse as parsePath, posix, relative, resolve, sep, win32 } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { lookup as dnsLookup } from 'node:dns/promises';
import { once } from 'node:events';
import { isIP } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { antigravityUserDataDir } from './paths.mjs';
import { atomicWriteJson } from './atomic-fs.mjs';
import { chromiumProxyArgs, DEFAULT_PROXY_BYPASS, proxySpecFromSettings } from './proxy.mjs';
import { samePath, verifiedSwitchProfileDir, resolveSwitchScopePath, resolveWindowsUserIdentity } from './relaunch-worker.mjs';
import { appendWslEnv, isWslEnvironment, resolveWslWindowsExecutable, resolveWslWindowsNodeRuntime, resolveWslWindowsSystemExe, resolveWslWindowsTemp, wslPathToWindows } from './wsl.mjs';

export const DEBUG_FLAG = '--remote-debugging-port=0';
const HAS_DEBUG_RE = /(?:^|\s)--remote-debugging-port(?:=\S+|\s+\d+|\b)/;
const STRIP_DEBUG_RE = /(?:^|\s+)--remote-debugging-port=0(?=\s|$)/g;
const PROMPT_COOLDOWN_MS = 10 * 60 * 1000;
const FRESH_INSTALL_GRACE_MS = 120 * 1000;

// macOS GUI processes can inherit SSH variables from their launch environment.
export function hasMacDesktopAncestor({ parentPid = process.ppid, runPs = spawnSync } = {}) {
  let pid = parentPid;
  for (let depth = 0; pid > 1 && depth < 12; depth++) {
    const result = runPs('/bin/ps', ['-p', String(pid), '-o', 'ppid=', '-o', 'comm='], { encoding: 'utf8', timeout: 1000 });
    if (result.error || result.status !== 0) return false;
    const match = String(result.stdout || '').trim().match(/^(\d+)\s+(.+)$/);
    if (!match) return false;
    const appMatch = match[2].match(/^(.+\.app)\/Contents\/MacOS\/Antigravity$/);
    if (appMatch && (/\/Antigravity\.app$/.test(appMatch[1]) || isMacAntigravityBundle(appMatch[1]))) return true;
    pid = Number(match[1]);
  }
  return false;
}

let macDesktopAncestorCache;
function cachedMacDesktopAncestor() {
  return macDesktopAncestorCache ??= hasMacDesktopAncestor();
}

export function isRemoteSshEnvironment({ env = process.env, platform = process.platform, wsl, desktopAncestor = cachedMacDesktopAncestor } = {}) {
  if (platform === 'win32') return false;
  const inWsl = typeof wsl === 'boolean' ? wsl : isWslEnvironment({ platform, env });
  if (inWsl && platform !== 'linux') return false;
  if (env.DISPLAY || env.WAYLAND_DISPLAY) return false;
  // The Windows client starts its WSL backend through wsl.exe, which sets no SSH variables.
  // With them, another computer is connected over SSH and the Windows window is not ours.
  if (inWsl) return Boolean(env.SSH_CONNECTION || env.SSH_CLIENT || env.SSH_TTY);
  if (platform === 'darwin' && env.ANTIGRAVITY_VSCODE_HOST !== '1' &&
      (env.SSH_CONNECTION || env.SSH_CLIENT || env.SSH_TTY) && desktopAncestor()) return false;
  return Boolean(
    env.ANTIGRAVITY_VSCODE_HOST === '1' ||
    env.SSH_CONNECTION ||
    env.SSH_CLIENT ||
    env.SSH_TTY
  );
}

export function injectDebugArg(args = '') {
  const trimmed = String(args || '').trim();
  if (HAS_DEBUG_RE.test(trimmed)) return trimmed;
  return trimmed ? `${trimmed} ${DEBUG_FLAG}` : DEBUG_FLAG;
}

export function removeDebugArg(args = '') {
  return String(args || '').replace(STRIP_DEBUG_RE, ' ').replace(/\s{2,}/g, ' ').trim();
}

export function patchDesktopEntry(content) {
  let changed = false;
  const lines = String(content || '').split(/\r?\n/).map(line => {
    if (!/^Exec\s*=/.test(line) || HAS_DEBUG_RE.test(line)) return line;
    const eq = line.indexOf('=');
    const prefix = line.slice(0, eq + 1);
    const cmd = line.slice(eq + 1).trim();
    if (!/antigravity/i.test(cmd)) return line;
    const match = cmd.match(/^("[^"]+"|\S+)([\s\S]*)$/);
    if (!match) return line;
    changed = true;
    const rest = match[2].trim();
    return `${prefix}${match[1]} ${DEBUG_FLAG}${rest ? ` ${rest}` : ''}`;
  });
  return { content: lines.join('\n'), changed };
}

export function unpatchDesktopEntry(content) {
  let changed = false;
  const lines = String(content || '').split(/\r?\n/).map(line => {
    if (!/^Exec\s*=/.test(line) || !line.includes(DEBUG_FLAG)) return line;
    const next = line.replace(STRIP_DEBUG_RE, ' ').replace(/^(Exec\s*=\s*)/, '$1').replace(/\s{2,}/g, ' ').trimEnd();
    if (next !== line) changed = true;
    return next;
  });
  return { content: lines.join('\n'), changed };
}

function readJson(path, fallback = {}) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; }
}

function writeJson(path, value) {
  try {
    atomicWriteJson(path, value, { mode: 0o600 });
  } catch {}
}

function defaultRunPowerShell(script, env, wslEnvKeys = [], { timeout = 30000, throwOnError = false } = {}) {
  const baseEnv = env ? { ...process.env, ...env } : process.env;
  const finalEnv = wslEnvKeys.length ? appendWslEnv(baseEnv, wslEnvKeys) : baseEnv;
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    timeout,
    env: finalEnv
  });
  if (result.error || result.status !== 0) {
    if (throwOnError) throw result.error || new Error(result.stderr?.trim() || 'PowerShell exited with status ' + result.status);
    return null;
  }
  return (result.stdout || '').trim();
}

function containsFoldedBytes(buf, lowerAsciiToken, stride = 1) {
  const len = lowerAsciiToken.length;
  if (!len || buf.length < len * stride) return false;
  const maxStart = buf.length - len * stride;
  for (let i = 0; i <= maxStart; i++) {
    let ok = true;
    for (let j = 0; j < len; j++) {
      const idx = i + j * stride;
      if (stride === 2 && buf[idx + 1] !== 0) { ok = false; break; }
      let byte = buf[idx];
      if (byte >= 65 && byte <= 90) byte += 32;
      if (byte !== lowerAsciiToken.charCodeAt(j)) { ok = false; break; }
    }
    if (ok) return true;
  }
  return false;
}

function readWindowsShortcutBytes(filePath) {
  try {
    const fd = openSync(filePath, 'r');
    try {
      const chunk = Buffer.allocUnsafe(256 * 1024);
      const bytesRead = readSync(fd, chunk, 0, chunk.length, 0);
      return chunk.subarray(0, bytesRead);
    } finally {
      closeSync(fd);
    }
  } catch {
    return null;
  }
}

function shortcutBytesHaveToken(buf, lowerAsciiToken) {
  if (!buf) return false;
  return containsFoldedBytes(buf, lowerAsciiToken, 1) || containsFoldedBytes(buf, lowerAsciiToken, 2);
}

function isWindowsDirectLauncherBytes(filePath) {
  const buf = readWindowsShortcutBytes(filePath);
  if (!buf) return false;
  return shortcutBytesHaveToken(buf, WINDOWS_DIRECT_LAUNCHER_MARKER) || shortcutBytesHaveToken(buf, 'launch-windows.mjs');
}

export function inspectWindowsShortcutBytes(filePath) {
  const nameMatches = /antigravity/i.test(basename(String(filePath || '')));
  const buf = readWindowsShortcutBytes(filePath);
  if (!buf) {
    return { isAntigravity: nameMatches, hasDebugFlag: false, hasDefaultDebugFlag: false, readable: false };
  }
  // Scan raw bytes directly (ASCII stride=1 and UTF-16LE stride=2 at any even/odd offset)
  // to avoid decoding arbitrary binary .lnk bytes via utf16le.toLowerCase() (Node 24 Windows crash).
  const hasToken = token => shortcutBytesHaveToken(buf, token);
  const isAntigravity = nameMatches || hasToken('antigravity.exe');
  const hasDebugFlag = hasToken('--remote-debugging-port');
  const hasDefaultDebugFlag = hasToken('--remote-debugging-port=0');
  return { isAntigravity, hasDebugFlag, hasDefaultDebugFlag, readable: true };
}

function parsePowerShellJsonList(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    if (Array.isArray(parsed)) return parsed.filter(item => typeof item === 'string' && item);
    if (typeof parsed === 'string' && parsed) return [parsed];
  } catch {}
  return [];
}

function parsePowerShellPatchResult(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    if (Array.isArray(parsed)) {
      return { changed: parsed.filter(item => typeof item === 'string' && item), failed: [] };
    }
    if (parsed && typeof parsed === 'object') {
      const toList = value => (Array.isArray(value) ? value : (typeof value === 'string' && value ? [value] : []))
        .filter(item => typeof item === 'string' && item);
      return { changed: toList(parsed.changed), failed: toList(parsed.failed) };
    }
  } catch {}
  return { changed: [], failed: [] };
}

const WSL_SHORTCUT_DIRS_PS = '$dirs = @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("CommonDesktopDirectory"), [Environment]::GetFolderPath("Programs"), [Environment]::GetFolderPath("CommonPrograms"), [Environment]::GetFolderPath("Startup"), [Environment]::GetFolderPath("CommonStartup"), (Join-Path $appData "Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar"), (Join-Path $appData "Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\StartMenu")) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique';

const shellFolderCache = new WeakMap();

function windowsShellFolders(home, env, runPowerShell) {
  const cached = shellFolderCache.get(runPowerShell);
  if (cached?.home === home) return cached.folders;
  const script = '[Console]::OutputEncoding=[Text.Encoding]::UTF8; ConvertTo-Json -Compress -InputObject @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("CommonDesktopDirectory"), [Environment]::GetFolderPath("Programs"), [Environment]::GetFolderPath("CommonPrograms"), [Environment]::GetFolderPath("Startup"), [Environment]::GetFolderPath("CommonStartup"))';
  const raw = runPowerShell(script, env, [], { timeout: 5000, throwOnError: true });
  if (!raw) throw new Error('PowerShell returned no Shell Folders');
  const parsed = JSON.parse(raw);
  const folders = typeof parsed === 'string' ? [parsed] : parsed;
  if (!Array.isArray(folders) || folders.some(folder => typeof folder !== 'string')) {
    throw new Error('Unexpected Shell Folders JSON');
  }
  shellFolderCache.set(runPowerShell, { home, folders });
  return folders;
}

function windowsShortcutCandidates({ home, env, sandbox, runPowerShell }) {
  const appData = sandbox ? join(home, 'AppData', 'Roaming') : (env.APPDATA || join(home, 'AppData', 'Roaming'));
  let discoveryError;
  const standardDirs = new Set([
    join(home, 'Desktop'),
    join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup'),
    join(appData, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar'),
    join(appData, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'StartMenu')
  ]);
  if (!sandbox) {
    if (env.OneDrive) standardDirs.add(join(env.OneDrive, 'Desktop'));
    if (env.OneDriveCommercial) standardDirs.add(join(env.OneDriveCommercial, 'Desktop'));
    try {
      for (const folder of windowsShellFolders(home, env, runPowerShell)) {
        if (folder) standardDirs.add(folder);
      }
    } catch (error) {
      discoveryError = 'Windows Shell Folders discovery failed: ' + error.message;
    }
    if (env.PUBLIC) standardDirs.add(join(env.PUBLIC, 'Desktop'));
    if (env.PROGRAMDATA) {
      const commonPrograms = join(env.PROGRAMDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs');
      standardDirs.add(commonPrograms);
      standardDirs.add(join(commonPrograms, 'Startup'));
    }
  }
  const scanDirs = dirSet => {
    const found = new Set();
    for (const dir of dirSet) {
      if (!existsSync(dir)) continue;
      try {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name);
          if (entry.isFile() && /\.lnk$/i.test(entry.name)) found.add(full);
          else if (entry.isDirectory() && /^antigravity$/i.test(entry.name)) {
            for (const sub of readdirSync(full, { withFileTypes: true })) {
              if (sub.isFile() && /\.lnk$/i.test(sub.name)) found.add(join(full, sub.name));
            }
          }
        }
      } catch {}
    }
    return [...found];
  };
  return { candidates: scanDirs(standardDirs), discoveryError };
}

export const WINDOWS_DIRECT_LAUNCHER_NAME = 'Antigravity (Powertools).lnk';
export const WINDOWS_DIRECT_LAUNCHER_MARKER = 'agy-powertools-direct-launcher';
const WINDOWS_DIRECT_LAUNCHER_DESCRIPTION = `Antigravity (Powertools) Direct Launcher [${WINDOWS_DIRECT_LAUNCHER_MARKER}]`;

export const MAC_DIRECT_LAUNCHER_NAME = 'Antigravity (Powertools).app';
export const MAC_DIRECT_LAUNCHER_BUNDLE_ID = 'com.whitebr1ck.agy-powertools.launcher';
const MAC_DIRECT_LAUNCHER_DISPLAY_NAME = 'Antigravity (Powertools)';
const MAC_DIRECT_LAUNCHER_MARKER = '.agy-powertools-launcher';
const MAC_LSREGISTER_PATH = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister';
const MAC_MDIMPORT_PATH = '/usr/bin/mdimport';
const MAC_OPEN_PATH = '/usr/bin/open';

function isStrictChildPath(parentDir, targetPath) {
  if (!parentDir || !targetPath) return false;
  const base = resolve(parentDir);
  const target = resolve(targetPath);
  const cmpBase = process.platform === 'win32' ? base.toLowerCase() : base;
  const cmpTarget = process.platform === 'win32' ? target.toLowerCase() : target;
  const rel = relative(cmpBase, cmpTarget);
  if (!rel || isAbsolute(rel)) return false;
  const parts = rel.split(/[\\/]+/);
  return parts.length > 0 && parts.every(part => part && part !== '.' && part !== '..');
}

function isSymlinkPath(filePath) {
  try { return lstatSync(filePath).isSymbolicLink(); } catch { return false; }
}

function isMacDirectLauncherBundleName(filePath) {
  return basename(String(filePath || '')).toLowerCase() === MAC_DIRECT_LAUNCHER_NAME.toLowerCase();
}

function isMacHelperAppBundle(candidate) {
  if (!candidate) return false;
  const value = String(candidate);
  return /helper/i.test(basename(value)) || /[\\/]Contents[\\/]Frameworks[\\/]/i.test(value);
}

const MAC_ANTIGRAVITY_BUNDLE_ID_RE = /<key>\s*CFBundleIdentifier\s*<\/key>\s*<string>\s*com\.google\.antigravity\s*<\/string>/;

function isMacAntigravityBundle(appPath) {
  if (!appPath || !/\.app$/i.test(basename(String(appPath)))) return false;
  if (isMacDirectLauncherBundleName(appPath) || isMacHelperAppBundle(appPath)) return false;
  try {
    const plist = readFileSync(join(appPath, 'Contents', 'Info.plist'), 'utf8');
    return MAC_ANTIGRAVITY_BUNDLE_ID_RE.test(plist);
  } catch {
    return false;
  }
}

function isMacAntigravityAppCandidate(appPath) {
  return /Antigravity.*\.app$/i.test(basename(appPath)) || isMacAntigravityBundle(appPath);
}

function isOwnedMacDirectLauncher(appPath) {
  if (!appPath || !existsSync(appPath) || isSymlinkPath(appPath)) return false;
  const markerPath = join(appPath, 'Contents', 'Resources', MAC_DIRECT_LAUNCHER_MARKER);
  try {
    if (existsSync(markerPath) && readFileSync(markerPath, 'utf8').trim() === MAC_DIRECT_LAUNCHER_BUNDLE_ID) {
      return true;
    }
  } catch {}
  const plistPath = join(appPath, 'Contents', 'Info.plist');
  try {
    if (existsSync(plistPath)) {
      const plist = readFileSync(plistPath, 'utf8');
      if (/<key>\s*CFBundleIdentifier\s*<\/key>\s*<string>\s*com\.whitebr1ck\.agy-powertools\.launcher\s*<\/string>/.test(plist)) {
        return true;
      }
    }
  } catch {}
  return false;
}

function isRemovableMacLauncher(home, appPath) {
  if (typeof appPath !== 'string' || !isAbsolute(appPath) || resolve(appPath) !== appPath) return false;
  const appsDir = join(resolve(home), 'Applications');
  return isStrictChildPath(appsDir, appPath)
    && dirname(appPath) === appsDir
    && isMacDirectLauncherBundleName(appPath)
    && !isSymlinkPath(appsDir)
    && isOwnedMacDirectLauncher(appPath);
}

function macIconSignature(iconPath) {
  if (!iconPath || !existsSync(iconPath)) return '';
  try {
    const st = statSync(iconPath);
    return `${Math.trunc(st.mtimeMs)}:${st.size}`;
  } catch {
    return '';
  }
}

function defaultRunCommand(cmd, args = [], options = {}) {
  try {
    return spawnSync(cmd, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 10000,
      ...options
    });
  } catch (error) {
    return { status: -1, error, stdout: '', stderr: '' };
  }
}

function runMacSystemTool(cmd, args, { runCommand, sandbox = false } = {}) {
  if (typeof runCommand === 'function') {
    try {
      return runCommand(cmd, args, { stdio: 'ignore', timeout: 5000 });
    } catch (error) {
      return { status: -1, error };
    }
  }
  if (!sandbox && process.platform === 'darwin' && existsSync(cmd)) {
    return defaultRunCommand(cmd, args, { stdio: 'ignore', timeout: 5000 });
  }
  return null;
}

function shSingleQuote(value) {
  return `'${String(value || '').replace(/'/g, "'\\''")}'`;
}

const MAC_APP_RUNTIME_RE = /\.app[\\/]+Contents[\\/]+(?:MacOS|Frameworks)[\\/]/i;

function isUsableMacNodeBinary(candidate) {
  if (typeof candidate !== 'string') return false;
  const trimmed = candidate.trim();
  if (!trimmed || /\.exe$/i.test(trimmed)) return false;
  if (MAC_APP_RUNTIME_RE.test(trimmed)) return false;
  return /(?:^|[\\/])(?:node|agy-node)(?:\d+(?:\.\d+)*)?$/i.test(trimmed);
}

function defaultPluginDirForHome(home, sandbox, scriptName = 'launch-macos.mjs') {
  const installed = join(home, '.gemini', 'config', 'plugins', 'agy-powertools');
  if (sandbox || existsSync(join(installed, 'scripts', scriptName))) {
    return installed;
  }
  return dirname(dirname(fileURLToPath(import.meta.url)));
}

function buildMacDirectLauncherPlist() {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    '  <key>CFBundleExecutable</key>',
    '  <string>launcher</string>',
    '  <key>CFBundleIdentifier</key>',
    `  <string>${MAC_DIRECT_LAUNCHER_BUNDLE_ID}</string>`,
    '  <key>CFBundleName</key>',
    `  <string>${MAC_DIRECT_LAUNCHER_DISPLAY_NAME}</string>`,
    '  <key>CFBundleDisplayName</key>',
    `  <string>${MAC_DIRECT_LAUNCHER_DISPLAY_NAME}</string>`,
    '  <key>CFBundlePackageType</key>',
    '  <string>APPL</string>',
    '  <key>CFBundleIconFile</key>',
    '  <string>icon</string>',
    '  <key>LSUIElement</key>',
    '  <true/>',
    '</dict>',
    '</plist>'
  ].join('\n') + '\n';
}

function buildMacDirectLauncherScript({ recordedNode = '', pluginDir, sourceApp }) {
  return [
    '#!/bin/sh',
    `RECORDED_NODE=${shSingleQuote(recordedNode)}`,
    `PLUGIN_DIR=${shSingleQuote(pluginDir)}`,
    `SOURCE_APP=${shSingleQuote(sourceApp)}`,
    'LAUNCH_SCRIPT="$PLUGIN_DIR/scripts/launch-macos.mjs"',
    '',
    'if [ ! -f "$LAUNCH_SCRIPT" ]; then',
    '  exec /usr/bin/open -a "$SOURCE_APP"',
    'fi',
    '',
    'NODE_BIN=""',
    'for candidate in \\',
    '  "$RECORDED_NODE" \\',
    '  "$HOME/Library/Application Support/Antigravity/bin/agy-node" \\',
    '  "/opt/homebrew/bin/node" \\',
    '  "/usr/local/bin/node"',
    'do',
    '  if [ -n "$candidate" ] && [ -x "$candidate" ]; then',
    '    NODE_BIN="$candidate"',
    '    break',
    '  fi',
    'done',
    '',
    'if [ -z "$NODE_BIN" ]; then',
    '  NODE_BIN="$(PATH="${PATH:-/usr/bin:/bin}:/opt/homebrew/bin:/usr/local/bin" command -v node 2>/dev/null || true)"',
    'fi',
    '',
    'if [ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ]; then',
    '  exec "$NODE_BIN" "$LAUNCH_SCRIPT" "$@"',
    'fi',
    '',
    'exec /usr/bin/open -a "$SOURCE_APP" --args --remote-debugging-port=0'
  ].join('\n') + '\n';
}

function clearLegacyMacLauncherAppRuntime(appPath) {
  const launcher = join(appPath, 'Contents', 'MacOS', 'launcher');
  try {
    if (!lstatSync(launcher).isFile() || !isStrictChildPath(realpathSync(appPath), realpathSync(launcher))) return false;
    const script = readFileSync(launcher, 'utf8');
    const recorded = script.match(/^#!\/bin\/sh\nRECORDED_NODE='((?:[^'\n]|'\\'')*)'\nPLUGIN_DIR=/);
    if (!recorded || !MAC_APP_RUNTIME_RE.test(recorded[1])) return false;
    // Keep the saved app and plugin paths, and let the existing Node lookup run.
    const updated = script.replace(/^RECORDED_NODE=.*$/m, "RECORDED_NODE=''");
    const temp = `${launcher}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temp, updated, { encoding: 'utf8', mode: 0o755, flag: 'wx' });
      try { chmodSync(temp, 0o755); } catch {}
      renameSync(temp, launcher);
    } finally {
      try { unlinkSync(temp); } catch {}
    }
    return true;
  } catch {
    return false;
  }
}

export function macDirectLauncherPath({ home = homedir() } = {}) {
  return join(home, 'Applications', MAC_DIRECT_LAUNCHER_NAME);
}

export function macDirectLauncherCliCommand({ pluginDir, home = homedir() } = {}) {
  const stdPluginDir = join(home, '.gemini', 'config', 'plugins', 'agy-powertools');
  if (!pluginDir || resolve(pluginDir) === resolve(stdPluginDir)) {
    return 'node "$HOME/.gemini/config/plugins/agy-powertools/scripts/launch-macos.mjs"';
  }
  const scriptPath = join(pluginDir, 'scripts', 'launch-macos.mjs').replace(/(["\\$`])/g, '\\$1');
  return `node "${scriptPath}"`;
}

export function resolveMacSourceApp({ home = homedir(), env = process.env, execPath = process.execPath, sandbox = false, excludeAppDir = '', macSourceApp } = {}) {
  if (typeof macSourceApp === 'string') return macSourceApp;
  const resolvedHome = resolve(home);
  const excluded = excludeAppDir ? resolve(excludeAppDir) : '';
  const isUsableApp = candidate => {
    if (!candidate || !existsSync(candidate)) return false;
    if (isMacDirectLauncherBundleName(candidate)) return false;
    if (isMacHelperAppBundle(candidate)) return false;
    const resolved = resolve(candidate);
    if (resolved === excluded) return false;
    if (sandbox && !resolved.startsWith(resolvedHome + sep)) return false;
    return true;
  };
  for (const seed of [env.ANTIGRAVITY_AGENTAPI_EXE, execPath].filter(Boolean)) {
    for (let cur = dirname(seed); cur && cur !== dirname(cur); cur = dirname(cur)) {
      if (isMacAntigravityAppCandidate(cur) && isUsableApp(cur)) return cur;
    }
  }
  const candidates = [join(home, 'Applications', 'Antigravity.app')];
  if (!sandbox) candidates.unshift('/Applications/Antigravity.app');
  for (const candidate of candidates) {
    if (isUsableApp(candidate)) return candidate;
  }
  return '';
}

export function resolveMacAppIcon(sourceApp) {
  if (!sourceApp) return '';
  const resourcesDir = join(sourceApp, 'Contents', 'Resources');
  if (!existsSync(resourcesDir)) return '';
  let declared = '';
  try {
    const plist = readFileSync(join(sourceApp, 'Contents', 'Info.plist'), 'utf8');
    const raw = (plist.match(/<key>\s*CFBundleIconFile\s*<\/key>\s*<string>([^<]+)<\/string>/)?.[1] || '').trim();
    declared = raw ? basename(raw) : '';
  } catch {}
  const candidates = [
    declared && declared.toLowerCase().endsWith('.icns') ? declared : '',
    declared && !declared.toLowerCase().endsWith('.icns') ? `${declared}.icns` : '',
    'icon.icns',
    'Antigravity.icns',
    'app.icns',
    'electron.icns'
  ].filter(Boolean);
  for (const name of candidates) {
    const candidate = join(resourcesDir, name);
    if (existsSync(candidate)) return candidate;
  }
  try {
    const fallback = readdirSync(resourcesDir).sort().find(name => name.toLowerCase().endsWith('.icns'));
    if (fallback) return join(resourcesDir, fallback);
  } catch {}
  return '';
}

export function inspectMacDirectLauncher({
  home = homedir(),
  dataDir,
  pluginDir,
  env = process.env,
  execPath = process.execPath,
  platform = process.platform,
  sandbox = resolve(home) !== resolve(homedir()),
  macSourceApp
} = {}) {
  const supported = platform === 'darwin';
  const appPath = macDirectLauncherPath({ home });
  const cliCommand = macDirectLauncherCliCommand({ pluginDir, home });
  if (!supported) {
    return {
      supported: false,
      exists: false,
      optIn: false,
      appPath,
      cliCommand,
      sourceApp: '',
      iconUpToDate: false
    };
  }
  const resolvedDataDir = dataDir || join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
  const stateFile = join(resolvedDataDir, 'launcher-state.json');
  const state = readJson(stateFile, {});
  const exists = isOwnedMacDirectLauncher(appPath);
  const optIn = Boolean(state?.macDirectLauncherOptIn);
  const sourceApp = resolveMacSourceApp({ home, env, execPath, sandbox, excludeAppDir: appPath, macSourceApp });
  let iconUpToDate = false;
  if (exists) {
    const sourceIcon = resolveMacAppIcon(sourceApp);
    if (!sourceIcon) {
      iconUpToDate = true;
    } else {
      const targetIcon = join(appPath, 'Contents', 'Resources', 'icon.icns');
      const currentSig = macIconSignature(sourceIcon);
      iconUpToDate = Boolean(existsSync(targetIcon) && currentSig && state?.macDirectLauncherIconSig === currentSig);
    }
  }
  return {
    supported: true,
    exists,
    optIn,
    appPath,
    cliCommand,
    sourceApp,
    iconUpToDate
  };
}

export function createMacDirectLauncher({
  home = homedir(),
  dataDir,
  pluginDir,
  nodePath,
  env = process.env,
  execPath = process.execPath,
  platform = process.platform,
  sandbox = resolve(home) !== resolve(homedir()),
  macSourceApp,
  runCommand
} = {}) {
  if (platform !== 'darwin') {
    throw new Error('macOS direct launcher is only supported on macOS.');
  }
  const appsDir = join(home, 'Applications');
  const appPath = macDirectLauncherPath({ home });
  if (!isStrictChildPath(appsDir, appPath) || isSymlinkPath(appPath)) {
    throw new Error('Invalid macOS launcher destination path.');
  }
  const sourceApp = resolveMacSourceApp({ home, env, execPath, sandbox, excludeAppDir: appPath, macSourceApp });
  if (!sourceApp) {
    throw new Error('Antigravity.app was not found in /Applications or ~/Applications.');
  }

  const resolvedPluginDir = pluginDir || defaultPluginDirForHome(home, sandbox);
  const candidateNode = typeof nodePath === 'string' ? nodePath : execPath;
  const recordedNode = isUsableMacNodeBinary(candidateNode) ? candidateNode.trim() : '';
  const macosDir = join(appPath, 'Contents', 'MacOS');
  const resourcesDir = join(appPath, 'Contents', 'Resources');
  const plistPath = join(appPath, 'Contents', 'Info.plist');
  const launcherPath = join(macosDir, 'launcher');
  const markerPath = join(resourcesDir, MAC_DIRECT_LAUNCHER_MARKER);
  const iconTargetPath = join(resourcesDir, 'icon.icns');

  mkdirSync(macosDir, { recursive: true });
  mkdirSync(resourcesDir, { recursive: true });

  const iconSource = resolveMacAppIcon(sourceApp);
  let iconConfigured = false;
  let iconSig = '';
  if (iconSource) {
    copyFileSync(iconSource, iconTargetPath);
    iconConfigured = true;
    iconSig = macIconSignature(iconSource);
  } else if (existsSync(iconTargetPath)) {
    try { unlinkSync(iconTargetPath); } catch {}
  }

  writeFileSync(plistPath, buildMacDirectLauncherPlist(), 'utf8');
  writeFileSync(markerPath, `${MAC_DIRECT_LAUNCHER_BUNDLE_ID}\n`, 'utf8');
  writeFileSync(
    launcherPath,
    buildMacDirectLauncherScript({ recordedNode, pluginDir: resolvedPluginDir, sourceApp }),
    { encoding: 'utf8', mode: 0o755 }
  );
  try { chmodSync(launcherPath, 0o755); } catch {}

  try {
    const now = new Date();
    utimesSync(appPath, now, now);
  } catch {}
  runMacSystemTool(MAC_LSREGISTER_PATH, ['-f', appPath], { runCommand, sandbox });
  runMacSystemTool(MAC_MDIMPORT_PATH, [appPath], { runCommand, sandbox });

  const resolvedDataDir = dataDir || join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
  const stateFile = join(resolvedDataDir, 'launcher-state.json');
  const prevState = readJson(stateFile, { shortcuts: [], desktopEntries: [], macApps: [] });
  const nextMacApps = [...new Set([...(Array.isArray(prevState.macApps) ? prevState.macApps : []), appPath])];
  writeJson(stateFile, {
    ...prevState,
    macApps: nextMacApps,
    macDirectLauncherOptIn: true,
    macDirectLauncherIconSig: iconSig,
    macDirectLauncherAppPath: appPath
  });

  return {
    ok: true,
    supported: true,
    created: true,
    exists: true,
    optIn: true,
    appPath,
    sourceApp,
    iconConfigured,
    iconUpToDate: true,
    iconSig,
    cliCommand: macDirectLauncherCliCommand({ pluginDir: resolvedPluginDir, home })
  };
}

export function removeMacDirectLauncher({
  home = homedir(),
  dataDir,
  platform = process.platform,
  sandbox = resolve(home) !== resolve(homedir()),
  runCommand
} = {}) {
  if (platform !== 'darwin') {
    throw new Error('macOS direct launcher is only supported on macOS.');
  }
  const appsDir = join(home, 'Applications');
  const appPath = macDirectLauncherPath({ home });
  if (!isStrictChildPath(appsDir, appPath)) {
    throw new Error('Refusing to remove launcher outside ~/Applications.');
  }

  let removed = false;
  if (existsSync(appPath) || isSymlinkPath(appPath)) {
    if (isSymlinkPath(appPath)) {
      throw new Error('Refusing to remove symlinked launcher app.');
    }
    if (!isOwnedMacDirectLauncher(appPath)) {
      throw new Error('Refusing to remove unrecognized app bundle (missing Powertools bundle identifier/marker).');
    }
    runMacSystemTool(MAC_LSREGISTER_PATH, ['-u', appPath], { runCommand, sandbox });
    rmSync(appPath, { recursive: true, force: true });
    removed = true;
  }

  const resolvedDataDir = dataDir || join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
  const stateFile = join(resolvedDataDir, 'launcher-state.json');
  if (existsSync(stateFile) || removed) {
    const prevState = readJson(stateFile, { shortcuts: [], desktopEntries: [], macApps: [] });
    const nextMacApps = (Array.isArray(prevState.macApps) ? prevState.macApps : []).filter(p => resolve(p) !== resolve(appPath));
    writeJson(stateFile, {
      ...prevState,
      macApps: nextMacApps,
      macDirectLauncherOptIn: false,
      macDirectLauncherIconSig: '',
      macDirectLauncherAppPath: ''
    });
  }

  return {
    ok: true,
    supported: true,
    removed,
    exists: false,
    optIn: false,
    appPath
  };
}

export function revealMacDirectLauncher({
  home = homedir(),
  platform = process.platform,
  runCommand
} = {}) {
  const appPath = macDirectLauncherPath({ home });
  if (platform !== 'darwin') {
    return { ok: false, supported: false, revealed: false, exists: false, appPath, reason: 'not-darwin' };
  }
  if (!existsSync(appPath)) {
    return { ok: false, supported: true, revealed: false, exists: false, appPath, reason: 'not-found' };
  }
  const runner = typeof runCommand === 'function' ? runCommand : defaultRunCommand;
  const res = runner(MAC_OPEN_PATH, ['-R', appPath], { stdio: 'ignore', timeout: 5000 });
  const ok = !res?.error && res?.status === 0;
  return {
    ok,
    supported: true,
    revealed: ok,
    exists: true,
    appPath,
    ...(ok ? {} : { reason: res?.error?.message || 'reveal-failed' })
  };
}

function isWindowsDirectLauncherName(filePath) {
  return basename(String(filePath || '')).toLowerCase() === WINDOWS_DIRECT_LAUNCHER_NAME.toLowerCase();
}

function samePathInsensitive(a, b) {
  if (!a || !b) return false;
  return resolve(a).toLowerCase() === resolve(b).toLowerCase();
}

function isUsableWindowsNodeBinary(candidate) {
  if (typeof candidate !== 'string') return false;
  const trimmed = candidate.trim();
  if (!trimmed || /[\x00-\x1f\x7f]/.test(trimmed)) return false;
  return /(?:^|[\\/])(?:node|agy-node)\.exe$/i.test(trimmed);
}

function isOwnedWindowsDirectLauncher(lnkPath) {
  if (!lnkPath || !existsSync(lnkPath) || isSymlinkPath(lnkPath)) return false;
  try {
    if (!lstatSync(lnkPath).isFile()) return false;
  } catch {
    return false;
  }
  return isWindowsDirectLauncherBytes(lnkPath);
}

function windowsDirectLauncherCandidatePaths({
  home = homedir(),
  env = process.env,
  desktopDir = '',
  sandbox = resolve(home) !== resolve(homedir())
} = {}) {
  if (desktopDir) return [join(desktopDir, WINDOWS_DIRECT_LAUNCHER_NAME)];
  const dirs = [join(home, 'Desktop')];
  if (!sandbox) {
    if (env?.OneDrive) dirs.push(join(env.OneDrive, 'Desktop'));
    if (env?.OneDriveCommercial) dirs.push(join(env.OneDriveCommercial, 'Desktop'));
  }
  const seen = new Set();
  const paths = [];
  for (const dir of dirs) {
    const candidate = join(dir, WINDOWS_DIRECT_LAUNCHER_NAME);
    const key = resolve(candidate).toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      paths.push(candidate);
    }
  }
  return paths;
}

function findWindowsNodeExeInPath(env, exists = existsSync) {
  const rawPath = String(env?.PATH || env?.Path || '');
  for (const dir of rawPath.split(';').map(s => s.trim()).filter(Boolean)) {
    const candidate = join(dir, 'node.exe');
    if (exists(candidate)) return candidate;
  }
  return '';
}

function resolveWindowsSourceExe({
  home = homedir(),
  env = process.env,
  execPath = process.execPath,
  sandbox = resolve(home) !== resolve(homedir()),
  winSourceExe
} = {}) {
  if (typeof winSourceExe === 'string') return winSourceExe.trim();
  const isHostEnv = env === process.env;
  const resolvedHome = resolve(home);
  const isInsideHome = candidate => {
    const resolved = resolve(candidate);
    const cmpHome = process.platform === 'win32' ? resolvedHome.toLowerCase() : resolvedHome;
    const cmpCand = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
    return cmpCand.startsWith(cmpHome + sep);
  };
  const isUsableExe = (candidate, { allowOutsideHome = false } = {}) => {
    if (!candidate || typeof candidate !== 'string') return false;
    if (!/^antigravity\.exe$/i.test(basename(candidate))) return false;
    if (!existsSync(candidate)) return false;
    if (sandbox && !allowOutsideHome && !isInsideHome(candidate)) return false;
    return true;
  };
  const agentExe = (!sandbox || !isHostEnv) ? (env?.ANTIGRAVITY_AGENTAPI_EXE || '') : '';
  if (agentExe) {
    const candidate = join(dirname(dirname(dirname(agentExe))), 'Antigravity.exe');
    if (isUsableExe(candidate, { allowOutsideHome: !isHostEnv })) return candidate;
  }
  if (execPath && (!sandbox || execPath !== process.execPath) && isUsableExe(execPath, { allowOutsideHome: execPath !== process.execPath })) {
    return execPath;
  }
  const localAppData = sandbox
    ? (!isHostEnv && env?.LOCALAPPDATA ? env.LOCALAPPDATA : join(home, 'AppData', 'Local'))
    : (env?.LOCALAPPDATA || join(home, 'AppData', 'Local'));
  const candidates = [
    join(localAppData, 'Programs', 'antigravity', 'Antigravity.exe'),
    join(localAppData, 'Programs', 'Antigravity', 'Antigravity.exe')
  ];
  if (sandbox && !isHostEnv && env?.LOCALAPPDATA) {
    candidates.push(
      join(home, 'AppData', 'Local', 'Programs', 'antigravity', 'Antigravity.exe'),
      join(home, 'AppData', 'Local', 'Programs', 'Antigravity', 'Antigravity.exe')
    );
  }
  if (!sandbox) {
    const progFiles = env?.ProgramFiles || env?.PROGRAMFILES;
    const progFilesX86 = env?.['ProgramFiles(x86)'] || env?.['PROGRAMFILES(X86)'];
    if (progFiles) {
      candidates.push(
        join(progFiles, 'Antigravity', 'Antigravity.exe'),
        join(progFiles, 'antigravity', 'Antigravity.exe')
      );
    }
    if (progFilesX86) {
      candidates.push(join(progFilesX86, 'Antigravity', 'Antigravity.exe'));
    }
  }
  for (const candidate of candidates) {
    if (isUsableExe(candidate, { allowOutsideHome: !isHostEnv })) return candidate;
  }
  return '';
}

function resolveWindowsNodeRuntime({
  home = homedir(),
  env = process.env,
  execPath = process.execPath,
  nodePath,
  sandbox = resolve(home) !== resolve(homedir()),
  exists = existsSync
} = {}) {
  const isHostEnv = env === process.env;
  if (typeof nodePath === 'string' && nodePath.trim()) {
    if (isUsableWindowsNodeBinary(nodePath)) return nodePath.trim();
  }
  if (isUsableWindowsNodeBinary(execPath)) {
    if (exists(execPath) || execPath !== process.execPath) return execPath.trim();
  }
  const appData = sandbox
    ? (!isHostEnv && env?.APPDATA ? env.APPDATA : join(home, 'AppData', 'Roaming'))
    : (env?.APPDATA || join(home, 'AppData', 'Roaming'));
  const bundledNodeDirs = [join(appData, 'Antigravity', 'bin')];
  if (sandbox && !isHostEnv && env?.APPDATA) {
    bundledNodeDirs.push(join(home, 'AppData', 'Roaming', 'Antigravity', 'bin'));
  }
  const agyNode = bundledNodeDirs.map(dir => join(dir, 'agy-node.exe')).find(exists);
  if (agyNode) return agyNode;
  if (!sandbox || !isHostEnv) {
    const fromPath = findWindowsNodeExeInPath(env, exists);
    if (fromPath && isUsableWindowsNodeBinary(fromPath)) return fromPath;
  }
  if (!sandbox) {
    const progFiles = env?.ProgramFiles || env?.PROGRAMFILES;
    const progFilesX86 = env?.['ProgramFiles(x86)'] || env?.['PROGRAMFILES(X86)'];
    const localAppData = env?.LOCALAPPDATA || join(home, 'AppData', 'Local');
    const candidates = [
      env?.NVM_SYMLINK && join(env.NVM_SYMLINK, 'node.exe'),
      progFiles && join(progFiles, 'nodejs', 'node.exe'),
      progFilesX86 && join(progFilesX86, 'nodejs', 'node.exe'),
      join(localAppData, 'Programs', 'nodejs', 'node.exe'),
      join(home, 'scoop', 'shims', 'node.exe'),
      join(home, 'scoop', 'apps', 'nodejs', 'current', 'node.exe')
    ].filter(Boolean);
    for (const candidate of candidates) {
      if (exists(candidate)) return candidate;
    }
    if (isUsableWindowsNodeBinary(process.execPath) && exists(process.execPath)) {
      return process.execPath;
    }
  }
  return bundledNodeDirs.map(dir => join(dir, 'agy-node.cmd')).find(exists) || '';
}

function resolveActiveWindowsDirectLauncherPath({
  home = homedir(),
  env = process.env,
  dataDir,
  desktopDir = '',
  sandbox = resolve(home) !== resolve(homedir())
} = {}) {
  if (desktopDir) return join(desktopDir, WINDOWS_DIRECT_LAUNCHER_NAME);
  const resolvedDataDir = dataDir || join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
  const state = readJson(join(resolvedDataDir, 'launcher-state.json'), {});
  const recorded = typeof state?.windowsDirectLauncherPath === 'string' ? state.windowsDirectLauncherPath.trim() : '';
  if (
    recorded &&
    isWindowsDirectLauncherName(recorded) &&
    (!sandbox || isStrictChildPath(home, recorded)) &&
    isOwnedWindowsDirectLauncher(recorded)
  ) {
    return recorded;
  }
  return windowsDirectLauncherPath({ home, env, desktopDir, sandbox });
}

export function windowsDirectLauncherPath({
  home = homedir(),
  env = process.env,
  desktopDir = '',
  sandbox = resolve(home) !== resolve(homedir())
} = {}) {
  if (desktopDir) return join(desktopDir, WINDOWS_DIRECT_LAUNCHER_NAME);
  if (!sandbox) {
    for (const candidate of windowsDirectLauncherCandidatePaths({ home, env, sandbox: false })) {
      if (isOwnedWindowsDirectLauncher(candidate)) return candidate;
    }
    const localDesktop = join(home, 'Desktop');
    if (!existsSync(localDesktop)) {
      if (env?.OneDrive && existsSync(join(env.OneDrive, 'Desktop'))) {
        return join(env.OneDrive, 'Desktop', WINDOWS_DIRECT_LAUNCHER_NAME);
      }
      if (env?.OneDriveCommercial && existsSync(join(env.OneDriveCommercial, 'Desktop'))) {
        return join(env.OneDriveCommercial, 'Desktop', WINDOWS_DIRECT_LAUNCHER_NAME);
      }
    }
  }
  return join(home, 'Desktop', WINDOWS_DIRECT_LAUNCHER_NAME);
}

export function windowsDirectLauncherCliCommand({ pluginDir, home = homedir(), nodePath = '' } = {}) {
  const stdPluginDir = join(home, '.gemini', 'config', 'plugins', 'agy-powertools');
  if (/\.cmd$/i.test(nodePath)) {
    const scriptPath = join(pluginDir || stdPluginDir, 'scripts', 'launch-windows.mjs');
    const quotePowerShell = value => `'${value.replaceAll("'", "''")}'`;
    return `& ${quotePowerShell(nodePath)} ${quotePowerShell(scriptPath)}`;
  }
  const normalizedPluginDir = pluginDir ? resolve(pluginDir) : '';
  const isStandard = !normalizedPluginDir ||
    (process.platform === 'win32'
      ? normalizedPluginDir.toLowerCase() === resolve(stdPluginDir).toLowerCase()
      : normalizedPluginDir === resolve(stdPluginDir));
  if (isStandard) {
    return 'node "%USERPROFILE%\\.gemini\\config\\plugins\\agy-powertools\\scripts\\launch-windows.mjs"';
  }
  const scriptPath = join(pluginDir, 'scripts', 'launch-windows.mjs').replaceAll('"', '\\"');
  return `node "${scriptPath}"`;
}

export function inspectWindowsDirectLauncher({
  platform = process.platform,
  home = homedir(),
  env = process.env,
  dataDir,
  pluginDir,
  execPath = process.execPath,
  desktopDir = '',
  sandbox = resolve(home) !== resolve(homedir()),
  winSourceExe
} = {}) {
  const supported = platform === 'win32';
  const cliCommand = windowsDirectLauncherCliCommand({ pluginDir, home });
  const fallbackShortcutPath = windowsDirectLauncherPath({ home, env, desktopDir, sandbox });
  if (!supported) {
    return {
      supported: false,
      exists: false,
      optIn: false,
      shortcutPath: fallbackShortcutPath,
      appPath: fallbackShortcutPath,
      cliCommand,
      sourceExe: '',
      nodePath: '',
      iconUpToDate: false
    };
  }
  const resolvedDataDir = dataDir || join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
  const stateFile = join(resolvedDataDir, 'launcher-state.json');
  const state = readJson(stateFile, {});
  const shortcutPath = resolveActiveWindowsDirectLauncherPath({ home, env, dataDir: resolvedDataDir, desktopDir, sandbox });
  const exists = isOwnedWindowsDirectLauncher(shortcutPath);
  const optIn = Boolean(state?.windowsDirectLauncherOptIn);
  const sourceExe = resolveWindowsSourceExe({ home, env, execPath, sandbox, winSourceExe });
  const nodePath = resolveWindowsNodeRuntime({ home, env, execPath, sandbox });
  const iconUpToDate = Boolean(
    exists &&
    (!sourceExe || !state?.windowsDirectLauncherSourceExe || samePathInsensitive(state.windowsDirectLauncherSourceExe, sourceExe))
  );
  return {
    supported: true,
    exists,
    optIn,
    shortcutPath,
    appPath: shortcutPath,
    cliCommand: windowsDirectLauncherCliCommand({
      pluginDir: pluginDir || defaultPluginDirForHome(home, sandbox, 'launch-windows.mjs'), home, nodePath
    }),
    sourceExe,
    nodePath,
    iconUpToDate
  };
}

export function createWindowsDirectLauncher({
  platform = process.platform,
  home = homedir(),
  env = process.env,
  dataDir,
  pluginDir,
  sandbox = resolve(home) !== resolve(homedir()),
  execPath = process.execPath,
  nodePath,
  winSourceExe,
  desktopDir = '',
  runPowerShell = defaultRunPowerShell
} = {}) {
  if (platform !== 'win32') {
    throw new Error('Windows direct launcher is only supported on Windows.');
  }
  const sourceExe = resolveWindowsSourceExe({ home, env, execPath, sandbox, winSourceExe });
  if (!sourceExe) {
    throw new Error('Antigravity.exe was not found in standard installation directories.');
  }
  const resolvedNode = resolveWindowsNodeRuntime({ home, env, execPath, nodePath, sandbox });
  if (!resolvedNode) {
    throw new Error('Node.js executable (node.exe) was not found.');
  }
  const resolvedPluginDir = pluginDir || defaultPluginDirForHome(home, sandbox, 'launch-windows.mjs');
  const launchScript = join(resolvedPluginDir, 'scripts', 'launch-windows.mjs');
  if (/[\x00-\x1f\x7f"]/.test(launchScript) || /[\x00-\x1f\x7f]/.test(sourceExe) || /[\x00-\x1f\x7f"]/.test(resolvedNode)) {
    throw new Error('Invalid Windows launcher path.');
  }

  let shortcutTarget = resolvedNode;
  let shortcutArgs = `"${launchScript}"`;
  if (/\.cmd$/i.test(resolvedNode)) {
    if (resolvedNode.includes('%') || launchScript.includes('%')) {
      throw new Error('Windows Node shim and launcher paths cannot contain % when using cmd.exe.');
    }
    const systemRoot = env?.SystemRoot || env?.SYSTEMROOT || env?.windir || env?.WINDIR ||
      process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows';
    shortcutTarget = join(systemRoot, 'System32', 'cmd.exe');
    // /s strips the outer quotes, /d skips AutoRun, and /v:off keeps ! literal.
    shortcutArgs = `/d /v:off /s /c ""${resolvedNode}" "${launchScript}""`;
  }

  let explicitShortcutPath = '';
  if (sandbox || desktopDir) {
    const targetDesktop = desktopDir || join(home, 'Desktop');
    explicitShortcutPath = join(targetDesktop, WINDOWS_DIRECT_LAUNCHER_NAME);
    if (!isStrictChildPath(targetDesktop, explicitShortcutPath) || isSymlinkPath(explicitShortcutPath)) {
      throw new Error('Invalid Windows launcher destination path.');
    }
    if (existsSync(explicitShortcutPath) && !isOwnedWindowsDirectLauncher(explicitShortcutPath)) {
      throw new Error('Refusing to overwrite unrecognized shortcut at destination path.');
    }
  }

  const psEnv = {
    ...env,
    AGY_LNK_PATH: explicitShortcutPath,
    AGY_LNK_NAME: WINDOWS_DIRECT_LAUNCHER_NAME,
    AGY_LNK_TARGET: shortcutTarget,
    AGY_LNK_ARGS: shortcutArgs,
    AGY_LNK_WORKDIR: dirname(sourceExe),
    AGY_LNK_ICON: `${sourceExe},0`,
    AGY_LNK_DESC: WINDOWS_DIRECT_LAUNCHER_DESCRIPTION
  };
  const script = [
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
    '$lnkPath = $env:AGY_LNK_PATH',
    'if (-not $lnkPath) {',
    '  $desktop = [Environment]::GetFolderPath("Desktop")',
    '  if (-not $desktop) { throw "Desktop folder not found" }',
    '  $lnkPath = Join-Path $desktop $env:AGY_LNK_NAME',
    '}',
    'if (Test-Path -LiteralPath $lnkPath) {',
    '  $item = Get-Item -LiteralPath $lnkPath -Force',
    '  if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "SYMLINK_SHORTCUT" }',
    '  $wsCheck = New-Object -ComObject WScript.Shell',
    '  $existing = $wsCheck.CreateShortcut($lnkPath)',
    '  $existingArgs = [string]$existing.Arguments',
    '  $existingDesc = [string]$existing.Description',
    '  if (($existingArgs -notmatch "launch-windows\\.mjs") -and ($existingDesc -notmatch "agy-powertools-direct-launcher")) {',
    '    throw "UNRECOGNIZED_SHORTCUT"',
    '  }',
    '}',
    '$dir = Split-Path -Parent $lnkPath',
    'if ($dir -and -not (Test-Path -LiteralPath $dir)) {',
    '  New-Item -ItemType Directory -Path $dir -Force | Out-Null',
    '}',
    '$ws = New-Object -ComObject WScript.Shell',
    '$s = $ws.CreateShortcut($lnkPath)',
    '$s.TargetPath = $env:AGY_LNK_TARGET',
    '$s.Arguments = $env:AGY_LNK_ARGS',
    '$s.WorkingDirectory = $env:AGY_LNK_WORKDIR',
    '$s.IconLocation = $env:AGY_LNK_ICON',
    '$s.WindowStyle = 7',
    '$s.Description = $env:AGY_LNK_DESC',
    '$s.Save()',
    'Write-Output $lnkPath'
  ].join('\n');

  const out = runPowerShell(script, psEnv);
  if (out === null) {
    throw new Error('Failed to create Windows direct launcher shortcut.');
  }
  const rawCreated = String(out).split(/\r?\n/).map(s => s.trim()).filter(Boolean).pop() || '';
  const createdPath = rawCreated || explicitShortcutPath || windowsDirectLauncherPath({ home, env, desktopDir, sandbox });
  if (!isWindowsDirectLauncherName(createdPath)) {
    throw new Error('Invalid Windows launcher destination path.');
  }

  const resolvedDataDir = dataDir || join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
  const stateFile = join(resolvedDataDir, 'launcher-state.json');
  const prevState = readJson(stateFile, { shortcuts: [], desktopEntries: [], macApps: [] });
  const prevWinLaunchers = Array.isArray(prevState.windowsDirectLaunchers) ? prevState.windowsDirectLaunchers : [];
  const nextWinLaunchers = prevWinLaunchers.some(p => samePathInsensitive(p, createdPath))
    ? prevWinLaunchers
    : [...prevWinLaunchers, createdPath];
  writeJson(stateFile, {
    ...prevState,
    windowsDirectLaunchers: nextWinLaunchers,
    windowsDirectLauncherOptIn: true,
    windowsDirectLauncherPath: createdPath,
    windowsDirectLauncherSourceExe: sourceExe,
    windowsDirectLauncherNodePath: resolvedNode
  });

  return {
    ok: true,
    supported: true,
    created: true,
    exists: true,
    optIn: true,
    shortcutPath: createdPath,
    appPath: createdPath,
    sourceExe,
    nodePath: resolvedNode,
    launchScript,
    iconConfigured: true,
    iconUpToDate: true,
    windowStyle: 7,
    cliCommand: windowsDirectLauncherCliCommand({ pluginDir: resolvedPluginDir, home, nodePath: resolvedNode })
  };
}

export function removeWindowsDirectLauncher({
  platform = process.platform,
  home = homedir(),
  env = process.env,
  dataDir,
  desktopDir = '',
  sandbox = resolve(home) !== resolve(homedir())
} = {}) {
  if (platform !== 'win32') {
    throw new Error('Windows direct launcher is only supported on Windows.');
  }
  const resolvedDataDir = dataDir || join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
  const stateFile = join(resolvedDataDir, 'launcher-state.json');
  const prevState = readJson(stateFile, { shortcuts: [], desktopEntries: [], macApps: [] });
  const shortcutPath = resolveActiveWindowsDirectLauncherPath({ home, env, dataDir: resolvedDataDir, desktopDir, sandbox });
  if (!isWindowsDirectLauncherName(shortcutPath)) {
    throw new Error('Refusing to remove invalid Windows launcher path.');
  }
  if (desktopDir && !isStrictChildPath(desktopDir, shortcutPath)) {
    throw new Error('Refusing to remove launcher outside target Desktop folder.');
  }
  if (!desktopDir && sandbox && !isStrictChildPath(home, shortcutPath)) {
    throw new Error('Refusing to remove launcher outside sandbox home.');
  }

  let removed = false;
  if (existsSync(shortcutPath) || isSymlinkPath(shortcutPath)) {
    if (isSymlinkPath(shortcutPath)) {
      throw new Error('Refusing to remove symlinked launcher shortcut.');
    }
    if (!isOwnedWindowsDirectLauncher(shortcutPath)) {
      throw new Error('Refusing to remove unrecognized shortcut (missing Powertools direct launcher marker).');
    }
    unlinkSync(shortcutPath);
    removed = true;
  }

  const trackedExtras = Array.isArray(prevState.windowsDirectLaunchers) ? prevState.windowsDirectLaunchers : [];
  for (const extra of trackedExtras) {
    if (!extra || samePathInsensitive(extra, shortcutPath)) continue;
    if (
      isWindowsDirectLauncherName(extra) &&
      (!sandbox || isStrictChildPath(home, extra)) &&
      isOwnedWindowsDirectLauncher(extra)
    ) {
      try {
        unlinkSync(extra);
        removed = true;
      } catch {}
    }
  }

  if (existsSync(stateFile) || removed) {
    writeJson(stateFile, {
      ...prevState,
      windowsDirectLaunchers: [],
      windowsDirectLauncherOptIn: false,
      windowsDirectLauncherPath: '',
      windowsDirectLauncherSourceExe: '',
      windowsDirectLauncherNodePath: ''
    });
  }

  return {
    ok: true,
    supported: true,
    removed,
    exists: false,
    optIn: false,
    shortcutPath,
    appPath: shortcutPath
  };
}

export function revealWindowsDirectLauncher({
  platform = process.platform,
  home = homedir(),
  env = process.env,
  dataDir,
  desktopDir = '',
  sandbox = resolve(home) !== resolve(homedir()),
  spawnProcess = spawn
} = {}) {
  const shortcutPath = resolveActiveWindowsDirectLauncherPath({ home, env, dataDir, desktopDir, sandbox });
  if (platform !== 'win32') {
    return { ok: false, supported: false, revealed: false, exists: false, shortcutPath, appPath: shortcutPath, reason: 'not-win32' };
  }
  if (!existsSync(shortcutPath)) {
    return { ok: false, supported: true, revealed: false, exists: false, shortcutPath, appPath: shortcutPath, reason: 'not-found' };
  }
  const normalized = /^[a-zA-Z]:[\\/]/.test(shortcutPath) ? shortcutPath.replace(/\//g, '\\') : shortcutPath;
  const clean = normalized.replace(/\\+$/, '').replace(/"/g, '');
  try {
    const child = spawnProcess('explorer.exe', [`/select,"${clean}"`], {
      detached: true,
      stdio: 'ignore',
      windowsVerbatimArguments: true
    });
    child?.on?.('error', () => {});
    child?.unref?.();
    return {
      ok: true,
      supported: true,
      revealed: true,
      exists: true,
      shortcutPath,
      appPath: shortcutPath
    };
  } catch (error) {
    return {
      ok: false,
      supported: true,
      revealed: false,
      exists: true,
      shortcutPath,
      appPath: shortcutPath,
      reason: error?.message || 'reveal-failed'
    };
  }
}

export function configureLaunchers({
  home = homedir(),
  dataDir,
  platform = process.platform,
  env = process.env,
  execPath = process.execPath,
  sandbox = resolve(home) !== resolve(homedir()),
  systemApplicationsDir = sandbox ? '' : '/usr/share/applications',
  runPowerShell = defaultRunPowerShell,
  runCommand,
  macSourceApp,
  wsl
} = {}) {
  const wslMode = typeof wsl === 'boolean' ? wsl : isWslEnvironment({ platform, env });
  const stateFile = dataDir ? join(dataDir, 'launcher-state.json') : '';
  const state = stateFile ? readJson(stateFile, { shortcuts: [], desktopEntries: [], macApps: [] }) : { shortcuts: [], desktopEntries: [], macApps: [] };
  const updated = [];
  const failed = [];
  let stateChanged = false;
  let discoveryError;
  if (platform === 'win32' || wslMode) {
    // Snapshot legacy records before adding newly observed shortcuts with existing flags.
    state.managedShortcuts = managedShortcutPaths(state);
  }

  if (platform === 'win32') {
    const scan = windowsShortcutCandidates({ home, env, sandbox, runPowerShell });
    discoveryError = scan.discoveryError;
    const needsPatch = [];
    for (const file of scan.candidates) {
      if (isWindowsDirectLauncherBytes(file)) continue;
      const info = inspectWindowsShortcutBytes(file);
      if (info.isAntigravity && !info.hasDebugFlag) {
        needsPatch.push(file);
      } else if (info.isAntigravity && info.hasDefaultDebugFlag && !state.shortcuts.includes(file)) {
        state.shortcuts.push(file);
        stateChanged = true;
      }
    }
    if (needsPatch.length) {
      const psEnv = { ...env, AGY_LNK_LIST: JSON.stringify(needsPatch) };
      const script = [
        '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
        '$paths = $env:AGY_LNK_LIST | ConvertFrom-Json',
        '$ws = New-Object -ComObject WScript.Shell',
        '$changed = @()',
        '$failed = @()',
        'foreach ($p in $paths) {',
        '  try {',
        '    if (-not (Test-Path -LiteralPath $p)) { continue }',
        '    $s = $ws.CreateShortcut($p)',
        '    $leaf = Split-Path -Leaf $s.TargetPath',
        '    if ($leaf -match "^antigravity\\.exe$") {',
        '      $args = [string]$s.Arguments',
        '      if ($args -notmatch "(?:^|\\s)--remote-debugging-port(?:=\\S+|\\s+\\d+|\\b)") {',
        '        $s.Arguments = ($args + " --remote-debugging-port=0").Trim()',
        '        try {',
        '          $s.Save()',
        '          $changed += $p',
        '        } catch {',
        '          $failed += $p',
        '        }',
        '      }',
        '    }',
        '  } catch {}',
        '}',
        'ConvertTo-Json -Compress @{ changed = @($changed); failed = @($failed) }'
      ].join('\n');
      const parsed = parsePowerShellPatchResult(runPowerShell(script, psEnv));
      for (const item of parsed.changed) {
        updated.push(item);
        if (!state.shortcuts.includes(item)) state.shortcuts.push(item);
        if (!state.managedShortcuts.includes(item)) state.managedShortcuts.push(item);
      }
      for (const item of parsed.failed) {
        if (!failed.includes(item)) failed.push(item);
      }
    }
  } else if (wslMode && (!sandbox || runPowerShell !== defaultRunPowerShell)) {
    const script = [
      '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
      '$appData = [Environment]::GetFolderPath("ApplicationData")',
      WSL_SHORTCUT_DIRS_PS,
      '$paths = @()',
      'foreach ($d in $dirs) {',
      '  try {',
      '    Get-ChildItem -LiteralPath $d -File -Filter *.lnk -ErrorAction SilentlyContinue | ForEach-Object { $paths += $_.FullName }',
      '    Get-ChildItem -LiteralPath $d -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match "^antigravity$" } | ForEach-Object {',
      '      Get-ChildItem -LiteralPath $_.FullName -File -Filter *.lnk -ErrorAction SilentlyContinue | ForEach-Object { $paths += $_.FullName }',
      '    }',
      '  } catch {}',
      '}',
      '$ws = New-Object -ComObject WScript.Shell',
      '$changed = @()',
      '$failed = @()',
      'foreach ($p in ($paths | Select-Object -Unique)) {',
      '  try {',
      '    $s = $ws.CreateShortcut($p)',
      '    $leaf = Split-Path -Leaf $s.TargetPath',
      '    if ($leaf -match "^antigravity\\.exe$") {',
      '      $args = [string]$s.Arguments',
      '      if ($args -notmatch "(?:^|\\s)--remote-debugging-port(?:=\\S+|\\s+\\d+|\\b)") {',
      '        $s.Arguments = ($args + " --remote-debugging-port=0").Trim()',
      '        try {',
      '          $s.Save()',
      '          $changed += $p',
      '        } catch {',
      '          $failed += $p',
      '        }',
      '      }',
      '    }',
      '  } catch {}',
      '}',
      'ConvertTo-Json -Compress @{ changed = @($changed); failed = @($failed) }'
    ].join('\n');
    const parsed = parsePowerShellPatchResult(runPowerShell(script, env));
    for (const item of parsed.changed) {
      updated.push(item);
      if (!state.shortcuts.includes(item)) state.shortcuts.push(item);
      if (!state.managedShortcuts.includes(item)) state.managedShortcuts.push(item);
    }
    for (const item of parsed.failed) {
      if (!failed.includes(item)) failed.push(item);
    }
  } else if (platform === 'linux') {
    const appsDir = join(sandbox ? join(home, '.local', 'share') : (env.XDG_DATA_HOME || join(home, '.local', 'share')), 'applications');
    const desktopName = ['antigravity-app.desktop', 'antigravity.desktop'].find(name =>
      existsSync(join(appsDir, name)) || (systemApplicationsDir && existsSync(join(systemApplicationsDir, name)))) || 'antigravity.desktop';
    const userDesktop = join(appsDir, desktopName);
    const systemDesktop = systemApplicationsDir ? join(systemApplicationsDir, desktopName) : '';
    if (existsSync(userDesktop)) {
      const patched = patchDesktopEntry(readFileSync(userDesktop, 'utf8'));
      if (patched.changed) {
        writeFileSync(userDesktop, patched.content, 'utf8');
        updated.push(userDesktop);
        if (!state.desktopEntries.some(e => e.path === userDesktop)) state.desktopEntries.push({ path: userDesktop, mode: 'patched' });
      }
    } else if (systemDesktop && existsSync(systemDesktop)) {
      const patched = patchDesktopEntry(readFileSync(systemDesktop, 'utf8'));
      if (patched.changed) {
        mkdirSync(appsDir, { recursive: true });
        writeFileSync(userDesktop, patched.content, 'utf8');
        updated.push(userDesktop);
        state.desktopEntries = [...state.desktopEntries.filter(e => e.path !== userDesktop), { path: userDesktop, mode: 'created' }];
      }
    }
  } else if (platform === 'darwin') {
    const optInApp = macDirectLauncherPath({ home });
    if (state.macDirectLauncherOptIn === true) {
      let iconRefreshed = false;
      const preservedMacDirectLauncher = isOwnedMacDirectLauncher(optInApp);
      if (preservedMacDirectLauncher) {
        const launcherRepaired = clearLegacyMacLauncherAppRuntime(optInApp);
        const sourceApp = resolveMacSourceApp({ home, env, execPath, sandbox, excludeAppDir: optInApp, macSourceApp });
        const iconSource = resolveMacAppIcon(sourceApp);
        const iconTarget = join(optInApp, 'Contents', 'Resources', 'icon.icns');
        const currentIconSig = macIconSignature(iconSource);
        if (iconSource && (!existsSync(iconTarget) || state.macDirectLauncherIconSig !== currentIconSig)) {
          try {
            mkdirSync(join(optInApp, 'Contents', 'Resources'), { recursive: true });
            copyFileSync(iconSource, iconTarget);
            const now = new Date();
            utimesSync(optInApp, now, now);
            runMacSystemTool(MAC_LSREGISTER_PATH, ['-f', optInApp], { runCommand, sandbox });
            state.macDirectLauncherIconSig = currentIconSig;
            state.macDirectLauncherAppPath = optInApp;
            if (!Array.isArray(state.macApps)) state.macApps = [];
            if (!state.macApps.includes(optInApp)) state.macApps.push(optInApp);
            iconRefreshed = true;
            if (stateFile) writeJson(stateFile, state);
          } catch {}
        }
        if (launcherRepaired || iconRefreshed) updated.push(optInApp);
      }
      return { updated, removedLegacyMacApps: [], preservedMacDirectLauncher, iconRefreshed };
    }

    // No longer auto-create a duplicate "Antigravity (Powertools).app" wrapper on macOS unless opted in;
    // clean up any legacy wrapper app left over from older plugin versions.
    const legacyTargets = [...new Set([...(Array.isArray(state.macApps) ? state.macApps : []), optInApp])];
    const removedLegacyMacApps = [];
    for (const appDir of legacyTargets) {
      if (isRemovableMacLauncher(home, appDir)) {
        try {
          runMacSystemTool(MAC_LSREGISTER_PATH, ['-u', appDir], { runCommand, sandbox });
          rmSync(appDir, { recursive: true, force: true });
          removedLegacyMacApps.push(appDir);
        } catch {}
      }
    }
    state.macApps = [];
    if (stateFile && (removedLegacyMacApps.length || existsSync(stateFile))) writeJson(stateFile, state);
    return { updated, removedLegacyMacApps };
  }

  if (stateFile && (updated.length || stateChanged || existsSync(stateFile))) writeJson(stateFile, state);
  return { updated, ...(failed.length ? { failed } : {}), ...(discoveryError ? { discoveryError } : {}) };
}

function managedShortcutPaths(state) {
  const paths = state.managedShortcuts === undefined ? state.shortcuts : state.managedShortcuts;
  return Array.isArray(paths) ? [...new Set(paths.filter(path => typeof path === 'string' && path))] : [];
}

function restoreWindowsShortcuts(paths, env, runPowerShell, wslKeys = []) {
  if (!paths.length) return [];
  const psEnv = { ...env, AGY_LNK_LIST: JSON.stringify(paths) };
  const script = [
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
    '$paths = $env:AGY_LNK_LIST | ConvertFrom-Json',
    '$ws = New-Object -ComObject WScript.Shell',
    '$changed = @()',
    'foreach ($p in $paths) {',
    '  try {',
    '    if (-not (Test-Path -LiteralPath $p)) { continue }',
    '    $s = $ws.CreateShortcut($p)',
    '    $leaf = Split-Path -Leaf $s.TargetPath',
    '    if ($leaf -match "^antigravity\\.exe$" -and ([string]$s.Arguments) -match "(?:^|\\s)--remote-debugging-port=0(?=\\s|$)") {',
    '      $s.Arguments = (([string]$s.Arguments) -replace "(?:^|\\s+)--remote-debugging-port=0(?=\\s|$)", " ").Trim()',
    '      $s.Save()',
    '      $changed += $p',
    '    }',
    '  } catch {}',
    '}',
    'ConvertTo-Json -Compress @($changed)'
  ].join('\n');
  return parsePowerShellJsonList(runPowerShell(script, psEnv, wslKeys));
}

export function restoreLaunchers({
  home = homedir(),
  dataDir,
  platform = process.platform,
  env = process.env,
  sandbox = resolve(home) !== resolve(homedir()),
  runPowerShell = defaultRunPowerShell,
  runCommand,
  wsl
} = {}) {
  const wslMode = typeof wsl === 'boolean' ? wsl : isWslEnvironment({ platform, env });
  const stateFile = dataDir ? join(dataDir, 'launcher-state.json') : '';
  const state = stateFile ? readJson(stateFile, { shortcuts: [], desktopEntries: [], macApps: [] }) : { shortcuts: [], desktopEntries: [], macApps: [] };
  const restored = [];

  if (platform === 'win32') {
    const needsRestore = managedShortcutPaths(state).filter(file => {
      if (!existsSync(file) || isWindowsDirectLauncherBytes(file)) return false;
      const info = inspectWindowsShortcutBytes(file);
      return info.isAntigravity && (info.hasDefaultDebugFlag || !info.readable);
    });
    restored.push(...restoreWindowsShortcuts(needsRestore, env, runPowerShell));

    const directLauncherMap = new Map();
    for (const candidate of [
      ...(Array.isArray(state.windowsDirectLaunchers) ? state.windowsDirectLaunchers : []),
      state.windowsDirectLauncherPath,
      ...windowsDirectLauncherCandidatePaths({ home, env, sandbox })
    ]) {
      if (!candidate || typeof candidate !== 'string') continue;
      const key = resolve(candidate).toLowerCase();
      if (!directLauncherMap.has(key)) directLauncherMap.set(key, candidate);
    }
    for (const lnkFile of directLauncherMap.values()) {
      if (
        isWindowsDirectLauncherName(lnkFile) &&
        existsSync(lnkFile) &&
        !isSymlinkPath(lnkFile) &&
        (!sandbox || isStrictChildPath(home, lnkFile)) &&
        isOwnedWindowsDirectLauncher(lnkFile)
      ) {
        try {
          unlinkSync(lnkFile);
          restored.push(lnkFile);
        } catch {}
      }
    }
    state.windowsDirectLaunchers = [];
    state.windowsDirectLauncherOptIn = false;
    state.windowsDirectLauncherPath = '';
    state.windowsDirectLauncherSourceExe = '';
    state.windowsDirectLauncherNodePath = '';
  } else if (wslMode && (!sandbox || runPowerShell !== defaultRunPowerShell)) {
    restored.push(...restoreWindowsShortcuts(managedShortcutPaths(state), env, runPowerShell, ['AGY_LNK_LIST']));
  } else if (platform === 'linux') {
    const appsDir = join(sandbox ? join(home, '.local', 'share') : (env.XDG_DATA_HOME || join(home, '.local', 'share')), 'applications');
    const entries = state.desktopEntries?.length
      ? state.desktopEntries
      : ['antigravity-app.desktop', 'antigravity.desktop'].map(name => ({ path: join(appsDir, name), mode: 'patched' }));
    const seen = new Set();
    for (const entry of entries) {
      if (!entry?.path || !existsSync(entry.path)) continue;
      const key = resolve(entry.path);
      if (seen.has(key)) continue;
      seen.add(key);
      if (entry.mode === 'created' && key.startsWith(resolve(home))) {
        try { unlinkSync(entry.path); restored.push(entry.path); } catch {}
      } else {
        const unpatched = unpatchDesktopEntry(readFileSync(entry.path, 'utf8'));
        if (unpatched.changed) {
          writeFileSync(entry.path, unpatched.content, 'utf8');
          restored.push(entry.path);
        }
      }
    }
  } else if (platform === 'darwin') {
    const targets = [...new Set([
      ...(Array.isArray(state.macApps) ? state.macApps : []),
      state.macDirectLauncherAppPath,
      macDirectLauncherPath({ home })
    ].filter(Boolean))];
    for (const appDir of targets) {
      if (isRemovableMacLauncher(home, appDir)) {
        try {
          runMacSystemTool(MAC_LSREGISTER_PATH, ['-u', appDir], { runCommand, sandbox });
          rmSync(appDir, { recursive: true, force: true });
          restored.push(appDir);
        } catch {}
      }
    }
    state.macApps = [];
    state.macDirectLauncherOptIn = false;
    state.macDirectLauncherIconSig = '';
    state.macDirectLauncherAppPath = '';
  }

  if (stateFile && existsSync(stateFile)) {
    try { unlinkSync(stateFile); } catch { writeJson(stateFile, state); }
  }
  return { restored };
}

export function resolveAntigravityExecutable({ platform = process.platform, env = process.env, home = homedir(), execPath = process.execPath, wsl, resolveWslExe = resolveWslWindowsExecutable, exists = existsSync } = {}) {
  const wslMode = typeof wsl === 'boolean' ? wsl : isWslEnvironment({ platform, env });
  const agentExe = env.ANTIGRAVITY_AGENTAPI_EXE || '';
  if (wslMode) {
    return resolveWslExe({ env })?.winPath || '';
  }
  if (platform === 'win32') {
    if (agentExe) {
      for (let dir = dirname(agentExe); isAbsolute(dir) && dir !== dirname(dir); dir = dirname(dir)) {
        const candidate = join(dir, 'Antigravity.exe');
        if (exists(candidate)) return candidate;
      }
    }
    if (execPath && /^antigravity\.exe$/i.test(basename(execPath)) && exists(execPath)) {
      return execPath;
    }
    const candidates = [
      join(env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'Programs', 'antigravity', 'Antigravity.exe'),
      join(env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'Programs', 'Antigravity', 'Antigravity.exe'),
      env.ProgramFiles && join(env.ProgramFiles, 'Antigravity', 'Antigravity.exe'),
      env.ProgramFiles && join(env.ProgramFiles, 'antigravity', 'Antigravity.exe'),
      env['ProgramFiles(x86)'] && join(env['ProgramFiles(x86)'], 'Antigravity', 'Antigravity.exe')
    ].filter(Boolean);
    for (const candidate of candidates) {
      if (exists(candidate)) return candidate;
    }
    return '';
  }
  if (platform === 'darwin') {
    for (const seed of [agentExe, execPath].filter(Boolean)) {
      for (let cur = dirname(seed); cur && cur !== dirname(cur); cur = dirname(cur)) {
        if (isMacAntigravityAppCandidate(cur) && !isMacDirectLauncherBundleName(cur) && !isMacHelperAppBundle(cur) && exists(cur)) return cur;
      }
    }
    for (const candidate of ['/Applications/Antigravity.app', join(home, 'Applications', 'Antigravity.app')]) {
      if (exists(candidate)) return candidate;
    }
    return '';
  }
  if (env.APPIMAGE && exists(env.APPIMAGE)) return env.APPIMAGE;
  if (agentExe) {
    const pathMod = agentExe.startsWith('/') && !agentExe.includes('\\') ? posix : { join, dirname };
    for (const name of ['antigravity-app', 'antigravity']) {
      const candidate = pathMod.join(pathMod.dirname(pathMod.dirname(pathMod.dirname(agentExe))), name);
      if (exists(candidate)) return candidate;
    }
  }
  if (execPath && /^antigravity(?:-app)?$/i.test(basename(execPath)) && exists(execPath)) {
    return execPath;
  }
  for (const candidate of [
    '/usr/share/antigravity/antigravity-app', '/opt/Antigravity/antigravity-app', '/usr/bin/antigravity-app',
    '/usr/share/antigravity/antigravity', '/opt/Antigravity/antigravity', '/usr/bin/antigravity'
  ]) {
    if (exists(candidate)) return candidate;
  }
  return '';
}

export function manualLaunchCommand({ platform = process.platform, env = process.env, home = homedir(), execPath = process.execPath, wsl, resolveWslExe = resolveWslWindowsExecutable } = {}) {
  const wslMode = typeof wsl === 'boolean' ? wsl : isWslEnvironment({ platform, env });
  const target = resolveAntigravityExecutable({ platform, env, home, execPath, wsl: wslMode, resolveWslExe });
  if (!target) return '';
  if (platform === 'win32' || wslMode) return `"${target}" ${DEBUG_FLAG}`;
  if (platform === 'darwin') return `open -n -a "${target}" --args ${DEBUG_FLAG}`;
  return `"${target}" ${DEBUG_FLAG}`;
}

export function cleanGuiEnv(env) {
  const copy = { ...env };
  for (const key of Object.keys(copy)) {
    const upper = key.toUpperCase();
    if (
      upper === 'ELECTRON_RUN_AS_NODE' ||
      upper === 'NODE_OPTIONS' ||
      upper === 'NODE_USE_ENV_PROXY' ||
      upper.startsWith('ANTIGRAVITY_SIDECAR_') ||
      upper === 'ANTIGRAVITY_LS_ADDRESS' ||
      upper === 'ANTIGRAVITY_CSRF_TOKEN' ||
      upper === 'ANTIGRAVITY_AGENTAPI_EXE' ||
      upper.startsWith('AGY_PROXY_') ||
      upper.startsWith('AGY_RELAUNCH_') ||
      // Keep the dotfiles Git-root opt-in so updates launched from the GUI still honor it.
      (upper.startsWith('AGY_UPDATE_') && upper !== 'AGY_UPDATE_ALLOW_GIT_HOME') ||
      upper.startsWith('AGY_SWITCH_') ||
      upper.startsWith('AGY_ONBOARDING_') ||
      upper === 'AGY_POWERTOOLS_VERSION'
    ) {
      delete copy[key];
    }
  }
  return copy;
}

export function resolveLaunchProxy({ dataDir, proxy } = {}) {
  let raw = proxy;
  if (raw === undefined && dataDir) {
    const saved = readJson(join(dataDir, 'settings.json'), null);
    if (saved && typeof saved === 'object') {
      raw = {
        enabled: Boolean(saved.proxyEnabled),
        url: typeof saved.proxyUrl === 'string' ? saved.proxyUrl : '',
        bypass: typeof saved.proxyBypass === 'string' ? saved.proxyBypass : '',
        forceHttp1: Boolean(saved.proxyForceHttp1)
      };
    }
  }
  const empty = {
    enabled: false,
    url: '',
    bypass: DEFAULT_PROXY_BYPASS,
    forceHttp1: false,
    specKey: '',
    chromiumServer: '',
    chromiumBypass: 'localhost;127.0.0.1;[::1]'
  };
  if (!raw || !raw.enabled || typeof raw.url !== 'string') return empty;
  const spec = proxySpecFromSettings({
    proxyEnabled: Boolean(raw.enabled),
    proxyUrl: raw.url,
    proxyBypass: typeof raw.bypass === 'string' ? raw.bypass : '',
    proxyForceHttp1: Boolean(raw.forceHttp1)
  });
  if (!spec.enabled) return empty;
  const args = chromiumProxyArgs(spec);
  const chromiumServer = (args.find(arg => arg.startsWith('--proxy-server=')) || '').slice('--proxy-server='.length);
  const chromiumBypass = (args.find(arg => arg.startsWith('--proxy-bypass-list=')) || '').slice('--proxy-bypass-list='.length);
  return {
    enabled: true,
    url: spec.url,
    bypass: spec.bypass,
    forceHttp1: spec.forceHttp1,
    specKey: spec.specKey,
    chromiumServer,
    chromiumBypass
  };
}

const SAFE_EMAIL_RE = /^[^\s@"'`\\;|$<>]{1,120}@[^\s@"'`\\;|$<>]{1,120}\.[^\s@"'`\\;|$<>]{1,63}$/;
const SAFE_ACCOUNT_ID_RE = /^[a-z0-9_-]{1,64}$/i;
const SAFE_SHORT_HASH_RE = /^[0-9a-f]{12}$/i;
const SAFE_SWITCH_ID_RE = /^[0-9a-f-]{36}$/i;
const SAFE_WSL_DISTRO_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._ -]{0,62}[A-Za-z0-9._-])?$/;

function sanitizeOnboardingSync(value) {
  if (!value || typeof value !== 'object') return null;
  const email = typeof value.email === 'string' ? value.email.trim() : '';
  if (!email || !SAFE_EMAIL_RE.test(email)) return null;
  const isGcpTos = typeof value.isGcpTos === 'boolean' ? value.isGcpTos : null;
  return { email, isGcpTos };
}

function sanitizeCredentialSwitch(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const accountId = typeof value.accountId === 'string' ? value.accountId.trim() : '';
  const expectedEmail = typeof value.expectedEmail === 'string' ? value.expectedEmail.trim() : '';
  if (!SAFE_ACCOUNT_ID_RE.test(accountId) || !SAFE_EMAIL_RE.test(expectedEmail)) return null;
  const result = { accountId, expectedEmail };
  if (value.expectedHash !== undefined && value.expectedHash !== null && value.expectedHash !== '') {
    const expectedHash = typeof value.expectedHash === 'string' ? value.expectedHash.trim() : '';
    if (!SAFE_SHORT_HASH_RE.test(expectedHash)) return null;
    result.expectedHash = expectedHash;
  }
  if (value.switchId !== undefined && value.switchId !== null && value.switchId !== '') {
    const switchId = typeof value.switchId === 'string' ? value.switchId.trim() : '';
    if (!SAFE_SWITCH_ID_RE.test(switchId)) return null;
    if (!result.expectedHash) return null;
    result.switchId = switchId;
  }
  return result;
}

function hasPendingDeferredSwitch(dataDir, now = Date.now()) {
  if (!dataDir) return false;
  let pending;
  try {
    const bytes = readFileSync(join(dataDir, 'accounts.json'));
    pending = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))?.pendingSwitch;
  } catch { return false; }
  if (!pending?.switchId || !Number.isFinite(pending.atMs) || now - pending.atMs >= 5 * 60 * 1000) return false;
  const receipt = readJson(join(dataDir, 'relaunch-ack.json'), null);
  return !(receipt?.failedSwitchId === pending.switchId || (receipt?.appliedSwitchId === pending.switchId && receipt.ok === false));
}

// app_alive finds what is left of the old instance: the processes of the first scan, matched by PID and start
// time, and whatever they started since (a closing app can still restart its sidecars). Any other main process
// is a window the user opened meanwhile, and the script stops. Without one, stray helpers are leftovers too.
function relaunchScanLines({ commands, identities, init, kind, awk = 'awk' }) {
  return [
    'old=""; scanned=""; remaining=""',
    'app_alive() {',
    '  remaining=""',
    // A failed process query cannot establish that the app has exited.
    `  commands=$(${commands}) || return 0`,
    `  identities=$(${identities}) || return 0`,
    '  if [ -z "$commands" ] || [ -z "$identities" ]; then return 0; fi',
    '  rows=$(printf "%s\\n-\\n%s\\n" "$identities" "$commands" | AGY_SCAN_APP="$target" AGY_SCAN_OLD="$old" AGY_SCAN_DONE="$scanned" ' + awk + ' -v self="$$" \'',
    `    BEGIN { ${init}; n = split(ENVIRON["AGY_SCAN_OLD"], list, "\\n"); for (i = 1; i <= n; i++) old[list[i]] = 1 }`,
    '    $0 == "-" { listing = 1; next }',
    '    !listing { pid = $1; parent[pid] = $2; sub(/^ *[0-9]+ +[0-9]+ +/, ""); start[pid] = $0; next }',
    `    { pid = $1; sub(/^ *[0-9]+ +/, ""); type = ${kind}; if (type != "" && pid != self && (pid in start)) row[pid] = pid " " type " " start[pid] }`,
    '    END {',
    '      for (pid in row) {',
    '        known = ENVIRON["AGY_SCAN_DONE"] == ""; p = pid',
    '        for (depth = 0; !known && depth < 64 && (p in parent); depth++) { if ((p in row) && (row[p] in old)) known = 1; p = parent[p] }',
    '        if (!known && row[pid] ~ /^[0-9]+ main /) { print "reopened"; exit }',
    '      }',
    '      for (pid in row) print row[pid]',
    '    }\') || return 0',
    '  if [ "$rows" = reopened ]; then stop_early writers-still-running; fi',
    '  old="$rows"; scanned=1',
    `  remaining=$(printf "%s\\n" "$rows" | ${awk} '{ print $1 }')`,
    '  [ -n "$remaining" ]',
    '}',
    'app_alive',
    'if [ -z "$scanned" ]; then stop_early process-list-unavailable; fi',
    `main_pids=$(printf "%s\\n" "$old" | ${awk} '$2 == "main" { print $1 }')`
  ];
}

export function scheduleRelaunchWithDebugPort({
  dataDir,
  home = homedir(),
  platform = process.platform,
  env = process.env,
  execPath = process.execPath,
  proxy,
  onboardingSync = null,
  appStoragePath = '',
  credentialSwitch = null,
  profileDir = '',
  clearScopePath = '',
  spawnProcess = spawn,
  pluginDir = '',
  useExplorerCmd = true,
  wsl,
  resolveWslExe = resolveWslWindowsExecutable,
  resolveWslTemp = resolveWslWindowsTemp,
  resolveWslNode = resolveWslWindowsNodeRuntime,
  toWindowsPath = wslPathToWindows
} = {}) {
  const wslMode = typeof wsl === 'boolean' ? wsl : isWslEnvironment({ platform, env });
  const target = resolveAntigravityExecutable({ platform, env, home, execPath, wsl: wslMode, resolveWslExe });
  if (!target) throw new Error('未找到 Antigravity 启动程序');
  const rememberAttempt = () => {
    if (!dataDir) return;
    const stateFile = join(dataDir, 'relaunch-state.json');
    const prev = readJson(stateFile, {});
    writeJson(stateFile, { ...prev, lastRelaunchAt: Date.now(), lastPromptLsAddress: env.ANTIGRAVITY_LS_ADDRESS || '' });
  };

  const launchProxy = resolveLaunchProxy({ dataDir, proxy });
  const cleanOnboarding = sanitizeOnboardingSync(onboardingSync);
  const cleanCredentialSwitch = sanitizeCredentialSwitch(credentialSwitch);
  const nativeWin = platform === 'win32' && !wslMode;
  const macSwitch = platform === 'darwin' && credentialSwitch != null;
  // A cold-start/proxy relaunch must not replace the receipt before the renderer verifies it.
  if ((nativeWin || platform === 'darwin') && !credentialSwitch && hasPendingDeferredSwitch(dataDir)) {
    return { scheduled: false, target, reason: 'account-switch-pending' };
  }
  if (nativeWin && credentialSwitch != null && !cleanCredentialSwitch) throw new Error('invalid-credential-switch');
  if (macSwitch && (!cleanCredentialSwitch?.switchId || !dataDir || !isAbsolute(dataDir))) throw new Error('invalid-credential-switch');
  if ((nativeWin || macSwitch) && onboardingSync != null && !cleanOnboarding) throw new Error('invalid-onboarding-sync');
  if (macSwitch && cleanOnboarding && cleanOnboarding.email.toLowerCase() !== cleanCredentialSwitch.expectedEmail.toLowerCase()) {
    throw new Error('invalid-onboarding-email');
  }
  const rawProfileDir = nativeWin || macSwitch
    ? (profileDir || (cleanCredentialSwitch ? antigravityUserDataDir({ platform, env, home, wsl: false }) : ''))
    : '';
  // Windows jobs are also constructed against POSIX fixtures in CI.
  const normalizedProfileDir = process.platform !== 'win32' && typeof rawProfileDir === 'string' && rawProfileDir.startsWith('\\')
    ? rawProfileDir.replace(/\\/g, '/')
    : rawProfileDir;
  const cleanProfileDir = rawProfileDir ? verifiedSwitchProfileDir(normalizedProfileDir) : '';
  const cleanClearScopePath = nativeWin && cleanProfileDir
    ? resolveSwitchScopePath(cleanProfileDir, clearScopePath || undefined)
    : '';
  if (nativeWin && clearScopePath && !cleanClearScopePath) throw new Error('invalid-switch-scope');
  const resolvedStoragePath = cleanOnboarding
    ? (cleanProfileDir
        ? join(cleanProfileDir, 'app_storage.json')
        : (appStoragePath || join(antigravityUserDataDir({ platform, env, home, wsl: wslMode }), 'app_storage.json')))
    : '';
  const childEnv = { ...cleanGuiEnv(env), AGY_RELAUNCH_TARGET: target };
  if (platform === 'win32' || wslMode) {
    let scriptDir = '';
    let jobWritePath = '';
    let ackWritePath = '';
    let logWritePath = '';
    let winJobPath = '';
    let winAckPath = '';
    let winLogPath = '';
    let winTemp = null;
    if (wslMode) {
      winTemp = resolveWslTemp({ env });
      if (winTemp?.wslPath && winTemp?.winPath) {
        scriptDir = winTemp.wslPath;
        mkdirSync(scriptDir, { recursive: true });
        const winDir = winTemp.winPath.replace(/[\\/]+$/, '');
        jobWritePath = join(scriptDir, 'agy-powertools-relaunch-job.json');
        ackWritePath = join(scriptDir, 'agy-powertools-relaunch-ack.json');
        logWritePath = join(scriptDir, 'agy-powertools-relaunch.log');
        winJobPath = `${winDir}\\agy-powertools-relaunch-job.json`;
        winAckPath = `${winDir}\\agy-powertools-relaunch-ack.json`;
        winLogPath = `${winDir}\\agy-powertools-relaunch.log`;
      } else {
        scriptDir = dataDir || tmpdir();
        mkdirSync(scriptDir, { recursive: true });
        jobWritePath = join(scriptDir, 'relaunch-job.json');
        ackWritePath = join(scriptDir, 'relaunch-ack.json');
        logWritePath = join(scriptDir, 'relaunch-antigravity.log');
        winJobPath = toWindowsPath(jobWritePath, { env }) || jobWritePath;
        winAckPath = toWindowsPath(ackWritePath, { env }) || ackWritePath;
        winLogPath = toWindowsPath(logWritePath, { env }) || logWritePath;
      }
    } else {
      scriptDir = resolve(dataDir || tmpdir());
      mkdirSync(scriptDir, { recursive: true });
      // The launcher, Explorer, and Node may see different aliases of .gemini.
      scriptDir = realpathSync.native(scriptDir);
      jobWritePath = join(scriptDir, 'relaunch-job.json');
      ackWritePath = join(scriptDir, 'relaunch-ack.json');
      logWritePath = join(scriptDir, 'relaunch-antigravity.log');
      winJobPath = jobWritePath;
      winAckPath = ackWritePath;
      winLogPath = logWritePath;
    }

    // Clear stale ACK and clean up any legacy PowerShell / LNK artifacts from older plugin versions
    for (const stale of [
      ackWritePath,
      join(scriptDir, 'relaunch-antigravity.ps1'),
      join(scriptDir, 'relaunch-antigravity.lnk'),
      join(scriptDir, 'relaunch-make-lnk.ps1'),
      join(scriptDir, 'relaunch-antigravity.ack'),
      join(scriptDir, 'agy-powertools-relaunch.ps1')
    ]) {
      try { if (existsSync(stale)) unlinkSync(stale); } catch {}
    }

    const nonce = randomUUID();
    const rawDistro = wslMode ? String(env?.WSL_DISTRO_NAME || '').trim() : '';
    const wslDistroArg = rawDistro && SAFE_WSL_DISTRO_RE.test(rawDistro)
      ? `--wsl-distro=${rawDistro}`
      : '';
    const startArgsArray = [
      DEBUG_FLAG,
      ...(wslDistroArg ? [wslDistroArg] : []),
      ...(launchProxy.enabled
        ? [`--proxy-server=${launchProxy.chromiumServer}`, `--proxy-bypass-list=${launchProxy.chromiumBypass}`]
        : [])
    ];
    const proxyEnv = launchProxy.enabled
      ? {
          HTTP_PROXY: launchProxy.url,
          HTTPS_PROXY: launchProxy.url,
          ALL_PROXY: launchProxy.url,
          http_proxy: launchProxy.url,
          https_proxy: launchProxy.url,
          all_proxy: launchProxy.url,
          NO_PROXY: launchProxy.bypass,
          no_proxy: launchProxy.bypass,
          AGY_POWERTOOLS_PROXY_SPEC: launchProxy.specKey,
          ...(launchProxy.forceHttp1 ? { GODEBUG: 'http2client=0' } : {})
        }
      : null;
    const winStoragePath = cleanOnboarding && resolvedStoragePath
      ? (wslMode ? (toWindowsPath(resolvedStoragePath, { env }) || resolvedStoragePath) : resolvedStoragePath)
      : '';
    const ownerUser = !wslMode ? resolveWindowsUserIdentity(env) : '';
    const job = {
      format: 1,
      nonce,
      requestedAt: Date.now(),
      target,
      args: startArgsArray,
      proxyEnabled: launchProxy.enabled,
      forceHttp1: launchProxy.forceHttp1,
      proxyEnv,
      ...(wslMode ? { wslMode: true } : {}),
      ...(ownerUser ? { ownerUser } : {}),
      onboardingSync: cleanOnboarding && winStoragePath
        ? { email: cleanOnboarding.email, isGcpTos: cleanOnboarding.isGcpTos, appStoragePath: winStoragePath }
        : null,
      ...(!wslMode && cleanCredentialSwitch ? { credentialSwitch: cleanCredentialSwitch, clearDictationToken: true } : {}),
      ...(!wslMode && cleanProfileDir ? { profileDir: cleanProfileDir } : {}),
      ...(cleanClearScopePath ? { clearScopePath: cleanClearScopePath } : {}),
      ackPath: winAckPath,
      logPath: winLogPath
    };
    atomicWriteJson(jobWritePath, job, { mode: 0o600 });
    rememberAttempt();

    const rootDir = pluginDir || dirname(dirname(fileURLToPath(import.meta.url)));
    const cmdPath = join(rootDir, 'scripts', 'relaunch-antigravity.cmd');
    const workerPath = join(rootDir, 'scripts', 'relaunch-worker.mjs');
    const standaloneWorkerPath = join(rootDir, 'lib', 'relaunch-worker.mjs');

    if (wslMode) {
      const isWinMountWorker = /^\/mnt\/[a-z]\//i.test(workerPath.replace(/\\/g, '/'));
      let winWorkerPath = '';
      const copySource = existsSync(standaloneWorkerPath) ? standaloneWorkerPath : workerPath;
      if (!isWinMountWorker && winTemp?.wslPath && winTemp?.winPath && existsSync(copySource)) {
        const copiedWorker = join(winTemp.wslPath, 'agy-powertools-relaunch-worker.mjs');
        copyFileSync(copySource, copiedWorker);
        winWorkerPath = `${winTemp.winPath.replace(/[\\/]+$/, '')}\\agy-powertools-relaunch-worker.mjs`;
      } else {
        winWorkerPath = toWindowsPath(workerPath, { env }) || workerPath;
      }
      const runtime = resolveWslNode({ env }) || { command: 'node.exe', extraEnv: {} };
      const winNodeCmd = runtime.command || 'node.exe';
      const extraKeys = Object.keys(runtime.extraEnv || {});
      const baseCleanEnv = cleanGuiEnv(env);
      const launchEnv = extraKeys.length
        ? appendWslEnv({ ...baseCleanEnv, ...runtime.extraEnv }, extraKeys)
        : baseCleanEnv;
      const child = spawnProcess(winNodeCmd, [winWorkerPath, winJobPath], {
        ...(winTemp?.wslPath ? { cwd: winTemp.wslPath } : {}),
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: launchEnv
      });
      child?.on?.('error', () => {}); // A missing process is reported by the ACK timeout.
      child?.unref?.();
      return {
        scheduled: true,
        target,
        proxyActive: launchProxy.enabled,
        jobPath: winJobPath,
        ...(jobWritePath !== winJobPath ? { localJobPath: jobWritePath } : {}),
        ackPath: ackWritePath,
        nonce,
        launchMethod: 'wsl-node-worker'
      };
    }

    const workerEnv = { ...cleanGuiEnv(env), ELECTRON_RUN_AS_NODE: '1', AGY_RELAUNCH_DETACH_SELF: '1' };
    const standardDataDir = join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
    let isStandardDataDir = false;
    try { isStandardDataDir = Boolean(dataDir) && samePath(scriptDir, realpathSync.native(standardDataDir)); } catch {}
    const safeCmdPath = path => typeof path === 'string' && !/[%"\x00-\x1f\x7f]/.test(path);
    const choices = [];
    if (useExplorerCmd !== false && isStandardDataDir && safeCmdPath(cmdPath) && existsSync(cmdPath)) {
      const explorerExe = env.SystemRoot ? join(env.SystemRoot, 'explorer.exe') : 'explorer.exe';
      // Keep the interactive Explorer escape from the host Electron Job Object for the standard layout,
      // using the static .cmd launcher without any VBScript / WScript dependency.
      choices.push(['explorer-cmd', explorerExe, [cmdPath], cleanGuiEnv(env)]);
    }
    choices.push(['node-worker', execPath, [workerPath, jobWritePath], workerEnv]);
    const startNext = () => {
      while (choices.length) {
        const [launchMethod, command, args, childEnvironment] = choices.shift();
        try {
          const child = spawnProcess(command, args, {
            detached: true, stdio: 'ignore', windowsHide: true, env: childEnvironment
          });
          // In particular, an asynchronous ENOENT must not crash the host. Explorer's
          // exit code does not say whether it handed off the job; only the ACK does.
          child?.on?.('error', () => {});
          child?.unref?.();
          return launchMethod;
        } catch {}
      }
      return '';
    };
    const launchMethod = startNext();
    return {
      scheduled: Boolean(launchMethod),
      ...(!launchMethod ? { reason: 'relaunch-worker-start-failed' } : {}),
      target,
      proxyActive: launchProxy.enabled,
      jobPath: winJobPath,
      ackPath: ackWritePath,
      nonce,
      launchMethod,
      ...(choices.length ? { retryLaunch: startNext } : {})
    };
  }

  rememberAttempt();
  const onboardingShellEnv = cleanOnboarding && resolvedStoragePath
    ? {
        AGY_ONBOARDING_STORAGE: resolvedStoragePath,
        AGY_ONBOARDING_EMAIL: cleanOnboarding.email,
        AGY_ONBOARDING_GCP_TOS: cleanOnboarding.isGcpTos === null ? '' : String(cleanOnboarding.isGcpTos),
        AGY_NODE_BIN: execPath
      }
    : {};
  const posixOnboardingLines = cleanOnboarding && resolvedStoragePath
    ? [
        'if [ -n "$AGY_ONBOARDING_STORAGE" ] && [ -n "$AGY_ONBOARDING_EMAIL" ] && [ -f "$AGY_ONBOARDING_STORAGE" ]; then ELECTRON_RUN_AS_NODE=1 "$AGY_NODE_BIN" -e "const fs=require(\'fs\'),p=process.env.AGY_ONBOARDING_STORAGE;let t=\'\',ok=false;try{const d=JSON.parse(fs.readFileSync(p,\'utf8\'));if(d&&typeof d===\'object\'&&!Array.isArray(d)){d[\'agy.onboarding.lastLoginUsername\']=process.env.AGY_ONBOARDING_EMAIL;if(process.env.AGY_ONBOARDING_GCP_TOS===\'true\'||process.env.AGY_ONBOARDING_GCP_TOS===\'false\')d[\'agy.onboarding.lastLoginIsGcpTos\']=process.env.AGY_ONBOARDING_GCP_TOS;t=p+\'.\'+process.pid+\'.\'+Math.random().toString(36).slice(2,8)+\'.agy.tmp\';fs.writeFileSync(t,JSON.stringify(d,null,2),{encoding:\'utf8\',flag:\'wx\'});fs.renameSync(t,p);ok=true;}}catch{}finally{if(t&&!ok){try{fs.unlinkSync(t);}catch{}}}" >/dev/null 2>&1 || true; fi',
        'unset AGY_ONBOARDING_STORAGE AGY_ONBOARDING_EMAIL AGY_ONBOARDING_GCP_TOS AGY_NODE_BIN'
      ]
    : [];

  const proxyShellEnv = launchProxy.enabled
    ? {
        AGY_PROXY_URL: launchProxy.url,
        AGY_PROXY_BYPASS: launchProxy.bypass,
        AGY_PROXY_SPEC: launchProxy.specKey,
        AGY_PROXY_CHROME_SERVER: launchProxy.chromiumServer,
        AGY_PROXY_CHROME_BYPASS: launchProxy.chromiumBypass,
        AGY_PROXY_FORCE_HTTP1: launchProxy.forceHttp1 ? '1' : '0'
      }
    : {};

  if (platform === 'darwin') {
    const switchEnv = {};
    if (macSwitch) {
      const root = pluginDir || dirname(dirname(fileURLToPath(import.meta.url)));
      const workerPath = join(root, 'lib', 'mac-switch-worker.mjs');
      if (!isAbsolute(workerPath) || !statSync(workerPath, { throwIfNoEntry: false })?.isFile()) throw new Error('invalid-switch-worker');
      Object.assign(switchEnv, {
        AGY_SWITCH_NODE: execPath, AGY_SWITCH_WORKER: workerPath, AGY_SWITCH_DATA_DIR: realpathSync.native(dataDir),
        AGY_SWITCH_ID: cleanCredentialSwitch.switchId, AGY_SWITCH_ACCOUNT_ID: cleanCredentialSwitch.accountId,
        AGY_SWITCH_EMAIL: cleanCredentialSwitch.expectedEmail, AGY_SWITCH_HASH: cleanCredentialSwitch.expectedHash,
        AGY_SWITCH_PROFILE_DIR: cleanProfileDir, AGY_SWITCH_CLEAR_DICTATION: '1'
      });
    }
    // app_alive stops the script when the user has already reopened the app.
    const stopIfReopened = 'app_alive || :';
    const launchLines = launchProxy.enabled
      ? [
          'p_url="$AGY_PROXY_URL"; p_bypass="$AGY_PROXY_BYPASS"; p_spec="$AGY_PROXY_SPEC"; p_chrome="$AGY_PROXY_CHROME_SERVER"; p_cbypass="$AGY_PROXY_CHROME_BYPASS"; p_h1="$AGY_PROXY_FORCE_HTTP1"',
          'unset AGY_PROXY_URL AGY_PROXY_BYPASS AGY_PROXY_SPEC AGY_PROXY_CHROME_SERVER AGY_PROXY_CHROME_BYPASS AGY_PROXY_FORCE_HTTP1',
          'export HTTP_PROXY="$p_url" HTTPS_PROXY="$p_url" ALL_PROXY="$p_url" http_proxy="$p_url" https_proxy="$p_url" all_proxy="$p_url" NO_PROXY="$p_bypass" no_proxy="$p_bypass" AGY_POWERTOOLS_PROXY_SPEC="$p_spec"',
          'if [ "$p_h1" = "1" ]; then export GODEBUG="http2client=0"; elif [ "$GODEBUG" = "http2client=0" ]; then unset GODEBUG; fi',
          'set -- --env "HTTP_PROXY=$p_url" --env "HTTPS_PROXY=$p_url" --env "ALL_PROXY=$p_url" --env "http_proxy=$p_url" --env "https_proxy=$p_url" --env "all_proxy=$p_url" --env "NO_PROXY=$p_bypass" --env "no_proxy=$p_bypass" --env "AGY_POWERTOOLS_PROXY_SPEC=$p_spec"',
          'if [ "$p_h1" = "1" ]; then set -- "$@" --env "GODEBUG=http2client=0"; fi',
          stopIfReopened,
          '/usr/bin/open -a "$target" "$@" --args --remote-debugging-port=0 "--proxy-server=$p_chrome" "--proxy-bypass-list=$p_cbypass" >/dev/null 2>&1 || /usr/bin/open -a "$target" --args --remote-debugging-port=0 "--proxy-server=$p_chrome" "--proxy-bypass-list=$p_cbypass" >/dev/null 2>&1'
        ]
      : [
          'if [ -n "$AGY_POWERTOOLS_PROXY_SPEC" ]; then unset HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy NO_PROXY no_proxy AGY_POWERTOOLS_PROXY_SPEC; if [ "$GODEBUG" = "http2client=0" ]; then unset GODEBUG; fi; fi',
          'unset AGY_PROXY_URL AGY_PROXY_BYPASS AGY_PROXY_SPEC AGY_PROXY_CHROME_SERVER AGY_PROXY_CHROME_BYPASS AGY_PROXY_FORCE_HTTP1',
          stopIfReopened,
          '/usr/bin/open -a "$target" --args --remote-debugging-port=0 >/dev/null 2>&1'
        ];
    // Signal ONLY the main Electron process via SIGTERM first (avoids macOS Automation TCC prompts from osascript)
    // so Electron flushes Cookies/LevelDB/Keychain handles and shuts down its own Helpers and language_server cleanly;
    // wait for the full .app/Contents/ process tree to drain before escalating lingering processes, then launch without -n.
    const openAppLines = ['unset AGY_RELAUNCH_TARGET', ...launchLines];
    // Nothing was written yet when a switch stops early, so record it as failed instead of leaving it pending.
    const stopEarlyLines = macSwitch ? [
      'switch_worker() { ELECTRON_RUN_AS_NODE=1 "$AGY_SWITCH_NODE" "$AGY_SWITCH_WORKER" "$1"; }',
      'stop_early() { AGY_SWITCH_FAILURE_REASON="$1" switch_worker failed; exit 1; }'
    ] : ['stop_early() { exit 1; }'];
    const afterExit = macSwitch ? [
      'open_app() (',
      'stop_early() { exit 1; }',
      'unset AGY_SWITCH_NODE AGY_SWITCH_WORKER AGY_SWITCH_DATA_DIR AGY_SWITCH_ID AGY_SWITCH_ACCOUNT_ID AGY_SWITCH_EMAIL AGY_SWITCH_HASH AGY_SWITCH_PROFILE_DIR AGY_SWITCH_CLEAR_DICTATION AGY_SWITCH_FAILURE_REASON',
      'unset AGY_ONBOARDING_STORAGE AGY_ONBOARDING_EMAIL AGY_ONBOARDING_GCP_TOS AGY_NODE_BIN',
      ...openAppLines,
      ')',
      'switch_worker restore',
      'case $? in 0) ;; 2) exit 2 ;; *) open_app; exit 1 ;; esac',
      'if ! open_app; then AGY_SWITCH_FAILURE_REASON=launch-failed switch_worker failed; exit 1; fi',
      'switch_worker launched'
    ] : [...(posixOnboardingLines.length ? [stopIfReopened, ...posixOnboardingLines] : []), ...openAppLines];
    const drainAndLaunchScript = [
      'target="$AGY_RELAUNCH_TARGET"',
      ...stopEarlyLines,
      ...relaunchScanLines({
        commands: '/bin/ps -axww -o pid=,comm=',
        identities: '/bin/ps -axww -o pid=,ppid=,lstart=',
        init: 'app = tolower(ENVIRON["AGY_SCAN_APP"] "/Contents/")',
        kind: '(index(tolower($0), app) != 1 ? "" : (index(tolower($0), app "macos/") == 1 ? "main" : "helper"))',
        awk: '/usr/bin/awk'
      }),
      'if [ -n "$main_pids" ]; then kill -TERM $main_pids >/dev/null 2>&1 || true; fi',
      'i=0; while [ $i -lt 40 ] && app_alive; do sleep 0.25; i=$((i+1)); done',
      'if app_alive && [ -n "$remaining" ]; then kill -TERM $remaining >/dev/null 2>&1 || true; i=0; while [ $i -lt 8 ] && app_alive; do sleep 0.25; i=$((i+1)); done; if app_alive && [ -n "$remaining" ]; then kill -KILL $remaining >/dev/null 2>&1 || true; i=0; while [ $i -lt 15 ] && app_alive; do sleep 0.2; i=$((i+1)); done; fi; fi',
      'sleep 1.0',
      ...afterExit
    ].join('\n');
    // Double-fork so the drain/switch/relaunch subshell is reparented to PID 1 (launchd)
    // and survives Antigravity 2.38+ killing the sidecar child process tree during shutdown.
    const script = `trap '' HUP TERM\n(\n${drainAndLaunchScript}\n) </dev/null >/dev/null 2>&1 &`;
    const child = spawnProcess(macSwitch ? '/bin/sh' : 'sh', ['-c', script], {
      detached: true, stdio: 'ignore', env: { ...childEnv, ...proxyShellEnv, ...onboardingShellEnv, ...switchEnv }
    });
    child.unref?.();
    return { scheduled: true, target, proxyActive: launchProxy.enabled };
  }

  let targetReal = target;
  try { targetReal = realpathSync(target); } catch {}
  const linuxLaunchLines = launchProxy.enabled
    ? [
        'p_url="$AGY_PROXY_URL"; p_bypass="$AGY_PROXY_BYPASS"; p_spec="$AGY_PROXY_SPEC"; p_chrome="$AGY_PROXY_CHROME_SERVER"; p_cbypass="$AGY_PROXY_CHROME_BYPASS"; p_h1="$AGY_PROXY_FORCE_HTTP1"',
        'unset AGY_PROXY_URL AGY_PROXY_BYPASS AGY_PROXY_SPEC AGY_PROXY_CHROME_SERVER AGY_PROXY_CHROME_BYPASS AGY_PROXY_FORCE_HTTP1',
        'export HTTP_PROXY="$p_url" HTTPS_PROXY="$p_url" ALL_PROXY="$p_url" http_proxy="$p_url" https_proxy="$p_url" all_proxy="$p_url" NO_PROXY="$p_bypass" no_proxy="$p_bypass" AGY_POWERTOOLS_PROXY_SPEC="$p_spec"',
        'if [ "$p_h1" = "1" ]; then export GODEBUG="http2client=0"; elif [ "$GODEBUG" = "http2client=0" ]; then unset GODEBUG; fi',
        'nohup "$target" --remote-debugging-port=0 "--proxy-server=$p_chrome" "--proxy-bypass-list=$p_cbypass" >/dev/null 2>&1 &'
      ]
    : [
        'if [ -n "$AGY_POWERTOOLS_PROXY_SPEC" ]; then unset HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy NO_PROXY no_proxy AGY_POWERTOOLS_PROXY_SPEC; if [ "$GODEBUG" = "http2client=0" ]; then unset GODEBUG; fi; fi',
        'unset AGY_PROXY_URL AGY_PROXY_BYPASS AGY_PROXY_SPEC AGY_PROXY_CHROME_SERVER AGY_PROXY_CHROME_BYPASS AGY_PROXY_FORCE_HTTP1',
        'nohup "$target" --remote-debugging-port=0 >/dev/null 2>&1 &'
      ];
  const script = [
    "trap '' HUP TERM",
    'target="$AGY_RELAUNCH_TARGET"',
    'stop_early() { exit 1; }',
    ...relaunchScanLines({
      commands: 'ps -eo pid=,args=',
      // Parent PID and start time in clock ticks; the lstart column of ps can shift by a second between calls.
      identities: 'cat /proc/[0-9]*/stat 2>/dev/null | awk \'{ pid = $1; sub(/^.*[)] /, ""); print pid, $2, $20 }\'',
      init: 'app = ENVIRON["AGY_SCAN_APP"]; real = ENVIRON["AGY_RELAUNCH_REAL"]',
      kind: '(!($0 == app || index($0, app " ") == 1 || (real != "" && ($0 == real || index($0, real " ") == 1))) ? "" : (index($0, " --type=") == 0 && index($0, " --import=") == 0 ? "main" : "helper"))'
    }),
    'if [ -z "$main_pids" ]; then main_pids="$remaining"; fi',
    'if [ -n "$main_pids" ]; then kill -TERM $main_pids >/dev/null 2>&1 || true; fi',
    'i=0; while [ $i -lt 25 ] && app_alive; do sleep 0.3; i=$((i+1)); done',
    'if app_alive && [ -n "$remaining" ]; then kill -TERM $remaining >/dev/null 2>&1 || true; sleep 0.8; if app_alive && [ -n "$remaining" ]; then kill -KILL $remaining >/dev/null 2>&1 || true; i=0; while [ $i -lt 15 ] && app_alive; do sleep 0.2; i=$((i+1)); done; fi; fi',
    'sleep 0.6',
    'app_alive || :',
    ...posixOnboardingLines,
    'unset AGY_RELAUNCH_TARGET AGY_RELAUNCH_REAL',
    ...linuxLaunchLines
  ].join('\n');
  const child = spawnProcess('sh', ['-c', script], { detached: true, stdio: 'ignore', env: { ...childEnv, AGY_RELAUNCH_REAL: targetReal, ...proxyShellEnv, ...onboardingShellEnv } });
  child.unref?.();
  return { scheduled: true, target, proxyActive: launchProxy.enabled };
}

export function shouldPromptPostUpdate({
  dataDir,
  installDir,
  env = process.env,
  now = Date.now()
} = {}) {
  if (!env.ANTIGRAVITY_LS_ADDRESS || env.ELECTRON_OZONE_PLATFORM_HINT === 'headless' || env.AGY_POWERTOOLS_NO_PROMPT === '1') {
    return { prompt: false, reason: 'non-interactive' };
  }
  if (installDir) {
    try {
      const mtimeMs = statSync(join(installDir, '.agy-install.json')).mtimeMs;
      if (Number.isFinite(mtimeMs) && now - mtimeMs > -5000 && now - mtimeMs < FRESH_INSTALL_GRACE_MS) {
        return { prompt: false, reason: 'fresh-install' };
      }
    } catch {}
  }
  if (dataDir) {
    const state = readJson(join(dataDir, 'relaunch-state.json'), {});
    if (state.lastPromptLsAddress && state.lastPromptLsAddress === env.ANTIGRAVITY_LS_ADDRESS) {
      return { prompt: false, reason: 'already-prompted-session' };
    }
    if ((state.lastPromptAt && now - state.lastPromptAt < PROMPT_COOLDOWN_MS) ||
        (state.lastRelaunchAt && now - state.lastRelaunchAt < PROMPT_COOLDOWN_MS)) {
      return { prompt: false, reason: 'cooldown' };
    }
  }
  return { prompt: true, reason: 'ready' };
}

export function maybePromptPostUpdateRelaunch({
  dataDir,
  installDir,
  language = 'zh-CN',
  platform = process.platform,
  env = process.env,
  home = homedir(),
  now = Date.now(),
  relaunch = scheduleRelaunchWithDebugPort
} = {}) {
  const decision = shouldPromptPostUpdate({ dataDir, installDir, env, now });
  if (!decision.prompt) return { prompted: false, reason: decision.reason };
  const target = resolveAntigravityExecutable({ platform, env, home });
  if (!target) return { prompted: false, reason: 'executable-not-found' };

  if (dataDir) {
    const stateFile = join(dataDir, 'relaunch-state.json');
    const prev = readJson(stateFile, {});
    writeJson(stateFile, { ...prev, lastPromptAt: now, lastPromptLsAddress: env.ANTIGRAVITY_LS_ADDRESS });
  }

  const entries = getLocalePack(language);
  const text = (zh,en) => language === 'zh-CN' ? zh : language === 'zh-TW' ? toZhTw(zh) : entries?.uiEntries[en] || entries?.entries[en] || en;
  const message = [text('Powertools 这次没有随 Antigravity 一起加载，常见于刚升级完，或从其他快捷方式打开。请重启以启用 Powertools 插件。','Powertools did not load with Antigravity this time. This usually happens right after an update or when Antigravity is opened from another shortcut. Restart to enable Powertools?'),
    text('是否现在立即重启客户端？（当前会话记录会自动保留）','Your open conversations will be preserved.')].join('\n\n');

  const wslMode = isWslEnvironment({ platform, env });
  if (platform === 'win32' || wslMode) {
    const promptEnv = wslMode
      ? appendWslEnv({ ...env, AGY_PROMPT_TEXT: message }, ['AGY_PROMPT_TEXT'])
      : { ...env, AGY_PROMPT_TEXT: message };
    const psCommand = wslMode
      ? resolveWslWindowsSystemExe('powershell.exe', { env })
      : 'powershell.exe';
    const child = spawn(psCommand, [
      '-NoProfile', '-NonInteractive', '-Command',
      `$ws = New-Object -ComObject WScript.Shell; $ans = $ws.Popup($env:AGY_PROMPT_TEXT, 0, 'Agy Powertools', 65 + 4096); if ($ans -eq 1) { exit 10 } else { exit 0 }`
    ], { windowsHide: true, stdio: 'ignore', env: promptEnv });
    child.on('exit', code => {
      if (code === 10) {
        try { relaunch({ dataDir, home, platform, env }); } catch {}
      }
    });
    child.unref?.();
    return { prompted: true };
  }

  if (platform === 'darwin') {
    const btnLater = text('稍后','Later');
    const btnNow = text('立即重启','Restart Now');
    const script = `display dialog ${JSON.stringify(message)} with title "Agy Powertools" buttons {${JSON.stringify(btnLater)}, ${JSON.stringify(btnNow)}} default button ${JSON.stringify(btnNow)}`;
    const child = spawn('osascript', ['-e', script], { stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    child.stdout?.on('data', chunk => { out += chunk; });
    child.on('exit', code => {
      if (code === 0 && out.includes(btnNow)) {
        try { relaunch({ dataDir, home, platform, env }); } catch {}
      }
    });
    child.unref?.();
    return { prompted: true };
  }

  return { prompted: false, reason: 'unsupported-dialog-platform' };
}

const AUTO_RELAUNCH_COOLDOWN_MS = 120 * 1000;
const AUTO_RELAUNCH_MAX_CONSECUTIVE = 2;
export const PROXY_CIRCUIT_TTL_MS = 30 * 60 * 1000;
const RELAUNCH_BLOCKED_TTL_MS = 24 * 60 * 60 * 1000;

function readRelaunchAck(ackPath, nonce) {
  if (!ackPath || !nonce) return null;
  const ack = readJson(ackPath, null);
  return ack?.nonce === nonce && ['ready', 'restored', 'launched', 'failed'].includes(ack.state) ? ack : null;
}

function removeCurrentRelaunchJob({ localJobPath, jobPath, nonce }) {
  const path = localJobPath || jobPath;
  try { if (path && nonce && readJson(path, null)?.nonce === nonce) unlinkSync(path); } catch {}
}

export async function waitForRelaunchAck({ ackPath, nonce, timeoutMs = 6000, pollIntervalMs = 80 } = {}) {
  if (!ackPath || !nonce) return null;
  const deadline = Date.now() + Math.max(0, Number(timeoutMs) || 0);
  const step = Math.max(10, Number(pollIntervalMs) || 80);
  while (true) {
    const ack = readRelaunchAck(ackPath, nonce);
    if (ack) return ack;
    const remaining = deadline - Date.now();
    if (remaining <= 0) return null;
    await new Promise(resolvePromise => setTimeout(resolvePromise, Math.min(step, remaining)));
  }
}

export function recordRelaunchBlocked({ dataDir, now = Date.now(), reason = 'relaunch-blocked' } = {}) {
  if (!dataDir) return;
  const stateFile = join(dataDir, 'relaunch-state.json');
  const prev = readJson(stateFile, {});
  writeJson(stateFile, { ...prev, lastRelaunchAt: 0, lastRelaunchBlockedAt: now, lastRelaunchBlockedReason: reason });
}

export async function verifyRelaunchStarted(
  scheduleResult,
  { dataDir, timeoutMs = 6000, pollIntervalMs = 80, waitForAck = waitForRelaunchAck, now = Date.now() } = {}
) {
  if (!scheduleResult?.scheduled) {
    if (scheduleResult) removeCurrentRelaunchJob(scheduleResult);
    return {
      ...(scheduleResult || {}),
      scheduled: false,
      confirmed: false,
      manualRestartRequired: true,
      reason: scheduleResult?.reason || 'relaunch-failed'
    };
  }
  const { retryLaunch, ...result } = scheduleResult;
  if (!result.ackPath || !result.nonce) {
    return { ...result, scheduled: true, confirmed: true, manualRestartRequired: false };
  }
  let ack;
  while (true) {
    // Each transport tries the SAME job. Workers claim that nonce before issuing an ACK.
    ack = await waitForAck({ ackPath: result.ackPath, nonce: result.nonce, timeoutMs, pollIntervalMs });
    if (ack?.nonce !== result.nonce) ack = readRelaunchAck(result.ackPath, result.nonce);
    if (ack) break;
    const method = retryLaunch?.();
    if (!method) break;
    result.launchMethod = method;
  }
  if (ack) {
    if (ack.state === 'failed' || ack.ok === false || ack.restoreFailed === true) {
      removeCurrentRelaunchJob(result);
      if (dataDir) {
        const stateFile = join(dataDir, 'relaunch-state.json');
        const prev = readJson(stateFile, null);
        if (prev && typeof prev === 'object') writeJson(stateFile, { ...prev, lastRelaunchAt: 0 });
      }
      return {
        ...result,
        scheduled: false,
        confirmed: false,
        manualRestartRequired: true,
        reason: ack.reason || 'relaunch-failed',
        appliedSwitchId: ack.appliedSwitchId,
        restoreFailed: ack.restoreFailed === true,
        workerPid: ack.pid || null
      };
    }
    return { ...result, scheduled: true, confirmed: true, manualRestartRequired: false, workerPid: ack.pid || null };
  }
  removeCurrentRelaunchJob(result);
  if (dataDir) recordRelaunchBlocked({ dataDir, now, reason: 'relaunch-blocked' });
  return { ...result, scheduled: false, confirmed: false, manualRestartRequired: true, reason: 'relaunch-blocked' };
}

export function recordDebugPortReady({ dataDir, preserveBlocked = false } = {}) {
  if (!dataDir) return;
  const stateFile = join(dataDir, 'relaunch-state.json');
  const prev = readJson(stateFile, null);
  if (!prev) return;
  const hasPendingProxyCircuit = (prev.consecutiveProxyAutoRelaunches || 0) > 0;
  const shouldClearProxyTs = !hasPendingProxyCircuit && Boolean(prev.lastProxyAutoRelaunchAt);
  const hasBlockedToClear = !preserveBlocked && Boolean(prev.lastRelaunchBlockedAt || prev.lastRelaunchBlockedReason);
  if (!prev.consecutiveAutoRelaunches && !prev.lastRelaunchAt && !prev.lastAutoRelaunchAt && !shouldClearProxyTs && !hasBlockedToClear) return;
  writeJson(stateFile, {
    ...prev,
    consecutiveAutoRelaunches: 0,
    lastRelaunchAt: 0,
    lastAutoRelaunchAt: 0,
    ...(hasPendingProxyCircuit ? {} : { lastProxyAutoRelaunchAt: 0 }),
    ...(preserveBlocked ? {} : { lastRelaunchBlockedAt: 0, lastRelaunchBlockedReason: '' })
  });
}

export function recordProxyReady({ dataDir } = {}) {
  if (!dataDir) return;
  const stateFile = join(dataDir, 'relaunch-state.json');
  const prev = readJson(stateFile, null);
  if (!prev) return;
  if (!prev.consecutiveProxyAutoRelaunches && !prev.lastRelaunchAt && !prev.lastProxyAutoRelaunchAt && !prev.proxyCircuitOpenedAt && !prev.lastAutoRelaunchAt && !prev.lastRelaunchBlockedAt) return;
  writeJson(stateFile, {
    ...prev,
    consecutiveProxyAutoRelaunches: 0,
    lastRelaunchAt: 0,
    lastProxyAutoRelaunchAt: 0,
    proxyCircuitOpenedAt: 0,
    lastAutoRelaunchAt: 0,
    lastRelaunchBlockedAt: 0,
    lastRelaunchBlockedReason: ''
  });
}

export function resetProxyAutoRelaunchCircuit(dataDir) {
  const dir = typeof dataDir === 'string' ? dataDir : dataDir?.dataDir;
  if (!dir) return;
  const stateFile = join(dir, 'relaunch-state.json');
  const prev = readJson(stateFile, null);
  if (!prev || typeof prev !== 'object') return;
  if (
    !prev.consecutiveProxyAutoRelaunches &&
    !prev.lastProxyAutoRelaunchAt &&
    !prev.proxyCircuitOpenedAt &&
    !prev.lastRelaunchBlockedAt &&
    !prev.lastRelaunchBlockedReason
  ) {
    return;
  }
  writeJson(stateFile, {
    ...prev,
    consecutiveProxyAutoRelaunches: 0,
    lastProxyAutoRelaunchAt: 0,
    proxyCircuitOpenedAt: 0,
    lastRelaunchBlockedAt: 0,
    lastRelaunchBlockedReason: ''
  });
}

export function inspectProxyAutoRelaunchState(dataDir, now = Date.now()) {
  const dir = typeof dataDir === 'string' ? dataDir : dataDir?.dataDir;
  const nowMs = typeof dataDir === 'object' && dataDir !== null && typeof dataDir.now === 'number' ? dataDir.now : now;
  const state = dir ? readJson(join(dir, 'relaunch-state.json'), {}) : {};
  const rawFailures = Number(state?.consecutiveProxyAutoRelaunches) || 0;
  const blockedAt = Number(state?.lastRelaunchBlockedAt) || 0;
  const blockedRemaining = blockedAt && (nowMs - blockedAt) < RELAUNCH_BLOCKED_TTL_MS
    ? Math.max(0, RELAUNCH_BLOCKED_TTL_MS - (nowMs - blockedAt))
    : 0;
  const blocked = blockedRemaining > 0;
  const circuitTs = Number(state?.proxyCircuitOpenedAt) || Number(state?.lastProxyAutoRelaunchAt) || 0;
  const circuitRemaining = rawFailures >= AUTO_RELAUNCH_MAX_CONSECUTIVE && circuitTs && (nowMs - circuitTs) < PROXY_CIRCUIT_TTL_MS
    ? Math.max(0, PROXY_CIRCUIT_TTL_MS - (nowMs - circuitTs))
    : 0;
  const circuitOpen = circuitRemaining > 0;
  const consecutiveFailures = rawFailures >= AUTO_RELAUNCH_MAX_CONSECUTIVE && !circuitOpen ? 0 : rawFailures;
  const retryAfterMs = Math.max(blockedRemaining, circuitRemaining);
  return {
    circuitOpen,
    blocked,
    consecutiveFailures,
    retryAfterMs
  };
}

export function shouldAutoRelaunchProxy({
  dataDir,
  platform = process.platform,
  env = process.env,
  enabled = true,
  proxyEnabled = false,
  proxyUrl = '',
  runtimeProxyReason = '',
  runtimeProxyManaged = undefined,
  managedByPowertools = undefined,
  now = Date.now()
} = {}) {
  if (!enabled || !proxyEnabled || !String(proxyUrl || '').trim()) return { relaunch: false, reason: 'disabled' };
  const effectiveManaged = runtimeProxyManaged !== undefined ? runtimeProxyManaged : managedByPowertools;
  const needsApply = runtimeProxyReason === 'not-applied'
    || (runtimeProxyReason === 'config-changed' && effectiveManaged === false);
  if (!needsApply) return { relaunch: false, reason: runtimeProxyReason || 'already-applied' };
  if ((platform === 'win32' || platform === 'darwin') && hasPendingDeferredSwitch(dataDir, now)) return { relaunch: false, reason: 'account-switch-pending' };
  if (isRemoteSshEnvironment({ platform, env })) return { relaunch: false, reason: 'ssh-remote' };
  if (!env.ANTIGRAVITY_LS_ADDRESS || env.ELECTRON_OZONE_PLATFORM_HINT === 'headless' || env.AGY_POWERTOOLS_NO_PROMPT === '1') {
    return { relaunch: false, reason: 'non-interactive' };
  }
  if (dataDir) {
    const state = readJson(join(dataDir, 'relaunch-state.json'), {});
    if (state.lastRelaunchBlockedAt && (now - state.lastRelaunchBlockedAt) < RELAUNCH_BLOCKED_TTL_MS) {
      return { relaunch: false, reason: 'relaunch-blocked' };
    }
    if ((state.lastProxyAutoRelaunchLsAddress && state.lastProxyAutoRelaunchLsAddress === env.ANTIGRAVITY_LS_ADDRESS) ||
        (state.lastAutoRelaunchLsAddress && state.lastAutoRelaunchLsAddress === env.ANTIGRAVITY_LS_ADDRESS)) {
      return { relaunch: false, reason: 'already-attempted-session' };
    }
    if ((state.lastProxyAutoRelaunchAt && now - state.lastProxyAutoRelaunchAt < AUTO_RELAUNCH_COOLDOWN_MS) ||
        (state.lastAutoRelaunchAt && now - state.lastAutoRelaunchAt < AUTO_RELAUNCH_COOLDOWN_MS) ||
        (state.lastRelaunchAt && now - state.lastRelaunchAt < AUTO_RELAUNCH_COOLDOWN_MS)) {
      return { relaunch: false, reason: 'cooldown' };
    }
    if ((state.consecutiveProxyAutoRelaunches || 0) >= AUTO_RELAUNCH_MAX_CONSECUTIVE) {
      const circuitTs = Number(state.proxyCircuitOpenedAt) || Number(state.lastProxyAutoRelaunchAt) || 0;
      const decayed = !circuitTs || (now - circuitTs) >= PROXY_CIRCUIT_TTL_MS;
      if (!decayed) {
        return { relaunch: false, reason: 'circuit-open' };
      }
    }
  }
  return { relaunch: true, reason: 'ready' };
}

export async function maybeAutoRelaunchProxy({
  dataDir,
  home = homedir(),
  platform = process.platform,
  env = process.env,
  enabled = true,
  proxyEnabled = false,
  proxyUrl = '',
  runtimeProxyReason = '',
  runtimeProxyManaged = undefined,
  managedByPowertools = undefined,
  now = Date.now(),
  checkPort,
  relaunch = scheduleRelaunchWithDebugPort,
  verifyAck = true,
  ackTimeoutMs = 6000,
  waitForAck = waitForRelaunchAck
} = {}) {
  const effectiveManaged = runtimeProxyManaged !== undefined ? runtimeProxyManaged : managedByPowertools;
  const decision = shouldAutoRelaunchProxy({ dataDir, platform, env, enabled, proxyEnabled, proxyUrl, runtimeProxyReason, runtimeProxyManaged: effectiveManaged, now });
  if (!decision.relaunch) return { relaunched: false, reason: decision.reason };
  const target = resolveAntigravityExecutable({ platform, env, home });
  if (!target) return { relaunched: false, reason: 'executable-not-found' };
  if (typeof checkPort === 'function') {
    let portRes = null;
    try { portRes = await checkPort(proxyUrl, 900); } catch { portRes = { ok: false }; }
    if (!portRes?.ok) return { relaunched: false, reason: 'proxy-unreachable', error: portRes?.error || '' };
    // Re-check persisted relaunch state after awaiting checkPort so a concurrent cold-start path
    // (e.g. macOS missing-debug-port relaunch) cannot trigger a second competing relaunch.
    const postCheck = shouldAutoRelaunchProxy({ dataDir, platform, env, enabled, proxyEnabled, proxyUrl, runtimeProxyReason, runtimeProxyManaged: effectiveManaged, now });
    if (!postCheck.relaunch) return { relaunched: false, reason: postCheck.reason };
  }
  if (dataDir) {
    const stateFile = join(dataDir, 'relaunch-state.json');
    const prev = readJson(stateFile, {});
    const prevCount = prev.consecutiveProxyAutoRelaunches || 0;
    const prevCircuitTs = Number(prev.proxyCircuitOpenedAt) || Number(prev.lastProxyAutoRelaunchAt) || 0;
    const wasDecayed = prevCount >= AUTO_RELAUNCH_MAX_CONSECUTIVE && (!prevCircuitTs || (now - prevCircuitTs) >= PROXY_CIRCUIT_TTL_MS);
    const nextCount = wasDecayed ? 1 : prevCount + 1;
    writeJson(stateFile, {
      ...prev,
      lastProxyAutoRelaunchAt: now,
      lastProxyAutoRelaunchLsAddress: env.ANTIGRAVITY_LS_ADDRESS,
      consecutiveProxyAutoRelaunches: nextCount,
      proxyCircuitOpenedAt: nextCount >= AUTO_RELAUNCH_MAX_CONSECUTIVE ? now : 0
    });
  }
  try {
    const res = await relaunch({ dataDir, home, platform, env });
    if (verifyAck && res?.scheduled && res?.ackPath && res?.nonce) {
      const verified = await verifyRelaunchStarted(res, { dataDir, timeoutMs: ackTimeoutMs, waitForAck, now });
      if (!verified.confirmed) {
        return { relaunched: false, target, manualRestartRequired: true, reason: verified.reason || 'relaunch-blocked' };
      }
      return { relaunched: true, target, reason: 'scheduled', workerPid: verified.workerPid || null };
    }
    return { relaunched: Boolean(res?.scheduled), target, reason: res?.reason || 'scheduled' };
  } catch (error) {
    return { relaunched: false, reason: 'launch-failed', error: error.message };
  }
}

export function shouldAutoRelaunchMac({
  dataDir,
  platform = process.platform,
  env = process.env,
  enabled = true,
  macAutoRelaunch = true,
  now = Date.now()
} = {}) {
  if (platform !== 'darwin') return { relaunch: false, reason: 'not-darwin' };
  if (!enabled || !macAutoRelaunch) return { relaunch: false, reason: 'disabled' };
  if (hasPendingDeferredSwitch(dataDir, now)) return { relaunch: false, reason: 'account-switch-pending' };
  if (!env.ANTIGRAVITY_LS_ADDRESS || env.ELECTRON_OZONE_PLATFORM_HINT === 'headless' || env.AGY_POWERTOOLS_NO_PROMPT === '1') {
    return { relaunch: false, reason: 'non-interactive' };
  }
  if (dataDir) {
    const state = readJson(join(dataDir, 'relaunch-state.json'), {});
    if ((state.lastAutoRelaunchLsAddress && state.lastAutoRelaunchLsAddress === env.ANTIGRAVITY_LS_ADDRESS) ||
        (state.lastProxyAutoRelaunchLsAddress && state.lastProxyAutoRelaunchLsAddress === env.ANTIGRAVITY_LS_ADDRESS)) {
      return { relaunch: false, reason: 'already-attempted-session' };
    }
    if ((state.lastAutoRelaunchAt && now - state.lastAutoRelaunchAt < AUTO_RELAUNCH_COOLDOWN_MS) ||
        (state.lastProxyAutoRelaunchAt && now - state.lastProxyAutoRelaunchAt < AUTO_RELAUNCH_COOLDOWN_MS) ||
        (state.lastRelaunchAt && now - state.lastRelaunchAt < AUTO_RELAUNCH_COOLDOWN_MS)) {
      return { relaunch: false, reason: 'cooldown' };
    }
    if ((state.consecutiveAutoRelaunches || 0) >= AUTO_RELAUNCH_MAX_CONSECUTIVE) {
      return { relaunch: false, reason: 'circuit-open' };
    }
  }
  return { relaunch: true, reason: 'ready' };
}

export function maybeAutoRelaunchMac({
  dataDir,
  home = homedir(),
  platform = process.platform,
  env = process.env,
  enabled = true,
  macAutoRelaunch = true,
  now = Date.now(),
  relaunch = scheduleRelaunchWithDebugPort
} = {}) {
  const decision = shouldAutoRelaunchMac({ dataDir, platform, env, enabled, macAutoRelaunch, now });
  if (!decision.relaunch) return { relaunched: false, reason: decision.reason };
  const target = resolveAntigravityExecutable({ platform, env, home });
  if (!target) return { relaunched: false, reason: 'executable-not-found' };
  if (dataDir) {
    const stateFile = join(dataDir, 'relaunch-state.json');
    const prev = readJson(stateFile, {});
    writeJson(stateFile, {
      ...prev,
      lastAutoRelaunchAt: now,
      lastAutoRelaunchLsAddress: env.ANTIGRAVITY_LS_ADDRESS,
      consecutiveAutoRelaunches: (prev.consecutiveAutoRelaunches || 0) + 1
    });
  }
  try {
    const res = relaunch({ dataDir, home, platform, env });
    return { relaunched: Boolean(res?.scheduled), target, reason: 'scheduled' };
  } catch (error) {
    return { relaunched: false, reason: 'launch-failed', error: error.message };
  }
}

export function createColdStartRelaunchCoordinator({
  dataDir,
  home = homedir(),
  platform = process.platform,
  env = process.env,
  now = () => Date.now(),
  checkPort,
  relaunch = scheduleRelaunchWithDebugPort
} = {}) {
  let relaunchScheduled = false;
  let proxyProbeInFlight = false;
  let deferredMacOpts = null;
  const currentNow = () => (typeof now === 'function' ? now() : now);

  const attemptMac = ({ enabled = true, macAutoRelaunch = true } = {}) => {
    if (relaunchScheduled) return { relaunched: false, reason: 'already-attempted-session' };
    if (proxyProbeInFlight) {
      deferredMacOpts = { enabled, macAutoRelaunch };
      return { relaunched: false, reason: 'deferred-for-proxy-probe' };
    }
    const res = maybeAutoRelaunchMac({
      dataDir,
      home,
      platform,
      env,
      enabled,
      macAutoRelaunch,
      now: currentNow(),
      relaunch
    });
    if (res?.relaunched) relaunchScheduled = true;
    return res;
  };

  const attemptProxy = async ({
    enabled = true,
    proxyEnabled = false,
    proxyUrl = '',
    runtimeProxyReason = '',
    runtimeProxyManaged = undefined,
    managedByPowertools = undefined
  } = {}) => {
    if (relaunchScheduled) return { relaunched: false, reason: 'already-attempted-session' };
    if (proxyProbeInFlight) return { relaunched: false, reason: 'probe-in-flight' };
    proxyProbeInFlight = true;
    const effectiveManaged = runtimeProxyManaged !== undefined ? runtimeProxyManaged : managedByPowertools;
    let res = null;
    try {
      res = await maybeAutoRelaunchProxy({
        dataDir,
        home,
        platform,
        env,
        enabled,
        proxyEnabled,
        proxyUrl,
        runtimeProxyReason,
        runtimeProxyManaged: effectiveManaged,
        now: currentNow(),
        checkPort,
        relaunch: opts => {
          if (relaunchScheduled) return { scheduled: false, reason: 'already-attempted-session' };
          const r = relaunch(opts);
          if (r?.scheduled) relaunchScheduled = true;
          return r;
        }
      });
      if (res?.relaunched) {
        relaunchScheduled = true;
        deferredMacOpts = null;
      }
      return res;
    } finally {
      proxyProbeInFlight = false;
      if (!relaunchScheduled && deferredMacOpts) {
        const pending = deferredMacOpts;
        deferredMacOpts = null;
        try { attemptMac(pending); } catch {}
      }
    }
  };

  return {
    attemptProxy,
    attemptMac,
    isScheduled: () => relaunchScheduled,
    isProxyProbeInFlight: () => proxyProbeInFlight
  };
}

const WINDOWS_RUNNABLE_EXTENSIONS = new Set([
  '.exe', '.com', '.bat', '.cmd', '.ps1', '.psm1', '.psd1',
  '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh', '.hta',
  '.msi', '.msp', '.scr', '.pif', '.reg', '.msc', '.cpl', '.lnk', '.url', '.jar'
]);

export function isWindowsRunnableFile(filePath) {
  const withoutDrive = String(filePath || '').replace(/^(?:\\\\\?\\)?[a-z]:/i, '');
  if (withoutDrive.includes(':')) return true; // Refuse NTFS alternate data streams.
  return WINDOWS_RUNNABLE_EXTENSIONS.has(win32.extname(withoutDrive.replace(/[. ]+$/, '')).toLowerCase());
}

function isNonGlobalIpv4(host) {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b, c, d] = m.slice(1).map(Number);
  if ([a, b, c, d].some(n => n < 0 || n > 255)) return false;
  if (a === 10 || a === 127) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 169 && b === 254) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isNonGlobalIp(address) {
  const addr = String(address || '').trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const ver = isIP(addr);
  if (ver === 4) return isNonGlobalIpv4(addr);
  if (ver === 6) {
    if (addr === '::1') return true;
    const mapped = addr.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (mapped) return isNonGlobalIpv4(mapped[1]);
    return /^f[cd][0-9a-f]{2}:/.test(addr) || /^fe[89ab][0-9a-f]:/.test(addr);
  }
  return false;
}

function isLoopbackOrKernelHost(hostname, platform) {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost')) return true;
  if (platform === 'win32' && host === 'wsl$') return true;
  return false;
}

const COLON_LINE_SUFFIX_RE = /(?::|%3a)(\d+)(?:(?::|%3a)(\d+))?(?:-(\d+)(?:(?::|%3a)(\d+))?)?$/i;
const HASH_LINE_ANCHOR_RE = /^(?:L(\d+)(?:(?:C|:)(\d+))?(?:-L?\d+(?:(?:C|:)\d+)?)?|(\d+)(?:-\d+)?)$/i;
const TRAILING_HASH_LINE_ANCHOR_RE = /(?:#|%23)(?:L(\d+)(?:(?:C|:|%3a)(\d+))?(?:-L?\d+(?:(?:C|:|%3a)\d+)?)?|(\d+)(?:-\d+)?)$/i;

function splitTrailingColonLineSuffix(uriWithoutFragment) {
  const queryIdx = uriWithoutFragment.indexOf('?');
  const pathPart = queryIdx >= 0 ? uriWithoutFragment.slice(0, queryIdx) : uriWithoutFragment;
  const queryPart = queryIdx >= 0 ? uriWithoutFragment.slice(queryIdx) : '';
  const slashIdx = Math.max(pathPart.lastIndexOf('/'), pathPart.lastIndexOf('\\'));
  const dirPart = slashIdx >= 0 ? pathPart.slice(0, slashIdx + 1) : '';
  const basePart = slashIdx >= 0 ? pathPart.slice(slashIdx + 1) : pathPart;
  const match = basePart.match(COLON_LINE_SUFFIX_RE);
  if (!match || match.index <= 0) {
    return { uri: uriWithoutFragment, line: null, column: null };
  }
  const line = Number(match[1]);
  const col = match[2] !== undefined ? Number(match[2]) : null;
  const endLine = match[3] !== undefined ? Number(match[3]) : null;
  const endCol = match[4] !== undefined ? Number(match[4]) : null;
  if (!(Number.isInteger(line) && line > 0)) {
    return { uri: uriWithoutFragment, line: null, column: null };
  }
  if (col !== null && !(Number.isInteger(col) && col > 0)) {
    return { uri: uriWithoutFragment, line: null, column: null };
  }
  if (endLine !== null && !(Number.isInteger(endLine) && endLine > 0)) {
    return { uri: uriWithoutFragment, line: null, column: null };
  }
  if (endCol !== null && !(Number.isInteger(endCol) && endCol > 0)) {
    return { uri: uriWithoutFragment, line: null, column: null };
  }
  const strippedBase = basePart.slice(0, match.index);
  return {
    uri: `${dirPart}${strippedBase}${queryPart}`,
    line,
    column: col
  };
}

function parseHashLineMatch(match) {
  if (!match) return { line: null, column: null };
  const line = Number(match[1] || match[3]);
  const col = match[2] ? Number(match[2]) : null;
  return {
    line: Number.isInteger(line) && line > 0 ? line : null,
    column: Number.isInteger(col) && col > 0 ? col : null
  };
}

function normalizeFileUriHash(uri) {
  let s = String(uri || '').trim();
  // RFC 8089 Appendix E.3.2: normalize 4-slash UNC URIs (file:////host/share/...) to file://host/share/...
  s = s.replace(/^file:\/\/\/\/([^/\\]+)/i, 'file://$1');
  s = s.replace(/^file:\/\/\/(?:\\\\|%5c%5c)([^/\\]+)/i, 'file://$1');
  let hashAnchor = { line: null, column: null };
  const hashIdx = s.indexOf('#');
  if (hashIdx >= 0) {
    const before = s.slice(0, hashIdx);
    const rawFrag = s.slice(hashIdx + 1);
    const decodedFragSep = rawFrag.replace(/%2f/gi, '/').replace(/%5c/gi, '/');
    let decodedForAnchor = rawFrag;
    try { decodedForAnchor = decodeURIComponent(rawFrag); } catch { /* Keep raw fragment. */ }
    const directLineMatch = decodedFragSep.match(HASH_LINE_ANCHOR_RE) || decodedForAnchor.match(HASH_LINE_ANCHOR_RE);
    const beforeWithoutColon = splitTrailingColonLineSuffix(before).uri;
    const isDocHeading = /\.(?:md|markdown|html?|rst|adoc|pdf)$/i.test(beforeWithoutColon) && /^[^/\\#?.]+$/.test(decodedFragSep);
    if (directLineMatch) {
      hashAnchor = parseHashLineMatch(directLineMatch);
      s = before;
    } else if (isDocHeading) {
      s = before;
    } else {
      let tail = decodedFragSep;
      const trailingLineMatch = tail.match(TRAILING_HASH_LINE_ANCHOR_RE);
      if (trailingLineMatch) {
        hashAnchor = parseHashLineMatch(trailingLineMatch);
        tail = tail.slice(0, trailingLineMatch.index);
      } else {
        tail = tail.replace(/(\.(?:md|markdown|html?|rst|adoc|pdf)(?:(?::|%3a)\d+(?:(?::|%3a)\d+)?(?:-\d+(?:(?::|%3a)\d+)?)?)?)(?:#|%23)[^/\\#?.]+$/i, '$1');
      }
      s = `${before}%23${tail.replaceAll('#', '%23')}`;
    }
  }
  return { uriWithoutHash: s, hashAnchor };
}

function normalizeFileUri(uri, { stripColonLine = true } = {}) {
  const { uriWithoutHash, hashAnchor } = normalizeFileUriHash(uri);
  return stripColonLine && hashAnchor.line === null
    ? splitTrailingColonLineSuffix(uriWithoutHash).uri
    : uriWithoutHash;
}

export function parseFileUriAnchor(uri) {
  const { uriWithoutHash, hashAnchor } = normalizeFileUriHash(uri);
  if (hashAnchor.line !== null) return hashAnchor;
  const colon = splitTrailingColonLineSuffix(uriWithoutHash);
  return { line: colon.line, column: colon.column };
}

function normalizeWslFileUri(uri, platform) {
  if (platform === 'win32') return uri;
  const s = String(uri || '').trim();
  const m = s.match(/^file:\/\/(?:wsl\.localhost|wsl\$)\/[^/\\]+(\/.*)$/i);
  return m ? `file://${m[1]}` : uri;
}

function parseFileUri(uri, platform = process.platform, { stripColonLine = true } = {}) {
  if (typeof uri !== 'string' || !uri.trim()) throw new Error('文件路径无效');
  let parsed;
  try {
    parsed = new URL(normalizeFileUri(normalizeWslFileUri(uri, platform), { stripColonLine }));
  } catch {
    throw new Error('文件路径格式无效');
  }
  if (parsed.protocol !== 'file:') throw new Error('仅支持本地文件链接');
  parsed.hash = '';
  parsed.search = '';
  return { parsed, hostname: parsed.hostname || '' };
}

function toPlatformFilePath(parsed, platform) {
  const hasWindowsDriveOrHost = Boolean(parsed.hostname) || /^\/[a-zA-Z](?::|%3[aA])(?:\/|$)/.test(parsed.pathname);
  if (hasWindowsDriveOrHost && (platform === 'win32' || process.platform === 'win32')) {
    return fileURLToPath(parsed, { windows: true });
  }
  return fileURLToPath(parsed, { windows: false });
}

export function resolveLocalFilePath(uri, { platform = process.platform, stripColonLine = true } = {}) {
  const { parsed, hostname } = parseFileUri(uri, platform, { stripColonLine });
  if (isLoopbackOrKernelHost(hostname, platform)) return toPlatformFilePath(parsed, platform);
  if (platform === 'win32' && isNonGlobalIp(hostname)) return toPlatformFilePath(parsed, platform);
  throw new Error('仅支持本机或局域网文件路径');
}

export async function resolveVerifiedLocalFilePath(
  uri,
  { platform = process.platform, lookup = dnsLookup, timeoutMs = 2000, stripColonLine = true } = {}
) {
  const { parsed, hostname } = parseFileUri(uri, platform, { stripColonLine });
  if (isLoopbackOrKernelHost(hostname, platform)) return toPlatformFilePath(parsed, platform);
  if (platform !== 'win32') throw new Error('仅支持本机或局域网文件路径');
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (isIP(host)) {
    if (isNonGlobalIp(host)) return toPlatformFilePath(parsed, platform);
    throw new Error('仅支持本机或局域网文件路径');
  }
  let timer;
  let records;
  try {
    const query = Promise.resolve(lookup(host, { all: true }));
    records = await (timeoutMs > 0
      ? Promise.race([
          query,
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('局域网主机解析超时')), timeoutMs);
          })
        ])
      : query);
  } catch {
    throw new Error('无法解析局域网主机路径');
  } finally {
    clearTimeout(timer);
  }
  const list = Array.isArray(records) ? records : (records ? [records] : []);
  if (!list.length || !list.every(entry => isNonGlobalIp(typeof entry === 'string' ? entry : entry?.address))) {
    throw new Error('仅支持本机或局域网文件路径');
  }
  return toPlatformFilePath(parsed, platform);
}

async function resolveExistingLocalFile(uri, { platform = process.platform, lookup = dnsLookup, exists = existsSync } = {}) {
  const { uriWithoutHash, hashAnchor } = normalizeFileUriHash(normalizeWslFileUri(uri, platform));
  const colon = hashAnchor.line === null
    ? splitTrailingColonLineSuffix(uriWithoutHash)
    : { uri: uriWithoutHash, line: null, column: null };
  if (platform !== 'win32' && colon.line !== null) {
    const rawPath = await resolveVerifiedLocalFilePath(uri, { platform, lookup, stripColonLine: false });
    if (exists(rawPath)) {
      return { filePath: rawPath, anchor: hashAnchor };
    }
  }
  const filePath = await resolveVerifiedLocalFilePath(uri, { platform, lookup, stripColonLine: true });
  if (!exists(filePath)) throw new Error('文件或文件夹不存在');
  const anchor = hashAnchor.line !== null ? hashAnchor : { line: colon.line, column: colon.column };
  return { filePath, anchor };
}

export async function openLocalFile(
  uri,
  { action = 'open', platform = process.platform, env = process.env, spawnProcess = spawn, exists = existsSync, stat = statSync, lookup = dnsLookup, runSpawn = spawnSync, readProcMounts } = {}
) {
  if (action !== 'open' && action !== 'reveal') throw new Error('不支持的文件操作');
  const { filePath } = await resolveExistingLocalFile(uri, { platform, lookup, exists });
  let isDir = false;
  try { isDir = Boolean(stat(filePath)?.isDirectory?.()); } catch { /* Best effort. */ }
  if (action === 'open' && platform === 'win32' && !isDir && isWindowsRunnableFile(filePath)) {
    throw new Error('该文件类型在 Windows 下可能直接执行，已拦截；请使用“打开所在文件夹”或“复制路径”');
  }

  let command;
  let args;
  const spawnOptions = { detached: true, stdio: 'ignore', env: cleanGuiEnv(env) };
  if (action === 'reveal' && isWslEnvironment({ platform, env })) {
    const winPath = wslPathToWindows(filePath, { env, runSpawn, readProcMounts });
    if (!winPath) throw new Error('无法转换 WSL 文件路径，请检查 wslpath 是否可用');
    // Only launch Explorer from a Windows system mount, never a PATH override.
    command = resolveWslWindowsSystemExe('explorer.exe', { env: {}, exists, readProcMounts });
    if (!command.startsWith('/')) throw new Error('找不到 Windows 资源管理器 explorer.exe，请检查 WSL 驱动器挂载');
    // Explorer splits an unquoted path at "," and "=", and WSL only quotes arguments with ASCII whitespace.
    // Windows ignores a trailing space, so adding one gets such a path quoted.
    const explorerPath = path => /[,=]/.test(path) && !/[ \t"]/.test(path) ? `${path} ` : path;
    if (isDir || /^[a-z]:\\$/i.test(winPath)) args = [explorerPath(winPath)];
    // The switch must stay outside those quotes, or Explorer opens Documents instead.
    else if (/^[a-z]:\\/i.test(winPath)) args = ['/select,', explorerPath(winPath)];
    // Selecting a file on a \\wsl.localhost path is unreliable, so only open its folder.
    else args = [explorerPath(win32.dirname(winPath))];
    try {
      const child = spawnProcess(command, args, spawnOptions);
      await once(child, 'spawn');
      child.unref();
    } catch (error) {
      throw new Error(`无法启动 Windows 资源管理器，请检查 WSL 互操作是否启用: ${error.message}`);
    }
    return { ok: true, path: filePath };
  }
  if (platform === 'win32') {
    command = 'explorer.exe';
    const normalized = /^[a-zA-Z]:[\\/]/.test(filePath) ? filePath.replace(/\//g, '\\') : filePath;
    if (action === 'reveal') {
      if (/^[a-zA-Z]:\\?$/.test(normalized)) {
        args = [normalized.endsWith('\\') ? normalized : `${normalized}\\`];
      } else {
        const clean = normalized.replace(/\\+$/, '').replace(/"/g, '');
        args = [`/select,"${clean}"`];
        spawnOptions.windowsVerbatimArguments = true;
      }
    } else {
      args = [normalized];
    }
  } else if (platform === 'darwin') {
    command = 'open';
    args = action === 'reveal' ? ['-R', filePath] : [filePath];
  } else {
    command = 'xdg-open';
    args = [action === 'reveal' ? (isDir ? filePath : dirname(filePath)) : filePath];
  }

  const child = spawnProcess(command, args, spawnOptions);
  child?.unref?.();
  return { ok: true, path: filePath };
}

const WIN_CMD_UNSAFE_RE = /[\r\n"&|<>^%!]/;

function firstExisting(paths, exists) {
  for (const p of paths) {
    if (p && exists(p)) return p;
  }
  return '';
}

function findInPath(cliNames, { platform, env, exists, winExeName = '' }) {
  const pathSep = platform === 'win32' ? ';' : ':';
  const rawPath = String(env?.PATH || env?.Path || '');
  const pathDirs = rawPath.split(pathSep).map(s => s.trim()).filter(Boolean);
  let cmdFallback = '';
  for (const dir of pathDirs) {
    for (const cli of cliNames) {
      if (platform === 'win32') {
        const exePath = join(dir, `${cli}.exe`);
        if (exists(exePath)) return exePath;
        const cmdPath = firstExisting([join(dir, `${cli}.cmd`), join(dir, `${cli}.bat`)], exists);
        if (cmdPath) {
          const parentExe = winExeName
            ? firstExisting([join(dir, '..', winExeName), join(dir, '..', '..', '..', winExeName)], exists)
            : '';
          if (parentExe) return parentExe;
          if (!cmdFallback) cmdFallback = cmdPath;
        }
      } else {
        const p = join(dir, cli);
        if (exists(p)) return p;
      }
    }
  }
  return cmdFallback;
}

function scanWinVisualStudio(env, exists, readdir) {
  const bases = [env.PROGRAMFILES, env['PROGRAMFILES(X86)']].filter(Boolean).map(p => join(p, 'Microsoft Visual Studio'));
  for (const base of bases) {
    if (!exists(base)) continue;
    let years = [];
    try { years = readdir(base).sort().reverse(); } catch { continue; }
    for (const yr of years) {
      const yrDir = join(base, yr);
      let editions = [];
      try { editions = readdir(yrDir); } catch { continue; }
      for (const ed of editions) {
        const devenv = join(yrDir, ed, 'Common7', 'IDE', 'devenv.exe');
        if (exists(devenv)) return devenv;
      }
    }
  }
  return '';
}

function scanWinJetBrains(env, exists, readdir) {
  const specs = [
    ['idea', 'IntelliJ IDEA', 'idea64.exe', /intellij\s*idea/i],
    ['pycharm', 'PyCharm', 'pycharm64.exe', /pycharm/i],
    ['webstorm', 'WebStorm', 'webstorm64.exe', /webstorm/i],
    ['goland', 'GoLand', 'goland64.exe', /goland/i],
    ['rider', 'Rider', 'rider64.exe', /rider/i],
    ['clion', 'CLion', 'clion64.exe', /clion/i],
    ['phpstorm', 'PhpStorm', 'phpstorm64.exe', /phpstorm/i],
    ['datagrip', 'DataGrip', 'datagrip64.exe', /datagrip/i]
  ];
  const roots = [
    env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs'),
    env.PROGRAMFILES && join(env.PROGRAMFILES, 'JetBrains')
  ].filter(Boolean);
  const found = [];
  const seen = new Set();
  for (const root of roots) {
    if (!exists(root)) continue;
    let entries = [];
    try { entries = readdir(root); } catch { continue; }
    for (const entry of entries) {
      for (const [id, label, exe, re] of specs) {
        if (seen.has(id) || !re.test(entry)) continue;
        const bin = join(root, entry, 'bin', exe);
        if (exists(bin)) {
          seen.add(id);
          found.push({ id, label, kind: 'editor', icon: 'jetbrains', style: 'jetbrains', command: bin });
        }
      }
    }
  }
  return found;
}

function scanMacApplications(home, exists, readdir) {
  const dirs = ['/Applications', join(home, 'Applications')];
  const catalog = [
    { id: 'vscode', label: 'VS Code', icon: 'vscode', kind: 'editor', re: /^Visual Studio Code\.app$/i, cli: 'Contents/Resources/app/bin/code', style: 'vscode' },
    { id: 'vscode-insiders', label: 'VS Code Insiders', icon: 'vscode', kind: 'editor', re: /^Visual Studio Code - Insiders\.app$/i, cli: 'Contents/Resources/app/bin/code', style: 'vscode' },
    { id: 'cursor', label: 'Cursor', icon: 'cursor', kind: 'editor', re: /^Cursor\.app$/i, cli: 'Contents/Resources/app/bin/cursor', style: 'vscode' },
    { id: 'windsurf', label: 'Windsurf', icon: 'windsurf', kind: 'editor', re: /^Windsurf\.app$/i, cli: 'Contents/Resources/app/bin/windsurf', style: 'vscode' },
    { id: 'trae', label: 'Trae', icon: 'editor', kind: 'editor', re: /^Trae\.app$/i, cli: 'Contents/Resources/app/bin/marscode', style: 'vscode' },
    { id: 'zed', label: 'Zed', icon: 'zed', kind: 'editor', re: /^Zed\.app$/i, cli: 'Contents/MacOS/cli', style: 'zed' },
    { id: 'antigravity', label: 'Antigravity', icon: 'antigravity', kind: 'editor', re: /^Antigravity\.app$/i, cli: 'Contents/Resources/app/bin/antigravity', style: 'vscode' },
    { id: 'xcode', label: 'Xcode', icon: 'editor', kind: 'editor', re: /^Xcode\.app$/i, cli: '', style: 'mac-app' },
    { id: 'sublime', label: 'Sublime Text', icon: 'sublime', kind: 'editor', re: /^Sublime Text\.app$/i, cli: 'Contents/SharedSupport/bin/subl', style: 'sublime' },
    { id: 'idea', label: 'IntelliJ IDEA', icon: 'jetbrains', kind: 'editor', re: /^IntelliJ IDEA.*\.app$/i, cli: 'Contents/MacOS/idea', style: 'jetbrains' },
    { id: 'pycharm', label: 'PyCharm', icon: 'jetbrains', kind: 'editor', re: /^PyCharm.*\.app$/i, cli: 'Contents/MacOS/pycharm', style: 'jetbrains' },
    { id: 'webstorm', label: 'WebStorm', icon: 'jetbrains', kind: 'editor', re: /^WebStorm.*\.app$/i, cli: 'Contents/MacOS/webstorm', style: 'jetbrains' },
    { id: 'goland', label: 'GoLand', icon: 'jetbrains', kind: 'editor', re: /^GoLand.*\.app$/i, cli: 'Contents/MacOS/goland', style: 'jetbrains' },
    { id: 'rider', label: 'Rider', icon: 'jetbrains', kind: 'editor', re: /^Rider.*\.app$/i, cli: 'Contents/MacOS/rider', style: 'jetbrains' },
    { id: 'clion', label: 'CLion', icon: 'jetbrains', kind: 'editor', re: /^CLion.*\.app$/i, cli: 'Contents/MacOS/clion', style: 'jetbrains' },
    { id: 'android-studio', label: 'Android Studio', icon: 'jetbrains', kind: 'editor', re: /^Android Studio.*\.app$/i, cli: 'Contents/MacOS/studio', style: 'jetbrains' },
    { id: 'iterm', label: 'iTerm', icon: 'terminal', kind: 'terminal', re: /^iTerm\.app$/i, cli: '', style: 'terminal-mac' },
    { id: 'ghostty', label: 'Ghostty', icon: 'terminal', kind: 'terminal', re: /^Ghostty\.app$/i, cli: '', style: 'terminal-mac' },
    { id: 'warp', label: 'Warp', icon: 'terminal', kind: 'terminal', re: /^Warp\.app$/i, cli: '', style: 'terminal-mac' },
    { id: 'wezterm', label: 'WezTerm', icon: 'terminal', kind: 'terminal', re: /^WezTerm\.app$/i, cli: '', style: 'terminal-mac' },
    { id: 'kitty', label: 'Kitty', icon: 'terminal', kind: 'terminal', re: /^kitty\.app$/i, cli: '', style: 'terminal-mac' },
    { id: 'alacritty', label: 'Alacritty', icon: 'terminal', kind: 'terminal', re: /^Alacritty\.app$/i, cli: '', style: 'terminal-mac' }
  ];
  const found = new Map();
  for (const dir of dirs) {
    if (!exists(dir)) continue;
    let items = [];
    try { items = readdir(dir); } catch { continue; }
    for (const item of items) {
      for (const spec of catalog) {
        if (found.has(spec.id) || !spec.re.test(item)) continue;
        const appPath = join(dir, item);
        const cliPath = spec.cli ? join(appPath, spec.cli) : '';
        const hasCli = Boolean(cliPath && exists(cliPath));
        found.set(spec.id, {
          id: spec.id,
          label: spec.label,
          kind: spec.kind,
          icon: spec.icon,
          style: hasCli ? spec.style : (spec.kind === 'terminal' ? 'terminal-mac' : 'mac-app'),
          command: hasCli ? cliPath : appPath
        });
      }
    }
  }
  const ordered = catalog.map(c => found.get(c.id)).filter(Boolean);
  const sysTerminal = '/System/Applications/Utilities/Terminal.app';
  if (exists(sysTerminal)) {
    ordered.push({ id: 'terminal', label: 'Terminal', kind: 'terminal', icon: 'terminal', style: 'terminal-mac', command: sysTerminal });
  }
  return ordered;
}

export function discoverOpenWithApps({
  platform = process.platform,
  env = process.env,
  home = homedir(),
  exists = existsSync,
  readdir = readdirSync
} = {}) {
  const editors = [];
  const terminals = [];
  const seen = new Set();
  const push = (list, item) => {
    if (!item || !item.id || seen.has(item.id)) return;
    seen.add(item.id);
    list.push(item);
  };

  if (platform === 'win32') {
    const e = env || {};
    const winEditors = [
      { id: 'vscode', label: 'VS Code', icon: 'vscode', style: 'vscode', winExeName: 'Code.exe', cliNames: ['code'], paths: [e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Programs', 'Microsoft VS Code', 'Code.exe'), e.PROGRAMFILES && join(e.PROGRAMFILES, 'Microsoft VS Code', 'Code.exe')] },
      { id: 'vscode-insiders', label: 'VS Code Insiders', icon: 'vscode', style: 'vscode', winExeName: 'Code - Insiders.exe', cliNames: ['code-insiders'], paths: [e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Programs', 'Microsoft VS Code Insiders', 'Code - Insiders.exe'), e.PROGRAMFILES && join(e.PROGRAMFILES, 'Microsoft VS Code Insiders', 'Code - Insiders.exe')] },
      { id: 'cursor', label: 'Cursor', icon: 'cursor', style: 'vscode', winExeName: 'Cursor.exe', cliNames: ['cursor'], paths: [e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Programs', 'cursor', 'Cursor.exe'), e.PROGRAMFILES && join(e.PROGRAMFILES, 'cursor', 'Cursor.exe')] },
      { id: 'windsurf', label: 'Windsurf', icon: 'windsurf', style: 'vscode', winExeName: 'Windsurf.exe', cliNames: ['windsurf'], paths: [e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Programs', 'Windsurf', 'Windsurf.exe'), e.PROGRAMFILES && join(e.PROGRAMFILES, 'Windsurf', 'Windsurf.exe')] },
      { id: 'trae', label: 'Trae', icon: 'editor', style: 'vscode', winExeName: 'Trae.exe', cliNames: ['trae'], paths: [e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Programs', 'Trae', 'Trae.exe'), e.PROGRAMFILES && join(e.PROGRAMFILES, 'Trae', 'Trae.exe')] },
      { id: 'zed', label: 'Zed', icon: 'zed', style: 'zed', winExeName: 'Zed.exe', cliNames: ['zed'], paths: [e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Programs', 'Zed', 'Zed.exe'), e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Programs', 'Zed', 'bin', 'zed.exe')] },
      { id: 'antigravity', label: 'Antigravity', icon: 'antigravity', style: 'vscode', winExeName: 'Antigravity.exe', cliNames: ['antigravity'], paths: [e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Programs', 'Antigravity', 'Antigravity.exe'), e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Programs', 'antigravity', 'Antigravity.exe'), e.PROGRAMFILES && join(e.PROGRAMFILES, 'Antigravity', 'Antigravity.exe')] },
      { id: 'sublime', label: 'Sublime Text', icon: 'sublime', style: 'sublime', winExeName: 'sublime_text.exe', cliNames: ['subl'], paths: [e.PROGRAMFILES && join(e.PROGRAMFILES, 'Sublime Text', 'sublime_text.exe'), e.PROGRAMFILES && join(e.PROGRAMFILES, 'Sublime Text 3', 'sublime_text.exe')] },
      { id: 'notepadpp', label: 'Notepad++', icon: 'editor', style: 'notepadpp', winExeName: 'notepad++.exe', cliNames: ['notepad++'], paths: [e.PROGRAMFILES && join(e.PROGRAMFILES, 'Notepad++', 'notepad++.exe'), e['PROGRAMFILES(X86)'] && join(e['PROGRAMFILES(X86)'], 'Notepad++', 'notepad++.exe')] }
    ];
    for (const spec of winEditors) {
      const cmd = firstExisting(spec.paths, exists) || findInPath(spec.cliNames, { platform, env: e, exists, winExeName: spec.winExeName });
      if (cmd) push(editors, { id: spec.id, label: spec.label, kind: 'editor', icon: spec.icon, style: spec.style, command: cmd });
    }
    const vsCmd = scanWinVisualStudio(e, exists, readdir);
    if (vsCmd) push(editors, { id: 'visualstudio', label: 'Visual Studio', kind: 'editor', icon: 'visualstudio', style: 'vs', command: vsCmd });
    for (const jb of scanWinJetBrains(e, exists, readdir)) push(editors, jb);

    const winAppsDir = e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Microsoft', 'WindowsApps');
    let wtCmd = firstExisting([winAppsDir && join(winAppsDir, 'wt.exe')], exists) || findInPath(['wt'], { platform, env: e, exists });
    if (!wtCmd && winAppsDir) {
      try {
        if (readdir(winAppsDir).some(n => String(n).toLowerCase() === 'wt.exe')) wtCmd = join(winAppsDir, 'wt.exe');
      } catch { /* WindowsApps may not be readable. */ }
    }
    if (wtCmd) push(terminals, { id: 'terminal', label: 'Terminal', kind: 'terminal', icon: 'terminal', style: 'terminal-wt', command: wtCmd });
    const gitBash = firstExisting([
      e.PROGRAMFILES && join(e.PROGRAMFILES, 'Git', 'git-bash.exe'),
      e['PROGRAMFILES(X86)'] && join(e['PROGRAMFILES(X86)'], 'Git', 'git-bash.exe'),
      e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Programs', 'Git', 'git-bash.exe')
    ], exists);
    if (gitBash) push(terminals, { id: 'git-bash', label: 'Git Bash', kind: 'terminal', icon: 'gitbash', style: 'terminal-gitbash', command: gitBash });
    const wslCmd = firstExisting([join(e.SystemRoot || 'C:\\Windows', 'System32', 'wsl.exe')], exists);
    if (wslCmd) push(terminals, { id: 'wsl', label: 'WSL', kind: 'terminal', icon: 'wsl', style: 'terminal-wsl', command: wslCmd });
  } else if (platform === 'darwin') {
    for (const item of scanMacApplications(home, exists, readdir)) {
      push(item.kind === 'terminal' ? terminals : editors, item);
    }
  } else {
    const linuxEditors = [
      { id: 'vscode', label: 'VS Code', icon: 'vscode', style: 'vscode', cliNames: ['code'], paths: [join(home, '.local', 'bin', 'code'), '/usr/bin/code', '/usr/local/bin/code', '/snap/bin/code'] },
      { id: 'vscode-insiders', label: 'VS Code Insiders', icon: 'vscode', style: 'vscode', cliNames: ['code-insiders'], paths: ['/usr/bin/code-insiders', '/snap/bin/code-insiders'] },
      { id: 'cursor', label: 'Cursor', icon: 'cursor', style: 'vscode', cliNames: ['cursor'], paths: [join(home, '.local', 'bin', 'cursor'), '/usr/local/bin/cursor', '/usr/bin/cursor'] },
      { id: 'windsurf', label: 'Windsurf', icon: 'windsurf', style: 'vscode', cliNames: ['windsurf'], paths: [join(home, '.local', 'bin', 'windsurf'), '/usr/local/bin/windsurf', '/usr/bin/windsurf'] },
      { id: 'trae', label: 'Trae', icon: 'editor', style: 'vscode', cliNames: ['trae'], paths: [join(home, '.local', 'bin', 'trae'), '/usr/local/bin/trae', '/usr/bin/trae'] },
      { id: 'zed', label: 'Zed', icon: 'zed', style: 'zed', cliNames: ['zed', 'zeditor'], paths: [join(home, '.local', 'bin', 'zed'), '/usr/local/bin/zed', '/usr/bin/zed', '/usr/bin/zeditor'] },
      { id: 'antigravity', label: 'Antigravity', icon: 'antigravity', style: 'vscode', cliNames: ['antigravity-app', 'antigravity'], paths: ['/usr/bin/antigravity-app', '/usr/local/bin/antigravity-app', '/usr/bin/antigravity', '/usr/local/bin/antigravity'] },
      { id: 'sublime', label: 'Sublime Text', icon: 'sublime', style: 'sublime', cliNames: ['subl'], paths: ['/usr/bin/subl', '/usr/local/bin/subl', '/snap/bin/subl'] },
      { id: 'idea', label: 'IntelliJ IDEA', icon: 'jetbrains', style: 'jetbrains', cliNames: ['idea'], paths: [join(home, '.local', 'bin', 'idea'), '/usr/local/bin/idea'] },
      { id: 'pycharm', label: 'PyCharm', icon: 'jetbrains', style: 'jetbrains', cliNames: ['pycharm'], paths: [join(home, '.local', 'bin', 'pycharm'), '/usr/local/bin/pycharm'] },
      { id: 'webstorm', label: 'WebStorm', icon: 'jetbrains', style: 'jetbrains', cliNames: ['webstorm'], paths: [join(home, '.local', 'bin', 'webstorm'), '/usr/local/bin/webstorm'] },
      { id: 'goland', label: 'GoLand', icon: 'jetbrains', style: 'jetbrains', cliNames: ['goland'], paths: [join(home, '.local', 'bin', 'goland'), '/usr/local/bin/goland'] }
    ];
    for (const spec of linuxEditors) {
      const cmd = firstExisting(spec.paths, exists) || findInPath(spec.cliNames, { platform, env, exists });
      if (cmd) push(editors, { id: spec.id, label: spec.label, kind: 'editor', icon: spec.icon, style: spec.style, command: cmd });
    }
    const linuxTerminals = [
      { id: 'ghostty', label: 'Ghostty', cliNames: ['ghostty'] },
      { id: 'wezterm', label: 'WezTerm', cliNames: ['wezterm'] },
      { id: 'kitty', label: 'Kitty', cliNames: ['kitty'] },
      { id: 'alacritty', label: 'Alacritty', cliNames: ['alacritty'] },
      { id: 'gnome-terminal', label: 'Terminal', cliNames: ['gnome-terminal', 'konsole', 'xfce4-terminal', 'x-terminal-emulator'] }
    ];
    for (const spec of linuxTerminals) {
      const cmd = findInPath(spec.cliNames, { platform, env, exists });
      if (cmd) push(terminals, { id: spec.id, label: spec.label, kind: 'terminal', icon: 'terminal', style: 'terminal-linux', command: cmd });
    }
  }

  const systemItems = [
    { id: 'default', label: 'Default app', kind: 'system', icon: 'default', style: 'default', command: '' },
    { id: 'explorer', label: platform === 'darwin' ? 'Finder' : platform === 'win32' ? 'File Explorer' : 'File Manager', kind: 'system', icon: 'explorer', style: 'explorer', command: '' }
  ];

  return [...editors, ...systemItems, ...terminals];
}

export async function openFileWithApp(
  uri,
  appId,
  {
    line = null,
    column = null,
    platform = process.platform,
    env = process.env,
    home = homedir(),
    spawnProcess = spawn,
    exists = existsSync,
    readdir = readdirSync,
    stat = statSync,
    lookup = dnsLookup
  } = {}
) {
  const id = String(appId || '').trim();
  if (!id || id === 'default') {
    const res = await openLocalFile(uri, { action: 'open', platform, env, spawnProcess, exists, stat, lookup });
    return { ...res, appId: 'default', label: 'Default app' };
  }
  if (id === 'explorer') {
    const res = await openLocalFile(uri, { action: 'reveal', platform, env, spawnProcess, exists, stat, lookup });
    return { ...res, appId: 'explorer', label: platform === 'darwin' ? 'Finder' : platform === 'win32' ? 'File Explorer' : 'File Manager' };
  }

  const apps = discoverOpenWithApps({ platform, env, home, exists, readdir });
  const app = apps.find(a => a.id === id);
  if (!app || !app.command) throw new Error('未在本机检测到所选应用');

  const { filePath, anchor } = await resolveExistingLocalFile(uri, { platform, lookup, exists });
  const targetLine = Number.isInteger(Number(line)) && Number(line) > 0 ? Number(line) : anchor.line;
  const targetCol = Number.isInteger(Number(column)) && Number(column) > 0 ? Number(column) : anchor.column;
  let isDir = false;
  try { isDir = Boolean(stat(filePath)?.isDirectory?.()); } catch { /* Best effort. */ }
  const targetDir = isDir ? filePath : dirname(filePath);

  let command = app.command;
  let args = [filePath];
  const spawnOptions = { detached: true, stdio: 'ignore', windowsHide: false, env: cleanGuiEnv(env) };

  if (app.style === 'vscode') {
    args = isDir ? [filePath] : (targetLine ? ['-g', `${filePath}:${targetLine}:${targetCol || 1}`] : [filePath]);
  } else if (app.style === 'zed' || app.style === 'sublime') {
    args = isDir ? [filePath] : [targetLine ? `${filePath}:${targetLine}${targetCol ? `:${targetCol}` : ''}` : filePath];
  } else if (app.style === 'notepadpp') {
    args = isDir ? [filePath] : [...(targetLine ? [`-n${targetLine}`, ...(targetCol ? [`-c${targetCol}`] : [])] : []), filePath];
  } else if (app.style === 'jetbrains') {
    args = isDir ? [filePath] : [...(targetLine ? ['--line', String(targetLine), ...(targetCol ? ['--column', String(targetCol)] : [])] : []), filePath];
  } else if (app.style === 'vs') {
    args = isDir ? [filePath] : ['/Edit', filePath];
  } else if (app.style === 'mac-app') {
    command = 'open';
    args = ['-a', app.command, filePath];
  } else if (app.style === 'terminal-wt') {
    args = ['-d', targetDir];
  } else if (app.style === 'terminal-gitbash') {
    args = [`--cd=${targetDir}`];
  } else if (app.style === 'terminal-wsl') {
    args = ['--cd', targetDir];
  } else if (app.style === 'terminal-mac') {
    command = 'open';
    args = ['-a', app.command, targetDir];
  } else if (app.style === 'terminal-linux') {
    spawnOptions.cwd = targetDir;
    args = [];
  }

  if (platform === 'win32' && /\.(?:cmd|bat)$/i.test(command)) {
    if (WIN_CMD_UNSAFE_RE.test(command) || args.some(a => WIN_CMD_UNSAFE_RE.test(a))) {
      throw new Error('当前文件路径包含 Windows 批处理敏感字符，已拦截 .cmd 启动；请使用可执行程序或“打开所在文件夹”');
    }
    const commandLine = [command, ...args].map(arg => `"${arg}"`).join(' ');
    args = ['/d', '/s', '/c', `"${commandLine}"`];
    command = env?.ComSpec || 'cmd.exe';
    spawnOptions.windowsVerbatimArguments = true;
  }

  const child = spawnProcess(command, args, spawnOptions);
  child?.on?.('error', () => {});
  child?.unref?.();
  return { ok: true, path: filePath, appId: app.id, label: app.label, line: targetLine, column: targetCol };
}

function runProcessAsync(spawnProcess, command, args, options = {}, { input, timeoutMs = 8000, captureStdout = false, maxStdoutBytes = 256 * 1024 } = {}) {
  return new Promise(resolvePromise => {
    let settled = false;
    const stdoutChunks = [];
    let stdoutBytes = 0;
    let truncated = false;
    let stderr = '';
    let timer;
    const decodeStdout = () => (captureStdout && stdoutChunks.length ? Buffer.concat(stdoutChunks).toString('utf8') : '');
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({ ...result, stdout: decodeStdout(), truncated });
    };
    let child;
    try {
      child = spawnProcess(command, args, {
        ...options,
        stdio: [input != null ? 'pipe' : 'ignore', captureStdout ? 'pipe' : 'ignore', 'pipe']
      });
    } catch (error) {
      return finish({ status: -1, error, stderr: '' });
    }
    timer = setTimeout(() => {
      try { child?.kill?.(); } catch { /* Best effort. */ }
      finish({ status: -1, error: new Error('操作超时'), stderr });
    }, timeoutMs);
    if (captureStdout) {
      child?.stdout?.on?.('data', chunk => {
        if (truncated) return;
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        const remaining = maxStdoutBytes - stdoutBytes;
        if (remaining <= 0) {
          truncated = true;
          return;
        }
        if (buf.length > remaining) {
          stdoutChunks.push(buf.subarray(0, remaining));
          stdoutBytes += remaining;
          truncated = true;
        } else {
          stdoutChunks.push(buf);
          stdoutBytes += buf.length;
        }
      });
    }
    child?.stderr?.on?.('data', chunk => {
      if (stderr.length < 2048) stderr += String(chunk);
    });
    child?.on?.('error', error => finish({ status: -1, error, stderr }));
    child?.on?.('close', code => finish({ status: code, error: null, stderr }));
    if (input != null && child?.stdin) {
      child.stdin.on?.('error', () => {});
      child.stdin.end(input);
    }
  });
}

export async function copyLocalFile(
  uri,
  { platform = process.platform, spawnProcess = spawn, exists = existsSync, env = process.env, timeoutMs = 8000, lookup = dnsLookup } = {}
) {
  const { filePath } = await resolveExistingLocalFile(uri, { platform, lookup, exists });

  let result;
  if (platform === 'win32') {
    result = await runProcessAsync(
      spawnProcess,
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', 'Set-Clipboard -LiteralPath $env:AGY_CLIPBOARD_PATH'],
      { windowsHide: true, env: { ...env, AGY_CLIPBOARD_PATH: filePath } },
      { timeoutMs }
    );
  } else if (platform === 'darwin') {
    // JXA exposes zero-argument Objective-C selectors through property access.
    const script = `function run(argv) {
      ObjC.import('AppKit');
      const pasteboard = $.NSPasteboard.generalPasteboard;
      const fileUrl = $.NSURL.fileURLWithPath(argv[0]);
      pasteboard.clearContents;
      if (!pasteboard.writeObjects($.NSArray.arrayWithObject(fileUrl))) {
        throw new Error('Could not write the file to the pasteboard');
      }
    }`;
    result = await runProcessAsync(
      spawnProcess,
      'osascript',
      ['-l', 'JavaScript', '-e', script, '--', filePath],
      { env },
      { timeoutMs }
    );
  } else {
    const fileUri = `${pathToFileURL(filePath).href}\n`;
    result = await runProcessAsync(
      spawnProcess,
      'wl-copy',
      ['--type', 'text/uri-list'],
      { env },
      { input: fileUri, timeoutMs }
    );
    if (result.error || result.status !== 0) {
      result = await runProcessAsync(
        spawnProcess,
        'xclip',
        ['-selection', 'clipboard', '-t', 'text/uri-list'],
        { env },
        { input: fileUri, timeoutMs }
      );
    }
  }

  if (result?.error || result?.status !== 0) {
    throw new Error(result?.stderr?.trim() || result?.error?.message || '复制文件失败');
  }
  return { ok: true, path: filePath };
}

const ATTACH_MEDIA_MIME = new Map([
  ['.png', { mimeType: 'image/png', kind: 'media' }],
  ['.jpg', { mimeType: 'image/jpeg', kind: 'media' }],
  ['.jpeg', { mimeType: 'image/jpeg', kind: 'media' }],
  ['.gif', { mimeType: 'image/gif', kind: 'media' }],
  ['.webp', { mimeType: 'image/webp', kind: 'media' }],
  ['.bmp', { mimeType: 'image/bmp', kind: 'media' }],
  ['.pdf', { mimeType: 'application/pdf', kind: 'doc' }],
  ['.docx', { mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'doc' }],
  ['.doc', { mimeType: 'application/msword', kind: 'doc' }],
  ['.xlsx', { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', kind: 'doc' }],
  ['.xls', { mimeType: 'application/vnd.ms-excel', kind: 'doc' }],
  ['.pptx', { mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', kind: 'doc' }],
  ['.ppt', { mimeType: 'application/vnd.ms-powerpoint', kind: 'doc' }],
  ['.odt', { mimeType: 'application/vnd.oasis.opendocument.text', kind: 'doc' }],
  ['.ods', { mimeType: 'application/vnd.oasis.opendocument.spreadsheet', kind: 'doc' }],
  ['.odp', { mimeType: 'application/vnd.oasis.opendocument.presentation', kind: 'doc' }],
  ['.rtf', { mimeType: 'application/rtf', kind: 'doc' }],
  ['.zip', { mimeType: 'application/zip', kind: 'media' }],
  ['.mp4', { mimeType: 'video/mp4', kind: 'media' }],
  ['.webm', { mimeType: 'video/webm', kind: 'media' }],
  ['.wav', { mimeType: 'audio/wav', kind: 'media' }],
  ['.mp3', { mimeType: 'audio/mp3', kind: 'media' }],
  ['.m4a', { mimeType: 'audio/m4a', kind: 'media' }],
  ['.aac', { mimeType: 'audio/aac', kind: 'media' }],
  ['.ogg', { mimeType: 'audio/ogg', kind: 'media' }],
  ['.flac', { mimeType: 'audio/flac', kind: 'media' }],
  ['.opus', { mimeType: 'audio/opus', kind: 'media' }],
  ['.weba', { mimeType: 'audio/webm', kind: 'media' }]
]);

export async function readLocalFileForAttach(
  uri,
  {
    platform = process.platform,
    exists = existsSync,
    stat = statSync,
    readFile = readFileSync,
    lookup = dnsLookup,
    maxMediaBytes = 10 * 1024 * 1024,
    maxDocBytes = 10 * 1024 * 1024
  } = {}
) {
  const { filePath } = await resolveExistingLocalFile(uri, { platform, lookup, exists });
  const info = stat(filePath);
  const name = basename(filePath) || filePath;
  const normalizedUri = pathToFileURL(filePath).href;
  if (info?.isDirectory?.()) {
    return { ok: true, mode: 'mention', kind: 'directory', uri: normalizedUri, path: filePath, name, isDirectory: true };
  }
  const spec = ATTACH_MEDIA_MIME.get(extname(filePath).toLowerCase());
  const size = Number(info?.size || 0);
  const limit = spec?.kind === 'doc' ? maxDocBytes : maxMediaBytes;
  if (spec && size >= 0 && size <= limit) {
    const buffer = readFile(filePath);
    return {
      ok: true,
      mode: 'media',
      kind: 'file',
      uri: normalizedUri,
      path: filePath,
      name,
      mimeType: spec.mimeType,
      size: buffer.length,
      base64: buffer.toString('base64'),
      isDirectory: false
    };
  }
  return {
    ok: true,
    mode: 'mention',
    kind: 'file',
    uri: normalizedUri,
    path: filePath,
    name,
    size,
    oversized: Boolean(spec && size > limit),
    isDirectory: false
  };
}

const COMPOSER_STAT_MAX_PATHS = 200;
const COMPOSER_PATH_MAX_LENGTH = 4096;

function localComposerPathToUri(rawPath) {
  const input = String(rawPath || '').trim();
  if (!input || /[\x00-\x1f\x7f]/.test(input) || /^(?:\\\\|\/\/)[?.][\\/]/.test(input)) return '';
  if (/^(?:\\\\|\/\/)[^\\/]+[\\/][^\\/]+/.test(input)) {
    const normalized = input.replace(/\\/g, '/').replace(/^\/+/, '');
    const slash = normalized.indexOf('/');
    const host = slash === -1 ? normalized : normalized.slice(0, slash);
    const rest = slash === -1 ? '' : normalized.slice(slash + 1);
    const segs = rest.split('/').filter(Boolean).map(encodeURIComponent);
    return host && segs.length ? `file://${encodeURIComponent(host.toLowerCase())}/${segs.join('/')}` : '';
  }
  const winDrive = /^([A-Za-z]):[\\/](.*)$/.exec(input);
  if (winDrive) {
    const drive = winDrive[1].toLowerCase();
    const segs = String(winDrive[2] || '').replace(/\\/g, '/').split('/').filter(Boolean).map(encodeURIComponent);
    return segs.length ? `file:///${drive}%3A/${segs.join('/')}` : '';
  }
  if (input.startsWith('/') && !input.startsWith('//')) {
    const segs = input.split('/').filter(Boolean).map(encodeURIComponent);
    return segs.length ? `file:///${segs.join('/')}` : '';
  }
  return '';
}

function normalizeComposerLocalPath(raw, platform = process.platform) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > COMPOSER_PATH_MAX_LENGTH || /[\x00-\x1f\x7f]/.test(trimmed)) return '';
  if (/^file:\/\//i.test(trimmed)) {
    try {
      const clean = trimmed.split('#')[0].split('?')[0];
      const u = new URL(clean);
      const isWinFileUri = platform === 'win32' || /^\/[A-Za-z]:(?:\/|$)/.test(u.pathname || '');
      const localPath = fileURLToPath(u, { windows: isWinFileUri });
      return /^(?:\\\\|\/\/)[?.][\\/]/.test(localPath) ? '' : localPath;
    } catch {
      return '';
    }
  }
  if (/^(?:\\\\|\/\/)[?.][\\/]/.test(trimmed)) return '';
  if (/^(?:\\\\|\/\/)[^\\/]+[\\/][^\\/]+/.test(trimmed)) return trimmed;
  if (/^[A-Za-z]:[\\/]/.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  return '';
}

export async function statLocalComposerPaths(
  rawPaths,
  {
    platform = process.platform,
    stat = statAsync,
    lstat = lstatAsync
  } = {}
) {
  if (!Array.isArray(rawPaths) || !rawPaths.length) return [];
  const unique = [];
  const seen = new Set();
  for (const raw of rawPaths) {
    if (unique.length >= COMPOSER_STAT_MAX_PATHS) break;
    const localPath = normalizeComposerLocalPath(raw, platform);
    if (!localPath) continue;
    const uri = localComposerPathToUri(localPath);
    if (!uri) continue;
    const key = platform === 'win32' ? uri.toLowerCase() : uri;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ localPath, uri });
  }
  const entries = await Promise.all(unique.map(async ({ localPath, uri }) => {
    let info = null;
    try { info = await stat(localPath); } catch {
      try { info = await lstat(localPath); } catch { info = null; }
    }
    const clean = localPath.replace(/[\\/]+$/, '');
    const parts = clean.split(/[\\/]/).filter(Boolean);
    const name = parts.length ? parts[parts.length - 1] : localPath;
    if (!info) {
      return { path: localPath, uri, name, size: 0, isDirectory: false, exists: false };
    }
    const isDirectory = Boolean(info.isDirectory?.());
    return {
      path: localPath,
      uri,
      name,
      size: isDirectory ? 0 : Math.max(0, Number(info.size) || 0),
      isDirectory,
      exists: true
    };
  }));
  return entries;
}

export async function readClipboardLocalFiles({
  platform = process.platform,
  spawnProcess = spawn,
  env = process.env,
  timeoutMs = 4000,
  stat = statAsync,
  lstat = lstatAsync
} = {}) {
  let rawPaths = [];
  if (platform === 'darwin') {
    const script = `function run() {
      ObjC.import('AppKit');
      const pb = $.NSPasteboard.generalPasteboard;
      const classes = $.NSArray.arrayWithObject($.NSURL.class);
      const opts = $.NSDictionary.dictionaryWithObjectForKey($(true), $.NSPasteboardURLReadingFileURLsOnlyKey);
      const urls = pb.readObjectsForClassesOptions(classes, opts);
      const out = [];
      const seen = {};
      const pushPath = raw => {
        const p = raw && !raw.isNil() ? String(ObjC.unwrap(raw) || '').trim() : '';
        if (p && !seen[p]) { seen[p] = true; out.push(p); }
      };
      if (urls && !urls.isNil()) {
        const count = urls.count;
        for (let i = 0; i < count; i++) {
          const u = urls.objectAtIndex(i);
          if (!u || u.isNil()) continue;
          const resolved = u.filePathURL;
          pushPath((resolved && !resolved.isNil()) ? resolved.path : u.path);
        }
      }
      if (!out.length) {
        const list = pb.propertyListForType($.NSFilenamesPboardType);
        if (list && !list.isNil()) {
          const count = list.count;
          for (let i = 0; i < count; i++) pushPath(list.objectAtIndex(i));
        }
      }
      return JSON.stringify(out);
    }`;
    const result = await runProcessAsync(
      spawnProcess,
      'osascript',
      ['-l', 'JavaScript', '-e', script],
      { env },
      { timeoutMs, captureStdout: true }
    );
    if (!result.error && result.status === 0 && result.stdout && !result.truncated) {
      try {
        const parsed = JSON.parse(result.stdout.trim());
        if (Array.isArray(parsed)) rawPaths = parsed;
      } catch {}
    }
  } else if (platform === 'win32') {
    const command = [
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
      'Add-Type -AssemblyName System.Windows.Forms',
      '$list = [System.Windows.Forms.Clipboard]::GetFileDropList()',
      "if ($null -eq $list -or $list.Count -eq 0) { '[]' } else { ConvertTo-Json -Compress -InputObject @($list) }"
    ].join('; ');
    const result = await runProcessAsync(
      spawnProcess,
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-STA', '-Command', command],
      { windowsHide: true, env },
      { timeoutMs, captureStdout: true }
    );
    if (!result.error && result.status === 0 && result.stdout && !result.truncated) {
      try {
        const parsed = JSON.parse(result.stdout.trim());
        if (Array.isArray(parsed)) rawPaths = parsed;
        else if (typeof parsed === 'string' && parsed.trim()) rawPaths = [parsed];
      } catch {}
    }
  } else {
    let result = await runProcessAsync(
      spawnProcess,
      'wl-paste',
      ['--no-newline', '--type', 'text/uri-list'],
      { env },
      { timeoutMs, captureStdout: true }
    );
    if (result.error || result.status !== 0) {
      result = await runProcessAsync(
        spawnProcess,
        'xclip',
        ['-o', '-selection', 'clipboard', '-t', 'text/uri-list'],
        { env },
        { timeoutMs, captureStdout: true }
      );
    }
    if (!result.error && result.status === 0 && result.stdout) {
      const lines = String(result.stdout).split(/\r?\n/);
      if (result.truncated) lines.pop();
      rawPaths = lines
        .map(line => line.trim())
        .filter(line => line && !line.startsWith('#') && /^file:\/\//i.test(line));
    }
  }

  if (!rawPaths.length) return { ok: true, entries: [] };
  const statted = await statLocalComposerPaths(rawPaths, { platform, stat, lstat });
  return { ok: true, entries: statted.filter(entry => entry.exists) };
}
