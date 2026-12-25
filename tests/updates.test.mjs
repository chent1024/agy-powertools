import test from 'node:test';
import assert from 'node:assert/strict';
import { closeSync, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { EventEmitter } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { atomicJson, installPlugin, maintenancePaths, markHostManagedSidecar, inspectPendingInstallRecovery, isMaintenanceLockBusy } from '../lib/lifecycle.mjs';
import { collectPackage, encodePackage, releaseName, sha256 } from '../lib/package.mjs';
import { waitForRuntime } from '../lib/runtime-control.mjs';
import { DETACHED_RECOVERY_COOLDOWN_MS, DETACHED_RECOVERY_MAX_ATTEMPTS, awaitUpdateWorkerGrant, isSupportedUpdateNodeVersion, stageWorkerBootstrap, launchWindowsUpdateWorker, recoverUpdateJob, resetDetachedInstallRecoveryAttempts, runRecoveryJob, runUpdateJob, runUpdateWorkerCli, scheduleDetachedInstallRecovery, startUpdate, updateStatus } from '../lib/update-manager.mjs';
import { waitForStartupInstallRecovery } from '../sidecars/inspector/main.mjs';
import { checkForUpdates, compareVersions, createUpdateCheckStore, extractChangelogSection, extractReleaseNotesForLanguage, fetchLocalizedReleaseNotes, githubRepository, isSameMajorVersion } from '../lib/updates.mjs';

test('release comparison uses version numbers and stable/prerelease ordering',()=>{
  assert.equal(compareVersions('v2.11.0','2.9.9'),1);assert.equal(compareVersions('2.11.0','2.11.0'),0);
  assert.equal(compareVersions('2.10.0','2.11.0'),-1);assert.equal(compareVersions('2.11.0','2.11.0-rc.1'),1);
  assert.equal(compareVersions('2.11.0-rc.10','2.11.0-rc.2'),1);assert.equal(compareVersions('garbage','2.11.0'),null);
});

test('unconfigured or invalid repositories make no network request',async()=>{
  const fetcher=()=>{throw Error('Unexpected request');};
  assert.equal((await checkForUpdates({currentVersion:'2.11.0',project:{githubUrl:''},fetcher})).status,'unconfigured');
  for(const githubUrl of ['https://example.com/owner/repo','http://github.com/owner/repo','https://token@github.com/owner/repo']){
    assert.equal((await checkForUpdates({currentVersion:'2.11.0',project:{githubUrl},fetcher})).status,'invalid-config');
  }
  assert.deepEqual(githubRepository('https://github.com/owner/repo.git'),{owner:'owner',repo:'repo'});
});

test('update check queries only published releases and reports unavailable versions and failures honestly',async()=>{
  const options={currentVersion:'2.11.0',project:{githubUrl:'https://github.com/owner/repo'}};
  const fetcher=async(url,config)=>{assert.equal(url,'https://api.github.com/repos/owner/repo/releases/latest');assert.ok(config.signal);return new Response(JSON.stringify({tag_name:'v2.12.0',body:'Release notes',html_url:'https://untrusted.example/download'}));};
  const result=await checkForUpdates({...options,fetcher});assert.equal(result.status,'available');assert.equal(result.version,'2.12.0');assert.equal(result.notes,'Release notes');assert.equal(result.releaseUrl,'https://github.com/owner/repo/releases/tag/v2.12.0');
  for(const [code,status] of [[404,'no-release'],[429,'rate-limited'],[403,'rate-limited']])assert.equal((await checkForUpdates({...options,fetcher:async()=>new Response('',{status:code})})).status,status);
  assert.equal((await checkForUpdates({...options,fetcher:async()=>new Response(JSON.stringify({tag_name:'v2.11.0'}))})).status,'current');
  assert.equal((await checkForUpdates({...options,fetcher:async()=>new Response(JSON.stringify({tag_name:'v2.12.0',prerelease:true}))})).status,'unsupported-release');
  await assert.rejects(()=>checkForUpdates({...options,fetcher:async()=>{throw Error('offline');}}),/offline/);
  await assert.rejects(()=>checkForUpdates({...options,fetcher:async()=>new Response('{bad json')}));
});

test('createUpdateCheckStore throttles checks by TTL, triggers immediately on Antigravity client version upgrade, and persists dismissed versions (Issue #45)', async () => {
  assert.equal(isSameMajorVersion('2.16.2', '2.17.0'), true);
  assert.equal(isSameMajorVersion('2.16.2', '3.0.0'), false);

  const dir = mkdtempSync(join(tmpdir(), 'agy-update-store-'));
  try {
    let clock = 1_795_000_000_000;
    let fetches = 0;
    let remoteVersion = '2.17.0';
    const store = createUpdateCheckStore(dir, {
      now: () => clock,
      ttlMs: 12 * 3600_000,
      check: async ({ currentVersion }) => {
        fetches++;
        return {
          status: compareVersions(remoteVersion, currentVersion) > 0 ? 'available' : 'current',
          currentVersion,
          version: remoteVersion,
          releaseUrl: `https://github.com/WhiteBr1ck/agy-powertools/releases/tag/v${remoteVersion}`,
          notes: '## 中文说明\n- 新增自动检查更新',
          canInstall: true
        };
      }
    });

    // 1. Cold check hits network once and persists latest
    const first = await store.autoCheck({ currentVersion: '2.16.2', clientVersion: '2.35.1', autoEnabled: true });
    assert.equal(fetches, 1);
    assert.equal(first.status, 'available');
    assert.equal(first.version, '2.17.0');
    assert.equal(first.cached, false);

    // 2. Within 12h TTL and same client version -> serves cached state without network call
    clock += 3 * 3600_000;
    const second = await store.autoCheck({ currentVersion: '2.16.2', clientVersion: '2.35.1', autoEnabled: true });
    assert.equal(fetches, 1);
    assert.equal(second.cached, true);
    assert.equal(second.version, '2.17.0');

    // 3. Antigravity client upgrades (2.35.1 -> 2.36.0) -> bypasses 12h TTL immediately
    clock += 60_000;
    remoteVersion = '2.17.1';
    const upgraded = await store.autoCheck({ currentVersion: '2.16.2', clientVersion: '2.36.0', autoEnabled: true });
    assert.equal(fetches, 2);
    assert.equal(upgraded.clientUpgraded, true);
    assert.equal(upgraded.version, '2.17.1');

    // 4. Dismiss persists across reloads and clears automatically once plugin catches up
    const dismissed = store.dismiss('2.17.1', '2.16.2');
    assert.equal(dismissed.dismissedVersion, '2.17.1');
    const reloaded = createUpdateCheckStore(dir, { now: () => clock });
    assert.equal(reloaded.snapshot('2.16.2').dismissedVersion, '2.17.1');
    const caughtUp = reloaded.snapshot('2.17.1');
    assert.equal(caughtUp.status, 'current');
    assert.equal(caughtUp.dismissedVersion, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('autoCheck retries an unavailable installer after 15 minutes and caches recovery for 12 hours', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-update-asset-ttl-'));
  try {
    let clock = 1_795_000_000_000;
    let checks = 0;
    const options = {
      now: () => clock,
      check: async () => ({ status: 'available', version: '2.17.1', canInstall: ++checks > 1 })
    };
    const input = { currentVersion: '2.16.3', autoEnabled: true };
    const store = createUpdateCheckStore(dir, options);
    assert.equal((await store.autoCheck(input)).canInstall, false);

    const restored = createUpdateCheckStore(dir, options);
    clock += 15 * 60_000 - 1;
    const cachedMiss = await restored.autoCheck(input);
    assert.equal(cachedMiss.cached, true);
    assert.equal(cachedMiss.canInstall, false);
    assert.equal(checks, 1);

    clock++;
    const recovered = await restored.autoCheck(input);
    assert.equal(recovered.cached, false);
    assert.equal(recovered.canInstall, true);
    assert.equal(checks, 2);

    clock += 12 * 60 * 60_000 - 1;
    assert.equal((await restored.autoCheck(input)).cached, true);
    assert.equal(checks, 2);
    clock++;
    assert.equal((await restored.autoCheck(input)).cached, false);
    assert.equal(checks, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkForUpdates falls back to GitHub web redirect and .sha256 verification on 403/429 without auth', async () => {
  const options = { currentVersion: '2.16.3', project: { githubUrl: 'https://github.com/owner/repo' } };
  const digest = 'b'.repeat(64);
  const pkg = 'agy-powertools-v2.17.1.bundle.gz';
  const calls = [];
  const timeouts = [];
  const res = await checkForUpdates({
    ...options,
    fetcher: async (url, init = {}) => {
      assert.equal(init.headers?.Authorization, undefined);
      calls.push(url);
      timeouts.push(init.timeoutMs);
      if (url.startsWith('https://api.github.com/')) return new Response('', { status: 403 });
      if (url === 'https://github.com/owner/repo/releases/latest') {
        assert.equal(init.method, 'HEAD');
        assert.equal(init.redirect, 'manual');
        return new Response(null, { status: 302, headers: { location: 'https://github.com/owner/repo/releases/tag/v2.17.1' } });
      }
      if (url === `https://github.com/owner/repo/releases/download/v2.17.1/${pkg}.sha256`) {
        return new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/checksum' } });
      }
      if (url === 'https://release-assets.githubusercontent.com/checksum') return new Response(`${digest}  ${pkg}\n`, { status: 200 });
      if (url === `https://github.com/owner/repo/releases/download/v2.17.1/${pkg}`) {
        assert.equal(init.method, 'HEAD');
        return new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/bundle' } });
      }
      throw new Error('Unexpected URL: ' + url);
    }
  });
  assert.equal(res.status, 'available');
  assert.equal(res.version, '2.17.1');
  assert.equal(res.canInstall, true);
  assert.equal(res.asset?.sha256, digest);
  assert.equal(calls.length, 5);
  assert.equal(timeouts[0], 11000);
  assert.ok(timeouts[1] > 11000 && timeouts[1] <= 18000);

  // Already current skips asset probes; /releases redirect reports no-release
  const curCalls = [];
  const cur = await checkForUpdates({
    ...options,
    currentVersion: '2.17.1',
    fetcher: async url => {
      curCalls.push(url);
      return url.startsWith('https://api.github.com/')
        ? new Response('', { status: 429 })
        : new Response(null, { status: 302, headers: { location: '/owner/repo/releases/tag/v2.17.1' } });
    }
  });
  assert.equal(cur.status, 'current');
  assert.equal(curCalls.length, 2);

  const noRel = await checkForUpdates({
    ...options,
    fetcher: async url => url.startsWith('https://api.github.com/')
      ? new Response('', { status: 403 })
      : new Response(null, { status: 302, headers: { location: 'https://github.com/owner/repo/releases' } })
  });
  assert.equal(noRel.status, 'no-release');
});

test('asset probes retry rejected HEAD requests with a ranged GET and validate every download URL', async t => {
  const pkg = 'agy-powertools-v2.17.1.bundle.gz';
  const asset = `https://github.com/owner/repo/releases/download/v2.17.1/${pkg}`;
  const storage = 'https://release-assets.githubusercontent.com/bundle';
  for (const scenario of [
    { head: 405, status: 206, canInstall: true },
    { head: 501, status: 200, canInstall: true },
    { head: 'ECONNRESET', status: 206, canInstall: true },
    { head: 'TimeoutError', status: 206, canInstall: true },
    { head: 405, location: storage, status: 206, canInstall: true },
    { head: 405, location: 'https://untrusted.example/bundle', canInstall: false },
    { head: 501, responseUrl: 'https://untrusted.example/bundle', status: 206, canInstall: false },
    { head: 404, canInstall: false }
  ]) {
    await t.test(JSON.stringify(scenario), async () => {
      const attempts = [];
      let cancelled = 0;
      const result = await checkForUpdates({
        currentVersion: '2.16.3',
        project: { githubUrl: 'https://github.com/owner/repo' },
        fetcher: async (url, init) => {
          if (url.startsWith('https://api.github.com/')) return new Response(null, { status: 403 });
          if (url.endsWith('/releases/latest')) {
            return new Response(null, { status: 302, headers: { Location: '/owner/repo/releases/tag/v2.17.1' } });
          }
          if (url === asset + '.sha256') return new Response(`${'a'.repeat(64)}  ${pkg}\n`);
          assert.ok(url === asset || url === storage, `Unexpected request to ${url}`);
          assert.equal(init.redirect, 'manual');
          assert.ok(init.signal);
          attempts.push([url, init.method, init.headers.Range]);
          if (init.method === 'HEAD') {
            if (scenario.head === 'ECONNRESET') {
              throw new TypeError('fetch failed', { cause: Object.assign(new Error('socket hang up'), { code: scenario.head }) });
            }
            if (scenario.head === 'TimeoutError') throw new DOMException('HEAD timed out', scenario.head);
            return new Response(null, { status: scenario.head });
          }
          if (url === asset && scenario.location) {
            return new Response(null, { status: 302, headers: { Location: scenario.location } });
          }
          return {
            status: scenario.status,
            url: scenario.responseUrl || url,
            body: new ReadableStream({ cancel: () => { cancelled++; } })
          };
        }
      });
      assert.equal(result.status, 'available');
      assert.equal(result.canInstall, scenario.canInstall);
      const expected = [[asset, 'HEAD', undefined]];
      if (scenario.head !== 404) expected.push([asset, 'GET', 'bytes=0-0']);
      if (scenario.location === storage) expected.push([storage, 'GET', 'bytes=0-0']);
      assert.deepEqual(attempts, expected);
      assert.equal(cancelled, scenario.status ? 1 : 0);
    });
  }
});

test('web fallback enforces origin, tag, checksum, and transient-error guards', async () => {
  const options = { currentVersion: '2.16.3', project: { githubUrl: 'https://github.com/owner/repo' } };
  const digest = 'c'.repeat(64);
  const pkg = 'agy-powertools-v2.17.1.bundle.gz';

  for (const badLoc of ['https://evil.example/owner/repo/releases/tag/v2.17.1', 'https://github.com/other/repo/releases/tag/v2.17.1', 'https://github.com/owner/repo/releases/tag/v2.17.1?q=1']) {
    const res = await checkForUpdates({
      ...options,
      fetcher: async url => url.startsWith('https://api.github.com/')
        ? new Response('', { status: 403 })
        : new Response(null, { status: 302, headers: { location: badLoc } })
    });
    assert.equal(res.status, 'rate-limited');
  }

  const pre = await checkForUpdates({
    ...options,
    fetcher: async url => url.startsWith('https://api.github.com/')
      ? new Response('', { status: 403 })
      : new Response(null, { status: 302, headers: { location: 'https://github.com/owner/repo/releases/tag/v2.18.0-rc.1' } })
  });
  assert.equal(pre.status, 'unsupported-release');

  const withTag = fn => checkForUpdates({
    ...options,
    fetcher: async (url, init) => {
      if (url.startsWith('https://api.github.com/')) return new Response('', { status: 403 });
      if (url.endsWith('/releases/latest')) return new Response(null, { status: 302, headers: { location: 'https://github.com/owner/repo/releases/tag/v2.17.1' } });
      return fn(url, init);
    }
  });

  // Invalid checksum / oversized checksum / untrusted redirect -> available with canInstall=false
  const badSha = await withTag(() => new Response(`${digest}  wrong.bundle.gz\n`, { status: 200 }));
  assert.equal(badSha.status, 'available');
  assert.equal(badSha.canInstall, false);

  const badShaHop = await withTag(() => new Response(null, { status: 302, headers: { location: 'https://evil.example/pkg.sha256' } }));
  assert.equal(badShaHop.status, 'available');
  assert.equal(badShaHop.canInstall, false);

  const oversizedHeader = await withTag(() => new Response(`${digest}  ${pkg}\n`, { status: 200, headers: { 'content-length': '8192' } }));
  assert.equal(oversizedHeader.status, 'available');
  assert.equal(oversizedHeader.canInstall, false);

  const oversizedStream = await withTag(() => new Response('x'.repeat(5000), { status: 200 }));
  assert.equal(oversizedStream.status, 'available');
  assert.equal(oversizedStream.canInstall, false);

  const badHop = await withTag(url => url.endsWith('.sha256')
    ? new Response(`${digest}  ${pkg}\n`, { status: 200 })
    : new Response(null, { status: 302, headers: { location: 'https://evil.example/pkg.gz' } }));
  assert.equal(badHop.status, 'available');
  assert.equal(badHop.canInstall, false);

  // Same-origin github.com asset redirect must be followed rather than blindly accepted
  const githubHop404 = await withTag(url => {
    if (url.endsWith('.sha256')) return new Response(`${digest}  ${pkg}\n`, { status: 200 });
    if (url === `https://github.com/owner/repo/releases/download/v2.17.1/${pkg}`) {
      return new Response(null, { status: 301, headers: { location: `https://github.com/Owner/Repo/releases/download/v2.17.1/${pkg}` } });
    }
    if (url === `https://github.com/Owner/Repo/releases/download/v2.17.1/${pkg}`) {
      return new Response('', { status: 404 });
    }
    throw new Error('Unexpected URL: ' + url);
  });
  assert.equal(githubHop404.status, 'available');
  assert.equal(githubHop404.canInstall, false);

  const githubHopOk = await withTag(url => {
    if (url.endsWith('.sha256')) return new Response(`${digest}  ${pkg}\n`, { status: 200 });
    if (url === `https://github.com/owner/repo/releases/download/v2.17.1/${pkg}`) {
      return new Response(null, { status: 301, headers: { location: `https://github.com/Owner/Repo/releases/download/v2.17.1/${pkg}` } });
    }
    if (url === `https://github.com/Owner/Repo/releases/download/v2.17.1/${pkg}`) {
      return new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/bundle' } });
    }
    throw new Error('Unexpected URL: ' + url);
  });
  assert.equal(githubHopOk.status, 'available');
  assert.equal(githubHopOk.canInstall, true);

  // Transient 503 during checksum fetch or bundle HEAD probe -> rate-limited (does not falsely downgrade canInstall)
  const transientSha = await withTag(() => new Response('', { status: 503 }));
  assert.equal(transientSha.status, 'rate-limited');

  const transientAsset = await withTag(url => url.endsWith('.sha256')
    ? new Response(`${digest}  ${pkg}\n`, { status: 200 })
    : new Response('', { status: 503 }));
  assert.equal(transientAsset.status, 'rate-limited');
});

test('beta channel falls back to releases.atom on 403/429, picks highest semver tag, and verifies .sha256 + bundle', async () => {
  const options = { currentVersion: '2.20.0-beta.10', channel: 'beta', project: { githubUrl: 'https://github.com/owner/repo' } };
  const digest = 'd'.repeat(64);
  const betaPkg = 'agy-powertools-v2.20.0-beta.20.bundle.gz';
  const atomXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    '  <link rel="self" href="https://github.com/owner/repo/releases.atom"/>',
    '  <link rel="alternate" href="https://github.com/owner/repo/releases"/>',
    '  <entry><link rel="alternate" type="text/html" href="https://github.com/owner/repo/releases/tag/nightly"/></entry>',
    '  <entry><link rel="alternate" type="text/html" href="https://github.com/owner/repo/releases/tag/v9.0.0-beta.01"/></entry>',
    '  <entry><link rel="alternate" type="text/html" href="https://github.com/owner/repo/releases/tag/v2.20.0-beta.9"/></entry>',
    '  <entry>',
    '    <link rel="alternate" type="text/html" href="https://github.com/OWNER/Repo/releases/tag/v2.20.0-beta.20"/>',
    '    <content type="html">&lt;script&gt;alert(1)&lt;/script&gt;</content>',
    '  </entry>',
    '  <entry><link rel="alternate" type="text/html" href="https://github.com/owner/repo/releases/tag/v2.19.5"/></entry>',
    '</feed>'
  ].join('\n');

  for (const status of [403, 429]) {
    const calls = [];
    const res = await checkForUpdates({
      ...options,
      language: 'vi',
      fetcher: async (url, init = {}) => {
        assert.equal(init.headers?.Authorization, undefined);
        calls.push(url);
        if (url === 'https://api.github.com/repos/owner/repo/releases?per_page=10') {
          return new Response('', { status });
        }
        if (url === 'https://github.com/owner/repo/releases.atom') {
          assert.equal(init.redirect, 'error');
          assert.equal(init.headers?.Accept, 'application/atom+xml, application/xml;q=0.9, */*;q=0.8');
          assert.equal(init.headers?.['User-Agent'], 'agy-powertools/2.20.0-beta.10');
          assert.ok(init.signal);
          assert.ok(init.timeoutMs > 0 && init.timeoutMs <= 18000);
          return new Response(atomXml, { status: 200 });
        }
        if (url === `https://github.com/owner/repo/releases/download/v2.20.0-beta.20/${betaPkg}.sha256`) {
          return new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/beta-checksum' } });
        }
        if (url === 'https://release-assets.githubusercontent.com/beta-checksum') {
          return new Response(`${digest}  ${betaPkg}\n`, { status: 200 });
        }
        if (url === `https://github.com/owner/repo/releases/download/v2.20.0-beta.20/${betaPkg}`) {
          assert.equal(init.method, 'HEAD');
          return new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/beta-bundle' } });
        }
        if (url === 'https://raw.githubusercontent.com/owner/repo/v2.20.0-beta.20/docs/README_VI.md') {
          return new Response('### v2.20.0-beta.20\n- Ban beta 20\n', { status: 200 });
        }
        throw new Error('Unexpected URL: ' + url);
      }
    });
    assert.equal(res.status, 'available');
    assert.equal(res.channel, 'beta');
    assert.equal(res.version, '2.20.0-beta.20');
    assert.equal(res.prerelease, true);
    assert.equal(res.releaseUrl, 'https://github.com/owner/repo/releases/tag/v2.20.0-beta.20');
    assert.equal(res.notes, '');
    assert.equal(res.localizedNotes?.vi, '- Ban beta 20');
    assert.equal(res.canInstall, true);
    assert.deepEqual(res.asset, {
      name: betaPkg,
      url: `https://github.com/owner/repo/releases/download/v2.20.0-beta.20/${betaPkg}`,
      sha256: digest,
      checksumUrl: `https://github.com/owner/repo/releases/download/v2.20.0-beta.20/${betaPkg}.sha256`
    });
    assert.equal(calls.length, 6);
  }

  // Higher stable release in releases.atom outranks prereleases and clears prerelease flag
  const stablePkg = 'agy-powertools-v2.20.0.bundle.gz';
  const stableFeed = atomXml.replace('</feed>', '  <entry><link rel="alternate" href="https://github.com/owner/repo/releases/tag/v2.20.0"/></entry>\n</feed>');
  const stableRes = await checkForUpdates({
    ...options,
    fetcher: async url => {
      if (url.startsWith('https://api.github.com/')) return new Response('', { status: 403 });
      if (url.endsWith('/releases.atom')) return new Response(stableFeed, { status: 200 });
      if (url.endsWith(`${stablePkg}.sha256`)) return new Response(`${digest}  ${stablePkg}\n`, { status: 200 });
      if (url.endsWith(stablePkg)) return new Response(null, { status: 200 });
      throw new Error('Unexpected URL: ' + url);
    }
  });
  assert.equal(stableRes.status, 'available');
  assert.equal(stableRes.version, '2.20.0');
  assert.equal(stableRes.prerelease, false);
  assert.equal(stableRes.canInstall, true);
});

test('beta channel releases.atom returns current for equal/older tags and no-release for 404 or empty feeds', async () => {
  const project = { githubUrl: 'https://github.com/owner/repo' };
  const feed = '<feed xmlns="http://www.w3.org/2005/Atom"><entry><link rel="alternate" href="https://github.com/owner/repo/releases/tag/v2.20.0-beta.20"/></entry></feed>';

  for (const currentVersion of ['2.20.0-beta.20', '2.20.0-beta.21', '2.20.0']) {
    const calls = [];
    const cur = await checkForUpdates({
      currentVersion,
      channel: 'beta',
      project,
      fetcher: async url => {
        calls.push(url);
        return url.startsWith('https://api.github.com/')
          ? new Response('', { status: 429 })
          : new Response(feed, { status: 200 });
      }
    });
    assert.equal(cur.status, 'current');
    assert.equal(cur.channel, 'beta');
    assert.equal(cur.version, '2.20.0-beta.20');
    assert.equal(cur.prerelease, true);
    assert.equal(cur.releaseUrl, 'https://github.com/owner/repo/releases/tag/v2.20.0-beta.20');
    assert.equal(cur.notes, '');
    assert.equal(cur.canInstall, false);
    assert.equal(cur.asset, undefined);
    assert.equal(calls.length, 2, 'current release must skip checksum and asset probes');
  }

  for (const responseFactory of [
    () => new Response('', { status: 404 }),
    () => new Response('<feed xmlns="http://www.w3.org/2005/Atom"></feed>', { status: 200 }),
    () => new Response('<feed xmlns="http://www.w3.org/2005/Atom"><entry><link href="https://github.com/owner/repo/releases/tag/nightly"/></entry></feed>', { status: 200 })
  ]) {
    const res = await checkForUpdates({
      currentVersion: '2.20.0-beta.10',
      channel: 'beta',
      project,
      fetcher: async url => url.startsWith('https://api.github.com/')
        ? new Response('', { status: 403 })
        : responseFactory()
    });
    assert.equal(res.status, 'no-release');
    assert.equal(res.channel, 'beta');
  }
});

test('beta channel releases.atom ignores foreign URLs, rejects redirects/oversized/transient errors, and handles missing checksums', async () => {
  const options = { currentVersion: '2.20.0-beta.10', channel: 'beta', project: { githubUrl: 'https://github.com/owner/repo' } };
  const digest = 'e'.repeat(64);
  const pkg = 'agy-powertools-v2.20.0-beta.20.bundle.gz';

  // 1. Foreign repo, untrusted host, port/credentials, query/hash, traversal, and CDATA-wrapped links are ignored
  const foreignOnlyFeed = [
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    '  <entry><link href="https://github.com/other/repo/releases/tag/v9.9.9"/></entry>',
    '  <entry><link href="https://github.com/owner/other/releases/tag/v9.9.9"/></entry>',
    '  <entry><link href="https://evil.example/owner/repo/releases/tag/v9.9.9"/></entry>',
    '  <entry><link href="http://github.com/owner/repo/releases/tag/v9.9.9"/></entry>',
    '  <entry><link href="https://github.com:8443/owner/repo/releases/tag/v9.9.9"/></entry>',
    '  <entry><link href="https://user@github.com/owner/repo/releases/tag/v9.9.9"/></entry>',
    '  <entry><link href="https://github.com/owner/repo/releases/tag/v9.9.9?q=1"/></entry>',
    '  <entry><link href="https://github.com/owner/repo/releases/tag/v9.9.9#frag"/></entry>',
    '  <entry><link href="https://github.com/owner/repo/releases/tag/%2e%2e"/></entry>',
    '  <entry><link href="https://github.com/owner/repo/releases/tag/v9.9.9%2Fevil"/></entry>',
    '  <entry><link href="https://github.com/owner/repo/releases/tag/v9.9.9%5Cevil"/></entry>',
    '  <entry><link href="https://github.com/owner/repo/releases/tag/%E0%A4%A"/></entry>',
    '  <entry><content><![CDATA[<link href="https://github.com/owner/repo/releases/tag/v9.9.9"/>]]></content></entry>',
    '</feed>'
  ].join('\n');

  const onlyForeignRes = await checkForUpdates({
    ...options,
    fetcher: async url => url.startsWith('https://api.github.com/')
      ? new Response('', { status: 403 })
      : new Response(foreignOnlyFeed, { status: 200 })
  });
  assert.equal(onlyForeignRes.status, 'no-release');

  const mixedFeed = foreignOnlyFeed.replace('</feed>', '  <entry><link title="x href=\'bad\'" href="https://github.com/owner/repo/releases/tag/v2.20.0-beta.20"/></entry>\n</feed>');
  const mixedRes = await checkForUpdates({
    ...options,
    fetcher: async url => {
      if (url.startsWith('https://api.github.com/')) return new Response('', { status: 403 });
      if (url.endsWith('/releases.atom')) return new Response(mixedFeed, { status: 200 });
      if (url.endsWith(`${pkg}.sha256`)) return new Response(`${digest}  ${pkg}\n`, { status: 200 });
      if (url.endsWith(pkg)) return new Response(null, { status: 200 });
      throw new Error('Unexpected URL: ' + url);
    }
  });
  assert.equal(mixedRes.status, 'available');
  assert.equal(mixedRes.version, '2.20.0-beta.20');
  assert.equal(mixedRes.canInstall, true);

  // 2. Redirects and mismatched final res.url fail closed to rate-limited and drain bodies
  for (const badResponse of [
    () => { throw new TypeError('redirect error'); },
    () => new Response(null, { status: 302, headers: { location: 'https://github.com/owner/repo/releases.atom' } }),
    () => ({ ok: true, status: 200, redirected: true, url: 'https://github.com/owner/repo/releases.atom', body: { cancel: async () => {} } }),
    () => ({ ok: true, status: 200, url: 'https://evil.example/owner/repo/releases.atom', body: { cancel: async () => {} } }),
    () => ({ ok: true, status: 200, url: 'https://github.com:8443/owner/repo/releases.atom', body: { cancel: async () => {} } }),
    () => ({ ok: true, status: 200, url: 'https://user@github.com/owner/repo/releases.atom', body: { cancel: async () => {} } }),
    () => ({ ok: true, status: 200, url: 'https://github.com/other/repo/releases.atom', body: { cancel: async () => {} } }),
    () => ({ ok: true, status: 200, url: 'https://github.com/owner/repo/releases.atom?x=1', body: { cancel: async () => {} } })
  ]) {
    let drained = false;
    const res = await checkForUpdates({
      ...options,
      fetcher: async url => {
        if (url.startsWith('https://api.github.com/')) return new Response('', { status: 403 });
        const mock = badResponse();
        if (mock?.body && typeof mock.body.cancel === 'function') {
          const origCancel = mock.body.cancel;
          mock.body.cancel = async () => { drained = true; return origCancel(); };
        }
        return mock;
      }
    });
    assert.equal(res.status, 'rate-limited');
    if (badResponse.toString().includes('body:')) {
      assert.equal(drained, true, 'must drain body when Atom response URL/redirect validation fails');
    }
  }

  // 3. Oversized feeds (content-length header and streaming > 512 KiB) and non-Atom HTML fall back to rate-limited
  const oversizedHeaderRes = await checkForUpdates({
    ...options,
    fetcher: async url => url.startsWith('https://api.github.com/')
      ? new Response('', { status: 403 })
      : new Response(mixedFeed, { status: 200, headers: { 'content-length': String(512 * 1024 + 1) } })
  });
  assert.equal(oversizedHeaderRes.status, 'rate-limited');

  const oversizedBodyRes = await checkForUpdates({
    ...options,
    fetcher: async url => url.startsWith('https://api.github.com/')
      ? new Response('', { status: 403 })
      : new Response('<feed>' + 'a'.repeat(512 * 1024) + '</feed>', { status: 200 })
  });
  assert.equal(oversizedBodyRes.status, 'rate-limited');

  const htmlErrorRes = await checkForUpdates({
    ...options,
    fetcher: async url => url.startsWith('https://api.github.com/')
      ? new Response('', { status: 403 })
      : new Response('<html><body>Temporary error</body></html>', { status: 200 })
  });
  assert.equal(htmlErrorRes.status, 'rate-limited');

  // 4. Transient HTTP errors on Atom feed, checksum, or asset probe fall back to rate-limited
  for (const code of [403, 408, 429, 500, 503]) {
    const res = await checkForUpdates({
      ...options,
      fetcher: async url => url.startsWith('https://api.github.com/')
        ? new Response('', { status: 403 })
        : new Response('', { status: code })
    });
    assert.equal(res.status, 'rate-limited');
  }

  const withBetaFeed = fn => checkForUpdates({
    ...options,
    fetcher: async (url, init) => {
      if (url.startsWith('https://api.github.com/')) return new Response('', { status: 403 });
      if (url.endsWith('/releases.atom')) return new Response('<feed><entry><link href="https://github.com/owner/repo/releases/tag/v2.20.0-beta.20"/></entry></feed>', { status: 200 });
      return fn(url, init);
    }
  });

  assert.equal((await withBetaFeed(() => new Response('', { status: 503 }))).status, 'rate-limited');
  assert.equal((await withBetaFeed(url => url.endsWith('.sha256')
    ? new Response(`${digest}  ${pkg}\n`, { status: 200 })
    : new Response('', { status: 503 }))).status, 'rate-limited');

  // 5. Missing/invalid checksum or missing bundle yields available with canInstall: false
  for (const fn of [
    () => new Response('', { status: 404 }),
    () => new Response(`${digest}  wrong-name.bundle.gz\n`, { status: 200 }),
    url => url.endsWith('.sha256') ? new Response(`${digest}  ${pkg}\n`, { status: 200 }) : new Response('', { status: 404 })
  ]) {
    const res = await withBetaFeed(fn);
    assert.equal(res.status, 'available');
    assert.equal(res.version, '2.20.0-beta.20');
    assert.equal(res.prerelease, true);
    assert.equal(res.canInstall, false);
    assert.equal(res.asset, undefined);
  }

  // 6. Build metadata tag (+build) is not a valid package version -> available with canInstall: false and no asset probes
  const buildCalls = [];
  const buildRes = await checkForUpdates({
    ...options,
    fetcher: async url => {
      buildCalls.push(url);
      if (url.startsWith('https://api.github.com/')) return new Response('', { status: 403 });
      return new Response('<feed><entry><link href="https://github.com/owner/repo/releases/tag/v2.20.0-beta.20%2Bbuild.1"/></entry></feed>', { status: 200 });
    }
  });
  assert.equal(buildRes.status, 'available');
  assert.equal(buildRes.version, '2.20.0-beta.20+build.1');
  assert.equal(buildRes.canInstall, false);
  assert.equal(buildRes.asset, undefined);
  assert.equal(buildCalls.length, 2);
});

test('createUpdateCheckStore preserves cached release notes when web fallback returns empty notes for the same version', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-update-notes-preserve-'));
  try {
    let clock = 1_796_000_000_000;
    const store = createUpdateCheckStore(dir, {
      now: () => clock,
      check: async ({ currentVersion }) => ({
        status: 'available',
        currentVersion,
        version: '2.17.2',
        releaseUrl: 'https://github.com/owner/repo/releases/tag/v2.17.2',
        notes: '',
        canInstall: true
      })
    });

    // Seed with full API notes
    const seeded = store.recordResult({
      status: 'available',
      version: '2.17.2',
      releaseUrl: 'https://github.com/owner/repo/releases/tag/v2.17.2',
      notes: '## Highlights\n- Fix rate limit fallback',
      canInstall: true
    }, { currentVersion: '2.17.1' });
    assert.equal(seeded.notes, '## Highlights\n- Fix rate limit fallback');

    // Web fallback result with empty notes for SAME version preserves cached notes via recordResult
    const afterRecord = store.recordResult({
      status: 'available',
      version: '2.17.2',
      releaseUrl: 'https://github.com/owner/repo/releases/tag/v2.17.2',
      notes: '',
      canInstall: true
    }, { currentVersion: '2.17.1' });
    assert.equal(afterRecord.notes, '## Highlights\n- Fix rate limit fallback');

    // Also preserved via forced autoCheck returning web fallback with empty notes for SAME version
    clock += 1000;
    const afterAuto = await store.autoCheck({ currentVersion: '2.17.1', force: true });
    assert.equal(afterAuto.notes, '## Highlights\n- Fix rate limit fallback');

    // Newer version with empty notes does NOT inherit stale notes from older version
    const newerEmpty = store.recordResult({
      status: 'available',
      version: '2.17.3',
      releaseUrl: 'https://github.com/owner/repo/releases/tag/v2.17.3',
      notes: '',
      canInstall: true
    }, { currentVersion: '2.17.1' });
    assert.equal(newerEmpty.version, '2.17.3');
    assert.equal(newerEmpty.notes, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('extractReleaseNotesForLanguage filters bilingual release bodies and preserves single-language notes', () => {
  const bilingual = [
    '## 中文更新说明',
    '- **新增功能**：支持子智能体',
    '',
    '---',
    '',
    '## English Release Notes',
    '- **Subagents**: Delegates tasks cleanly'
  ].join('\n');

  const zhCn = extractReleaseNotesForLanguage(bilingual, 'zh-CN');
  assert.match(zhCn, /^## 中文更新说明/);
  assert.doesNotMatch(zhCn, /English Release Notes/);

  const zhTw = extractReleaseNotesForLanguage(bilingual, 'zh-TW');
  assert.match(zhTw, /說明/);
  assert.doesNotMatch(zhTw, /English Release Notes/);

  for (const lang of ['en', 'vi', 'fr']) {
    const en = extractReleaseNotesForLanguage(bilingual, lang);
    assert.match(en, /^## English Release Notes/);
    assert.doesNotMatch(en, /中文更新说明/);
  }

  const single = '## 中文说明\n- 新增功能';
  assert.equal(extractReleaseNotesForLanguage(single, 'en'), single);
});

test('extractChangelogSection extracts exact stable and prerelease sections without bleeding or unsafe tag injection', () => {
  const pkgVersion = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  const guideVi = readFileSync(new URL('../docs/README_VI.md', import.meta.url), 'utf8');
  const guideTh = readFileSync(new URL('../docs/README_TH.md', import.meta.url), 'utf8');
  const sectionVi = extractChangelogSection(guideVi, pkgVersion);
  const sectionTh = extractChangelogSection(guideTh, pkgVersion);
  assert.ok(sectionVi.length > 100, 'Expected localized Vietnamese changelog section for current version');
  assert.ok(sectionTh.length > 100, 'Expected localized Thai changelog section for current version');
  assert.doesNotMatch(sectionVi, /^###\s*v?/m);
  assert.equal(extractChangelogSection(guideVi, '2.99.99'), '');
  assert.equal(extractChangelogSection('### v2.18.01\n- Other', '2.18.0'), '');

  // Prerelease semver tags are supported without falsely matching stable versions
  const mixed = [
    '### v2.19.0-beta.1',
    '- Beta preview notes',
    '',
    '### v2.19.0',
    '- Stable release notes',
    '',
    '### v2.19.0-beta.10',
    '- Beta 10 notes'
  ].join('\n');
  assert.equal(extractChangelogSection(mixed, '2.19.0-beta.1'), '- Beta preview notes');
  assert.equal(extractChangelogSection(mixed, '2.19.0'), '- Stable release notes');
  assert.equal(extractChangelogSection(mixed, '2.19.0-beta.10'), '- Beta 10 notes');

  // Traversal/injection versions are strictly rejected
  for (const bad of ['../2.18.0', '2.18.0-a..b', '2.18.0-foo/bar', '2.18.0-foo?x=1', '2.18.0-.beta']) {
    assert.equal(extractChangelogSection(mixed, bad), '', `Expected invalid tag to be rejected: ${bad}`);
  }
});

test('fetchLocalizedReleaseNotes supports prerelease tags, rejects unsafe tags, and drains untrusted finalUrl bodies', async () => {
  const seenUrls = [];
  const preNotes = await fetchLocalizedReleaseNotes({
    version: 'v2.19.0-beta.1',
    language: 'vi',
    project: { githubUrl: 'https://github.com/WhiteBr1ck/agy-powertools' },
    fetcher: async url => {
      seenUrls.push(url);
      return new Response('### v2.19.0-beta.1\n- Bản thử nghiệm\n\n### v2.18.0\n- Cũ', { status: 200 });
    }
  });
  assert.deepEqual(seenUrls, ['https://raw.githubusercontent.com/WhiteBr1ck/agy-powertools/v2.19.0-beta.1/docs/README_VI.md']);
  assert.equal(preNotes, '- Bản thử nghiệm');

  // Path traversal / injection tags must make zero network calls
  for (const bad of ['../main', '2.19.0-a..b', '2.19.0-a/b', '2.19.0-a#frag']) {
    const res = await fetchLocalizedReleaseNotes({
      version: bad,
      language: 'vi',
      project: { githubUrl: 'https://github.com/WhiteBr1ck/agy-powertools' },
      fetcher: async () => { throw new Error('Should not fetch for unsafe tag: ' + bad); }
    });
    assert.equal(res, '');
  }

  // Untrusted finalUrl must drain response body before returning empty
  let cancelled = false;
  const untrusted = await fetchLocalizedReleaseNotes({
    version: '2.19.0',
    language: 'vi',
    project: { githubUrl: 'https://github.com/WhiteBr1ck/agy-powertools' },
    fetcher: async () => ({
      ok: true,
      url: 'https://evil.example/docs/README_VI.md',
      body: { cancel: async () => { cancelled = true; } }
    })
  });
  assert.equal(untrusted, '');
  assert.equal(cancelled, true, 'must drain body when finalUrl host validation fails');
});

test('checkForUpdates and createUpdateCheckStore fetch, cache, negatively cache misses with TTL, and dedupe inflight localized notes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-update-localize-'));
  try {
    const releasePayload = {
      tag_name: 'v2.18.0',
      body: '## 中文更新说明\n- 新增子智能体\n\n---\n\n## English Release Notes\n- Added Subagents',
      assets: []
    };
    const guidePayload = '## Lịch sử phiên bản\n\n### v2.18.0\n- **Tác nhân phụ**: Hỗ trợ đầy đủ Tiếng Việt.\n\n### v2.17.3\n- Bản cũ';

    let guideHits = 0;
    const okResult = await checkForUpdates({
      currentVersion: '2.17.3',
      language: 'vi',
      project: { githubUrl: 'https://github.com/WhiteBr1ck/agy-powertools' },
      fetcher: async url => {
        if (url === 'https://api.github.com/repos/WhiteBr1ck/agy-powertools/releases/latest') {
          return new Response(JSON.stringify(releasePayload), { status: 200 });
        }
        if (url === 'https://raw.githubusercontent.com/WhiteBr1ck/agy-powertools/v2.18.0/docs/README_VI.md') {
          guideHits++;
          return new Response(guidePayload, { status: 200 });
        }
        throw new Error('Unexpected URL: ' + url);
      }
    });
    assert.equal(guideHits, 1);
    assert.equal(okResult.status, 'available');
    assert.match(okResult.localizedNotes?.vi || '', /Tác nhân phụ/);

    // 404 from raw.githubusercontent.com must fail-open and still return available update
    const failOpen = await checkForUpdates({
      currentVersion: '2.17.3',
      language: 'vi',
      project: { githubUrl: 'https://github.com/WhiteBr1ck/agy-powertools' },
      fetcher: async url => {
        if (url.startsWith('https://api.github.com/')) return new Response(JSON.stringify(releasePayload), { status: 200 });
        return new Response('Not found', { status: 404 });
      }
    });
    assert.equal(failOpen.status, 'available');
    assert.equal(failOpen.localizedNotes, undefined);

    // Store caches localizedNotes, negatively caches misses with TTL, and dedupes concurrent requests
    let clock = 1_800_000_000_000;
    let storeFetches = 0;
    const store = createUpdateCheckStore(dir, { now: () => clock, localizedMissTtlMs: 600_000 });
    store.recordResult({
      status: 'available',
      version: '2.18.0',
      releaseUrl: 'https://github.com/WhiteBr1ck/agy-powertools/releases/tag/v2.18.0',
      notes: releasePayload.body,
      canInstall: true
    }, { currentVersion: '2.17.3' });

    // 1. Concurrent localizeNotes calls share one in-flight fetch
    let releaseDeferred;
    const inflightPromise = new Promise(r => { releaseDeferred = r; });
    const reqA = store.localizeNotes({
      version: '2.18.0',
      language: 'vi',
      project: { githubUrl: 'https://github.com/WhiteBr1ck/agy-powertools' },
      fetcher: async () => {
        storeFetches++;
        await inflightPromise;
        return new Response(guidePayload, { status: 200 });
      }
    });
    const reqB = store.localizeNotes({
      version: '2.18.0',
      language: 'vi',
      project: { githubUrl: 'https://github.com/WhiteBr1ck/agy-powertools' },
      fetcher: async () => { throw new Error('Concurrent call must share inflight promise'); }
    });
    releaseDeferred();
    const [fetchedA, fetchedB] = await Promise.all([reqA, reqB]);
    assert.equal(storeFetches, 1);
    assert.match(fetchedA.notes, /Tác nhân phụ/);
    assert.equal(fetchedB.notes, fetchedA.notes);

    // 2. Subsequent call serves persisted cache without hitting network
    const cached = await store.localizeNotes({
      version: '2.18.0',
      language: 'vi',
      project: { githubUrl: 'https://github.com/WhiteBr1ck/agy-powertools' },
      fetcher: async () => { throw new Error('Should use cached localizedNotes'); }
    });
    assert.equal(cached.notes, fetchedA.notes);
    assert.match(store.snapshot('2.17.3').localizedNotes?.vi || '', /Tác nhân phụ/);

    // 3. 404 miss is negatively cached for TTL, then retried once TTL expires
    let frFetches = 0;
    const frMiss1 = await store.localizeNotes({
      version: '2.18.0',
      language: 'fr',
      project: { githubUrl: 'https://github.com/WhiteBr1ck/agy-powertools' },
      fetcher: async () => { frFetches++; return new Response('Not found', { status: 404 }); }
    });
    assert.equal(frMiss1.notes, '');
    assert.equal(frFetches, 1);

    clock += 60_000;
    const frMissCached = await store.localizeNotes({
      version: '2.18.0',
      language: 'fr',
      project: { githubUrl: 'https://github.com/WhiteBr1ck/agy-powertools' },
      fetcher: async () => { frFetches++; return new Response('### v2.18.0\n- Français', { status: 200 }); }
    });
    assert.equal(frMissCached.notes, '');
    assert.equal(frFetches, 1, 'must respect negative cache within TTL');

    clock += 600_000;
    const frAfterTtl = await store.localizeNotes({
      version: '2.18.0',
      language: 'fr',
      project: { githubUrl: 'https://github.com/WhiteBr1ck/agy-powertools' },
      fetcher: async () => { frFetches++; return new Response('### v2.18.0\n- Français', { status: 200 }); }
    });
    assert.equal(frAfterTtl.notes, '- Français');
    assert.equal(frFetches, 2, 'must retry after negative cache TTL expires');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test('an update rolls back when the renderer is healthy but the candidate sidecar exits', async t => {
  const home = mkdtempSync(join(tmpdir(), 'agy-update-rollback-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const paths = maintenancePaths(home);
  mkdirSync(dirname(paths.config), { recursive: true });
  atomicJson(paths.config, { plugins: {} });
  const root = fileURLToPath(new URL('../', import.meta.url));
  const previous = collectPackage(root);
  await installPlugin({ home, bundle: previous, stop: async () => {} });

  const candidate = structuredClone(previous);
  candidate.version = '9.9.9';
  for (const file of candidate.files) {
    if (!['package.json', 'package-lock.json', 'plugin.json', 'sidecars/inspector/sidecar.json', 'lib/native-client.js', 'lib/native-ui.js'].includes(file.path)) continue;
    const source = Buffer.from(file.data, 'base64').toString('utf8');
    const bytes = Buffer.from(source.replaceAll(previous.version, candidate.version));
    file.data = bytes.toString('base64');
    file.sha256 = sha256(bytes);
  }
  const bytes = encodePackage(candidate);
  const job = join(paths.data, 'jobs', 'renderer-rollback');
  mkdirSync(job, { recursive: true });
  const runtime = join(paths.data, 'runtime');
  const pid = process.pid + 1;
  let sidecarAlive = true;
  const probe = t.mock.method(process, 'kill', (checkedPid, signal) => {
    assert.equal(checkedPid, pid);
    assert.equal(signal, 0);
    if (!sidecarAlive) throw Object.assign(new Error('Sidecar exited'), { code: 'ESRCH' });
    return true;
  });
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, 'http://127.0.0.1:45679/health');
    throw new DOMException('Test health timeout', 'TimeoutError');
  });
  const verifyRenderer = t.mock.fn(async () => {
    assert.equal(probe.mock.callCount(), 1);
    await Promise.resolve();
    sidecarAlive = false;
    return { id: 'agy-powertools', version: candidate.version, healthy: true, verification: 'renderer' };
  });
  const plan = {
    format: 1, home, job, version: candidate.version,
    asset: {
      name: releaseName(candidate.version), sha256: sha256(bytes),
      url: 'https://github.com/test/project/releases/download/v9.9.9/package.bundle.gz'
    }
  };
  await assert.rejects(runUpdateJob(plan, {
    fetcher: async () => new Response(bytes),
    verify: async ({ paths: activePaths, version }) => {
      assert.equal(JSON.parse(readFileSync(join(activePaths.installed, 'plugin.json'), 'utf8')).version, candidate.version);
      mkdirSync(runtime, { recursive: true });
      writeFileSync(join(runtime, `${pid}-aced.json`), JSON.stringify({ id: 'agy-powertools', version, port: 45679, token: 'a'.repeat(48) }));
      return waitForRuntime(runtime, version, { timeout: 150, verifyRenderer });
    }
  }), error => error.rolledBack === true && /新版本未能正常启动/.test(error.message));
  assert.equal(verifyRenderer.mock.callCount(), 1);
  assert.equal((await updateStatus(home)).status, 'rolled-back');
  assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'), 'utf8')).version, previous.version);
  assert.equal(JSON.parse(readFileSync(paths.config, 'utf8')).plugins['agy-powertools'].enabled, true);
  assert.equal(existsSync(job), false);
});

test('createUpdateCheckStore clears localized release-notes miss cache when recordResult supplies localizedNotes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-update-miss-clear-'));
  try {
    let clock = 1_796_100_000_000;
    let fetchCount = 0;
    const fetcher = async () => {
      fetchCount++;
      return new Response('', { status: 404 });
    };
    const store = createUpdateCheckStore(dir, {
      now: () => clock,
      localizedMissTtlMs: 60_000
    });

    // Seed an available release without Japanese notes
    store.recordResult({
      status: 'available',
      version: '2.19.4',
      channel: 'stable',
      releaseUrl: 'https://github.com/owner/repo/releases/tag/v2.19.4',
      notes: 'English notes',
      canInstall: true
    }, { currentVersion: '2.19.3' });

    // First localizeNotes call misses (404) and populates miss cache
    const miss1 = await store.localizeNotes({ version: '2.19.4', language: 'ja', channel: 'stable', fetcher });
    assert.equal(miss1.notes, '');
    assert.equal(fetchCount, 1);

    // Second call within TTL hits miss cache without re-fetching
    const miss2 = await store.localizeNotes({ version: '2.19.4', language: 'ja', channel: 'stable', fetcher });
    assert.equal(miss2.notes, '');
    assert.equal(fetchCount, 1);

    // recordResult with Japanese notes must clear the miss entry for stable:2.19.4:ja
    store.recordResult({
      status: 'available',
      version: '2.19.4',
      channel: 'stable',
      releaseUrl: 'https://github.com/owner/repo/releases/tag/v2.19.4',
      notes: 'English notes',
      localizedNotes: { ja: '日本語リリースノート' },
      canInstall: true
    }, { currentVersion: '2.19.3' });

    // Remove persisted localizedNotes from disk to verify the in-memory miss cache was actually cleared
    const persisted = JSON.parse(readFileSync(join(dir, 'update-check.json'), 'utf8'));
    delete persisted.latest.localizedNotes;
    writeFileSync(join(dir, 'update-check.json'), JSON.stringify(persisted));

    const retry = await store.localizeNotes({ version: '2.19.4', language: 'ja', channel: 'stable', fetcher });
    assert.equal(retry.notes, '');
    assert.equal(fetchCount, 2, 'miss cache entry must have been cleared by recordResult');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


function automaticUpdateFixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'agy-auto-update-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const paths = maintenancePaths(home);
  const version = '2.99.0';
  const options = {
    currentVersion: '2.21.0', expectedVersion: version, home, attemptId: 'window-1', canStart: () => true,
    project: { githubUrl: 'https://github.com/owner/repo' },
    fetcher: async () => Response.json({
      tag_name: 'v' + version,
      assets: [{ name: releaseName(version), state: 'uploaded', digest: 'sha256:' + 'b'.repeat(64) }]
    }),
    launch: async () => assert.fail('unexpected worker launch')
  };
  const ready = planPath => {
    const plan = JSON.parse(readFileSync(planPath, 'utf8'));
    atomicJson(join(plan.job, 'worker-ready.json'), { nonce: plan.lockNonce, pid: process.pid });
    return plan;
  };
  return { home, paths, options, version, ready };
}

test('#582 cancelling during release verification unlocks without launching or publishing a job', async t => {
  const { home, paths, options } = automaticUpdateFixture(t);
  let enabled = true;
  const result = await startUpdate({
    ...options, canStart: () => enabled,
    fetcher: async () => {
      assert.equal(existsSync(join(paths.data, 'update.lock')), true);
      assert.equal((await startUpdate({ ...options, attemptId: 'window-2' })).status, 'skipped');
      enabled = false;
      return options.fetcher();
    }
  });
  assert.equal(enabled, false);
  assert.equal(result.status, 'skipped');
  assert.equal(existsSync(join(paths.data, 'update.lock')), false);
  assert.equal(existsSync(join(paths.data, 'jobs')), false);
  assert.equal((await updateStatus(home)).status, 'idle');
});

test('#582 Windows cancellation during handoff never grants permission to install', { skip: process.platform !== 'win32' }, async t => {
  const { home, paths, options, ready } = automaticUpdateFixture(t);
  let enabled = true, plan;
  const result = await startUpdate({
    ...options, canStart: () => enabled,
    launch: async (_script, planPath) => {
      plan = ready(planPath);
      enabled = false;
      return process.pid;
    }
  });
  assert.equal(result.status, 'skipped');
  assert.equal(existsSync(join(plan.job, 'worker-grant.json')), false);
  assert.equal(existsSync(plan.job), false);
  assert.equal(existsSync(join(paths.data, 'update.lock')), false);
  assert.equal((await updateStatus(home, '', options.attemptId)).status, 'skipped');
});

test('#582 only matching attempts see preparation, worker failure, timeout and completion', async t => {
  const { home, paths, options, version, ready } = automaticUpdateFixture(t);
  const { attemptId } = options;
  const scopedStatus = () => updateStatus(home, options.currentVersion, attemptId);
  let plan;
  const accepted = await startUpdate({ ...options, launch: async (_script, planPath) => {
    plan = ready(planPath);
    assert.equal(plan.attemptId, attemptId);
    assert.equal((await scopedStatus()).status, 'preparing');
    assert.equal((await updateStatus(home, '', 'window-2')).status, 'idle');
    return process.pid;
  } });
  assert.deepEqual(accepted, { status: 'preparing', version, attemptId });
  assert.equal((await startUpdate({ ...options, attemptId: 'window-2' })).status, 'skipped');
  await assert.rejects(runUpdateJob(plan, { fetcher: async () => {
    assert.equal((await scopedStatus()).status, 'downloading');
    return new Response('invalid bundle');
  } }), /安装包校验失败/);
  assert.equal((await scopedStatus()).status, 'failed');
  assert.equal((await updateStatus(home, '', 'window-2')).status, 'idle');
  const statePath = join(paths.data, 'update-state.json');
  atomicJson(statePath, { version, attemptId, status: 'installing', at: 0 });
  assert.deepEqual(await scopedStatus(), { version, attemptId, status: 'failed', error: '更新超时' });
  atomicJson(statePath, { version, attemptId, status: 'completed', at: Date.now() });
  assert.equal((await updateStatus(home, version, 'window-2')).status, 'idle');
  assert.equal((await updateStatus(home, version, attemptId)).status, 'completed');
  assert.equal((await startUpdate({ ...options, attemptId: 'window-2' })).status, 'skipped');
  assert.equal((await updateStatus(home, version)).status, 'idle');
});

function workerFixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'agy-update-worker-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const paths = maintenancePaths(home);
  const job = join(paths.data, 'jobs', 'test');
  const planPath = join(job, 'plan.json');
  const plan = { home, expectedRoot: paths.root, job, lockNonce: 'nonce' };
  atomicJson(planPath, plan);
  atomicJson(join(paths.data, 'update.lock'), { pid: process.pid, nonce: plan.lockNonce });
  return { home, paths, planPath, plan, job };
}

test('Windows update launches static cmd via Explorer with Node fallback and waits for the matching ready file', async t => {
  const { home, paths, planPath, job, plan } = workerFixture(t);
  const bootstrapScripts = join(job, 'bootstrap', 'scripts');
  mkdirSync(bootstrapScripts, { recursive: true });
  const scriptPath = join(bootstrapScripts, 'update-worker.mjs');
  const cmdPath = join(bootstrapScripts, 'run-update-worker.cmd');
  writeFileSync(scriptPath, '');
  writeFileSync(cmdPath, '@echo off\r\n');
  writeFileSync(join(paths.data, 'update-worker.log'), 'Error: stale previous log\n');

  // 1. Stale ready nonce times out across explorer-cmd and node-worker fallback without touching PowerShell
  const calls = [];
  let workerStderr = '';
  const spawnProcess = (command, args, options) => {
    calls.push({ command, args, options });
    assert.doesNotMatch(command, /powershell/i);
    assert.equal(options.windowsHide, true);
    assert.equal(options.detached, true);
    if (workerStderr && command === process.execPath) {
      writeFileSync(join(paths.data, 'update-worker.log'), workerStderr);
    }
    const child = new EventEmitter();
    child.unref = () => {};
    queueMicrotask(() => child.emit('exit', 0));
    return child;
  };
  const launch = (opts = {}) => launchWindowsUpdateWorker(scriptPath, planPath, home, {
    spawnProcess, timeoutMs: 260, env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      AGY_UPDATE_FROM_CMD: '1',
      AGY_UPDATE_ALLOW_GIT_HOME: '1',
      NODE_OPTIONS: '--inspect',
      ANTIGRAVITY_CSRF_TOKEN: 'secret'
    }, ...opts
  });
  atomicJson(join(job, 'worker-ready.json'), { pid: 1234, nonce: 'stale-job' });
  await assert.rejects(launch(), /启动确认超时.*可能被安全软件拦截.*install\.ps1/);
  assert.equal(calls.length, 2);
  assert.match(calls[0].command, /explorer\.exe$/i);
  assert.deepEqual(calls[0].args, [cmdPath]);
  assert.equal(calls[0].options.env.ELECTRON_RUN_AS_NODE, undefined);
  assert.equal(calls[0].options.env.AGY_UPDATE_FROM_CMD, undefined);
  assert.equal(calls[0].options.env.AGY_UPDATE_DETACH_SELF, undefined);
  assert.equal(calls[0].options.env.AGY_UPDATE_ALLOW_GIT_HOME, '1');
  assert.equal(calls[0].options.env.ANTIGRAVITY_CSRF_TOKEN, undefined);
  assert.equal(calls[1].command, process.execPath);
  assert.deepEqual(calls[1].args, [scriptPath, planPath]);
  assert.equal(calls[1].options.env.ELECTRON_RUN_AS_NODE, '1');
  assert.equal(calls[1].options.env.NODE_USE_ENV_PROXY, '0');
  assert.equal(calls[1].options.env.AGY_UPDATE_DETACH_SELF, '1');
  assert.equal(calls[1].options.env.AGY_UPDATE_FROM_CMD, undefined);
  assert.equal(calls[1].options.env.AGY_UPDATE_ALLOW_GIT_HOME, '1');
  assert.equal(calls[1].options.env.NODE_OPTIONS, undefined);
  assert.equal(calls[1].options.env.ANTIGRAVITY_CSRF_TOKEN, undefined);

  // 2. Worker log diagnostic replaces generic AV hint when startup writes stderr
  workerStderr = 'Error: custom bootstrap failure\n';
  await assert.rejects(launch({ useExplorerCmd: false }), /启动确认超时: Error: custom bootstrap failure/);
  workerStderr = '';

  // 3. Matching ready file succeeds on first explorer-cmd attempt
  calls.length = 0;
  const active = launch();
  atomicJson(join(job, 'worker-ready.json'), { pid: 1234, nonce: plan.lockNonce });
  assert.equal(await active, 1234);
  assert.equal(calls.length, 1);
  assert.match(calls[0].command, /explorer\.exe$/i);
});

test('runUpdateWorkerCli enforces Node >= 22.13, detaches hidden supervisor on Windows, and recovers crashed workers', async t => {
  assert.equal(isSupportedUpdateNodeVersion('v18.20.4'), false);
  assert.equal(isSupportedUpdateNodeVersion('20.12.2'), false);
  assert.equal(isSupportedUpdateNodeVersion('22.12.0'), false);
  assert.equal(isSupportedUpdateNodeVersion('v22.13.0'), true);
  assert.equal(isSupportedUpdateNodeVersion('24.1.0'), true);

  const scriptPath = resolve('scripts/update-worker.mjs');
  const { planPath, paths } = workerFixture(t);

  // 1. Old Node version exits 72 immediately without detaching or reading plan
  const rejectSpawn = t.mock.fn(() => { throw new Error('must not spawn on old Node'); });
  const oldCode = await runUpdateWorkerCli(scriptPath, {
    planPath, platform: 'win32', nodeVersion: '20.11.1',
    env: { AGY_UPDATE_FROM_CMD: '1' }, spawnProcess: rejectSpawn
  });
  assert.equal(oldCode, 72);
  assert.equal(rejectSpawn.mock.callCount(), 0);

  // 2. AGY_UPDATE_FROM_CMD and AGY_UPDATE_DETACH_SELF detach a hidden --supervise child and exit 0 immediately
  for (const flag of ['AGY_UPDATE_FROM_CMD', 'AGY_UPDATE_DETACH_SELF']) {
    const unref = t.mock.fn();
    const spawnProcess = t.mock.fn(() => ({ pid: 4321, once: () => {}, unref }));
    const exitProcess = t.mock.fn();
    const supervise = t.mock.fn();
    const code = await runUpdateWorkerCli(scriptPath, {
      planPath, platform: 'win32', nodeVersion: '22.14.0',
      env: { [flag]: '1', ELECTRON_RUN_AS_NODE: '1' },
      execPath: process.execPath, spawnProcess, supervise, exitProcess
    });
    assert.equal(code, 0);
    assert.equal(spawnProcess.mock.callCount(), 1);
    assert.deepEqual(spawnProcess.mock.calls[0].arguments, [
      process.execPath,
      [scriptPath, planPath, '--supervise'],
      { cwd: tmpdir(), detached: true, stdio: 'ignore', windowsHide: true, env: { ELECTRON_RUN_AS_NODE: '1' } }
    ]);
    assert.equal(unref.mock.callCount(), 1);
    assert.deepEqual(exitProcess.mock.calls.map(c => c.arguments), [[0]]);
    assert.equal(supervise.mock.callCount(), 0);
  }

  // 3. Detached spawn failure falls back inline to supervisor
  const inlineSupervise = t.mock.fn(async () => 0);
  const inlineExit = t.mock.fn();
  const fallbackCode = await runUpdateWorkerCli(scriptPath, {
    planPath, platform: 'win32', nodeVersion: '22.14.0',
    env: { AGY_UPDATE_DETACH_SELF: '1', ELECTRON_RUN_AS_NODE: '1' },
    spawnProcess: () => ({ once: () => {} }),
    supervise: inlineSupervise,
    exitProcess: inlineExit
  });
  assert.equal(fallbackCode, 0);
  assert.equal(inlineExit.mock.callCount(), 0);
  assert.equal(inlineSupervise.mock.callCount(), 1);

  // 4. --supervise redirects worker stderr to update-worker.log and runs recoverJob if plan.json remains
  const recoveredCalls = [];
  const supCode = await runUpdateWorkerCli(scriptPath, {
    planPath, mode: '--supervise', platform: 'win32', nodeVersion: '22.14.0',
    env: { ELECTRON_RUN_AS_NODE: '1' },
    spawnProcess: (_cmd, _args, opts) => {
      if (typeof opts.stdio?.[2] === 'number') {
        writeFileSync(opts.stdio[2], 'Error: simulated worker crash\n');
      }
      const child = new EventEmitter();
      queueMicrotask(() => {
        child.emit('spawn');
        child.emit('exit', 1);
      });
      return child;
    },
    recoverJob: async (p, pp) => { recoveredCalls.push([p.lockNonce, pp]); }
  });
  assert.equal(supCode, 1);
  assert.deepEqual(recoveredCalls, [['nonce', planPath]]);
  assert.match(readFileSync(join(paths.data, 'update-worker.log'), 'utf8'), /Error: simulated worker crash/);
});

test('run-update-worker.cmd sets AGY_UPDATE_FROM_CMD and falls through past unsupported PATH node or broken agy-node.cmd', { skip: process.platform !== 'win32' }, t => {
  const cmdSource = readFileSync(new URL('../scripts/run-update-worker.cmd', import.meta.url), 'utf8');
  assert.match(cmdSource, /^set "AGY_UPDATE_FROM_CMD=1"/m);

  const { job, planPath } = workerFixture(t);
  const bootstrapScripts = join(job, 'bootstrap', 'scripts');
  mkdirSync(bootstrapScripts, { recursive: true });
  const cmdPath = join(bootstrapScripts, 'run-update-worker.cmd');
  const workerPath = join(bootstrapScripts, 'update-worker.mjs');
  const markerPath = join(job, 'selected-runtime.txt');
  writeFileSync(cmdPath, cmdSource);
  writeFileSync(workerPath, `
    import { rmSync, writeFileSync } from 'node:fs';
    writeFileSync(${JSON.stringify(markerPath)}, JSON.stringify({
      fromCmd: process.env.AGY_UPDATE_FROM_CMD,
      plan: process.argv[2]
    }));
    rmSync(process.argv[2], { force: true });
  `);

  // Broken agy-node.cmd (e.g. non-ASCII Windows username) must not abort before Antigravity.exe fallback
  const fakeAppData = join(job, 'fake-appdata');
  const fakeLocalAppData = join(job, 'fake-localappdata');
  const fakeProgramFiles = join(job, 'fake-progfiles');
  mkdirSync(join(fakeAppData, 'Antigravity', 'bin'), { recursive: true });
  mkdirSync(join(fakeLocalAppData, 'Programs', 'antigravity'), { recursive: true });
  mkdirSync(fakeProgramFiles, { recursive: true });
  writeFileSync(join(fakeAppData, 'Antigravity', 'bin', 'agy-node.cmd'), '@exit /b 1\r\n');

  const targetExe = join(fakeLocalAppData, 'Programs', 'antigravity', 'Antigravity.exe');
  try {
    linkSync(process.execPath, targetExe);
  } catch {
    copyFileSync(process.execPath, targetExe);
  }
  const sysRoot = process.env.SystemRoot || 'C:\\Windows';

  const run = spawnSync(join(sysRoot, 'System32', 'cmd.exe'), ['/d', '/s', '/c', `""${cmdPath}" "${planPath}""`], {
    encoding: 'utf8',
    windowsHide: true,
    windowsVerbatimArguments: true,
    env: {
      SystemRoot: sysRoot,
      ComSpec: join(sysRoot, 'System32', 'cmd.exe'),
      PATH: join(sysRoot, 'System32'),
      TEMP: tmpdir(),
      APPDATA: fakeAppData,
      LOCALAPPDATA: fakeLocalAppData,
      ProgramFiles: fakeProgramFiles,
      'ProgramFiles(x86)': fakeProgramFiles
    }
  });
  assert.equal(run.status, 0, run.stderr || run.stdout);
  assert.equal(existsSync(markerPath), true, 'must fall through broken agy-node.cmd to Antigravity.exe');
  const recorded = JSON.parse(readFileSync(markerPath, 'utf8'));
  assert.equal(recorded.fromCmd, '1');
});

test('live Windows double-forked update node-worker survives ancestor taskkill /T /F (Antigravity 2.38+)', { skip: process.platform !== 'win32' }, async t => {
  const { home, paths, job, planPath, plan } = workerFixture(t);
  const managerUrl = new URL('../lib/update-manager.mjs', import.meta.url).href;
  const bootstrapScripts = join(job, 'bootstrap', 'scripts');
  mkdirSync(bootstrapScripts, { recursive: true });
  const survivedFile = join(job, 'survived.txt');
  const workerScript = join(bootstrapScripts, 'update-worker.mjs');
  writeFileSync(workerScript, `
    import { rmSync, writeFileSync } from 'node:fs';
    import { fileURLToPath } from 'node:url';
    import { awaitUpdateWorkerGrant, runUpdateWorkerCli } from ${JSON.stringify(managerUrl)};
    const code = await runUpdateWorkerCli(fileURLToPath(import.meta.url), {
      runJob: async () => {
        await new Promise(r => setTimeout(r, 900));
        writeFileSync(${JSON.stringify(survivedFile)}, 'survived');
        rmSync(${JSON.stringify(planPath)}, { force: true });
      },
      awaitGrant: awaitUpdateWorkerGrant
    });
    if (code !== 0) process.exitCode = code;
  `);

  const pidOutFile = join(job, 'launched-worker.pid');
  const sidecar = spawn(process.execPath, ['--input-type=module', '-e', `
    import { writeFileSync } from 'node:fs';
    import { launchWindowsUpdateWorker } from ${JSON.stringify(managerUrl)};
    const pid = await launchWindowsUpdateWorker(${JSON.stringify(workerScript)}, ${JSON.stringify(planPath)}, ${JSON.stringify(home)}, {
      useExplorerCmd: false, timeoutMs: 8000
    });
    writeFileSync(${JSON.stringify(pidOutFile)}, String(pid));
    setInterval(() => {}, 1000);
  `], { stdio: 'ignore', windowsHide: true });

  let workerPid = 0;
  try {
    const deadline = Date.now() + 8000;
    while (!existsSync(pidOutFile) && Date.now() < deadline) {
      await new Promise(r => setTimeout(r, 40));
    }
    assert.equal(existsSync(pidOutFile), true, 'double-forked update worker must write ready handshake');
    workerPid = Number(readFileSync(pidOutFile, 'utf8').trim());
    assert.ok(Number.isInteger(workerPid) && workerPid > 0);
    atomicJson(join(paths.data, 'update.lock'), { pid: workerPid, nonce: plan.lockNonce });
    atomicJson(join(job, 'worker-grant.json'), { pid: workerPid, nonce: plan.lockNonce });

    await new Promise(r => setTimeout(r, 150));
    spawnSync('taskkill.exe', ['/PID', String(sidecar.pid), '/T', '/F'], { windowsHide: true });

    const doneDeadline = Date.now() + 6000;
    while (!existsSync(survivedFile) && Date.now() < doneDeadline) {
      await new Promise(r => setTimeout(r, 50));
    }
    assert.equal(existsSync(survivedFile), true, 'update worker must survive sidecar taskkill /T /F');
    assert.equal(readFileSync(survivedFile, 'utf8'), 'survived');
  } finally {
    try { process.kill(sidecar.pid); } catch {}
    if (workerPid) try { process.kill(workerPid); } catch {}
  }
});

test('Windows Explorer worker detaches from cmd immediately and runs outside the launching process Job Object', { skip: process.platform !== 'win32' }, async t => {
  const { home, planPath, job, paths, plan } = workerFixture(t);
  const managerUrl = new URL('../lib/update-manager.mjs', import.meta.url).href;
  const bootstrapScripts = join(job, 'bootstrap', 'scripts');
  mkdirSync(bootstrapScripts, { recursive: true });
  const worker = join(bootstrapScripts, 'update-worker.mjs');
  writeFileSync(
    join(bootstrapScripts, 'run-update-worker.cmd'),
    readFileSync(new URL('../scripts/run-update-worker.cmd', import.meta.url), 'utf8')
  );
  const launcher = join(job, 'job-smoke-launcher.mjs');
  const harness = join(job, 'job-smoke.ps1');
  writeFileSync(worker, `
    import { rmSync } from 'node:fs';
    import { fileURLToPath } from 'node:url';
    import { awaitUpdateWorkerGrant, runUpdateWorkerCli } from ${JSON.stringify(managerUrl)};
    const code = await runUpdateWorkerCli(fileURLToPath(import.meta.url), {
      awaitGrant: p => awaitUpdateWorkerGrant(p, process.argv[2], { timeoutMs: 6000 }),
      runJob: async () => { rmSync(process.argv[2], { force: true }); }
    });
    if (code !== 0) process.exitCode = code;
  `);
  writeFileSync(launcher, `
    import { launchWindowsUpdateWorker } from ${JSON.stringify(managerUrl)};
    const pid = await launchWindowsUpdateWorker(${JSON.stringify(worker)}, ${JSON.stringify(planPath)}, ${JSON.stringify(home)});
    console.log(pid);
  `);
  writeFileSync(harness, String.raw`
param([string]$NodeExe, [string]$Launcher)
$ErrorActionPreference = 'Stop'
try {
  $shell = New-Object -ComObject Shell.Application
  if ($null -eq $shell.Windows().FindWindowSW(0, 0, 8, [ref]0, 1)) { exit 77 }
} catch { exit 77 }
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class UpdateSmokeJob {
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern IntPtr CreateJobObject(IntPtr attributes, string name);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool IsProcessInJob(IntPtr process, IntPtr job, out bool member);
  [DllImport("kernel32.dll")]
  public static extern bool CloseHandle(IntPtr handle);
}
'@
$jobHandle = [UpdateSmokeJob]::CreateJobObject([IntPtr]::Zero, $null)
if ($jobHandle -eq [IntPtr]::Zero) { throw 'Could not create the test Job Object' }
try {
  $current = Get-Process -Id $PID
  if (-not [UpdateSmokeJob]::AssignProcessToJobObject($jobHandle, $current.Handle)) { exit 78 }
  $workerPid = & $NodeExe $Launcher
  if ($LASTEXITCODE -ne 0) { throw 'Update worker launch failed' }
  $worker = Get-Process -Id ([int]$workerPid)
  $member = $false
  if (-not [UpdateSmokeJob]::IsProcessInJob($worker.Handle, $jobHandle, [ref]$member)) {
    throw 'Could not query the worker Job Object membership'
  }
  if ($member) { throw 'Explorer worker inherited the launching Job Object' }
  Write-Output $workerPid
} finally {
  [void][UpdateSmokeJob]::CloseHandle($jobHandle)
}
`);
  const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const result = spawnSync(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', harness, process.execPath, launcher], {
    encoding: 'utf8', windowsHide: true, timeout: 25000
  });
  if (result.status === 77) return t.skip('No interactive Explorer desktop in this session');
  if (result.status === 78) return t.skip('The runner disallows a nested Job Object');
  const logPath = join(paths.data, 'update-worker.log');
  const log = existsSync(logPath) ? readFileSync(logPath, 'utf8') : '';
  assert.equal(result.status, 0, [result.error?.message, result.stderr, log].filter(Boolean).join('\n'));
  const workerPid = Number(result.stdout.trim());
  assert.ok(Number.isInteger(workerPid) && workerPid > 0);
  atomicJson(join(paths.data, 'update.lock'), { pid: workerPid, nonce: plan.lockNonce });
  atomicJson(join(job, 'worker-grant.json'), { pid: workerPid, nonce: plan.lockNonce });
  for (let attempt = 0; attempt < 80; attempt++) {
    try { process.kill(workerPid, 0); } catch (error) {
      if (error.code !== 'ESRCH') throw error;
      assert.equal(existsSync(planPath), false, 'The smoke worker must consume the grant before exiting');
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.fail('The smoke worker did not exit after the grant');
});

test('worker waits for a matching grant and checks that it owns the lock before running', async t => {
  const { job, planPath, plan, paths } = workerFixture(t);
  const grant = join(job, 'worker-grant.json');
  atomicJson(grant, { pid: process.pid, nonce: 'stale-grant' });
  await assert.rejects(awaitUpdateWorkerGrant(plan, planPath, { timeoutMs: 60 }), /启动确认超时/);
  assert.deepEqual(JSON.parse(readFileSync(join(job, 'worker-ready.json'), 'utf8')), { nonce: plan.lockNonce, pid: process.pid });
  atomicJson(grant, { pid: process.pid, nonce: plan.lockNonce });
  atomicJson(join(paths.data, 'update.lock'), { pid: process.pid + 1, nonce: plan.lockNonce });
  await assert.rejects(awaitUpdateWorkerGrant(plan, planPath), /任务已失效/);
  atomicJson(join(paths.data, 'update.lock'), { pid: process.pid, nonce: plan.lockNonce });
  await awaitUpdateWorkerGrant(plan, planPath);
  if (process.platform === 'win32') {
    const shortRes = spawnSync('cmd.exe', ['/d', '/c', `for %I in ("${planPath}") do @echo %~sI`], {
      encoding: 'utf8', windowsHide: true, windowsVerbatimArguments: true
    });
    const shortPlanPath = shortRes.status === 0 ? shortRes.stdout.trim() : '';
    if (shortPlanPath) await awaitUpdateWorkerGrant(plan, shortPlanPath);
  }
});

test('failed Windows handoff leaves the registration enabled and releases the update lock', { skip: process.platform !== 'win32' }, async t => {
  const { home, paths } = workerFixture(t);
  rmSync(join(paths.data, 'update.lock'));
  const registration = { plugins: { 'agy-powertools': { enabled: true } } };
  atomicJson(paths.config, registration);
  const version = '2.17.1';
  const releaseBase = `https://github.com/owner/repo/releases/download/v${version}/`;
  const name = releaseName(version);
  let launched = false;
  await assert.rejects(startUpdate({
    currentVersion: '2.16.3', expectedVersion: version, home,
    project: { githubUrl: 'https://github.com/owner/repo' },
    fetcher: async url => {
      if (url.startsWith('https://api.github.com/')) return new Response('', { status: 403 });
      if (url.endsWith('/latest')) return new Response(null, { status: 302, headers: { location: `https://github.com/owner/repo/releases/tag/v${version}` } });
      if (url === releaseBase + name + '.sha256') return new Response(`${'b'.repeat(64)}  ${name}\n`);
      if (url === releaseBase + name) return new Response(null, { status: 200 });
      throw Error(`Unexpected URL: ${url}`);
    },
    launch: async script => {
      launched = true;
      // The staged worker and its complete module graph must load before it can acknowledge.
      const result = spawnSync(process.execPath, [script], { encoding: 'utf8', windowsHide: true });
      assert.equal(result.status, 1);
      assert.doesNotMatch(result.stderr, /ERR_MODULE_NOT_FOUND/);
      return process.pid;
    }
  }), /worker-ready\.json/);
  assert.equal(launched, true);
  assert.deepEqual(JSON.parse(readFileSync(paths.config, 'utf8')), registration);
  assert.equal(existsSync(join(paths.data, 'update.lock')), false);
  assert.equal((await updateStatus(home)).status, 'failed');
});

test('status restores the prior registration and installation after the installer dies while disabled', async t => {
  const { home, paths } = workerFixture(t);
  const registration = { plugins: { 'agy-powertools': { enabled: true, extra: 'kept' }, other: { enabled: false } } };
  atomicJson(paths.config, registration);
  atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: '2.16.3' });
  atomicJson(join(paths.data, 'update-state.json'), { status: 'installing', version: '2.17.1', at: Date.now() });
  const lifecycleUrl = new URL('../lib/lifecycle.mjs', import.meta.url).href;
  const source = fileURLToPath(new URL('../', import.meta.url));
  const interrupted = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { installPlugin } from ${JSON.stringify(lifecycleUrl)};
    await installPlugin({ home: ${JSON.stringify(home)}, source: ${JSON.stringify(source)},
      recoverOnInterrupt: true, stop: () => process.exit(71) });
  `], { encoding: 'utf8', windowsHide: true });
  assert.equal(interrupted.status, 71, interrupted.stderr);
  assert.equal(JSON.parse(readFileSync(paths.config, 'utf8')).plugins['agy-powertools'].enabled, false);
  const markerPath = join(paths.data, 'install-recovery.json');
  const marker = JSON.parse(readFileSync(markerPath, 'utf8'));
  assert.match(marker.id, /^[0-9a-f-]{36}$/);
  assert.equal(marker.phase, 'replacing');
  assert.equal((await updateStatus(home)).status, 'rolled-back');
  assert.deepEqual(JSON.parse(readFileSync(paths.config, 'utf8')), registration);
  assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'), 'utf8')).version, '2.16.3');
  assert.equal(existsSync(markerPath), false);
  assert.equal(existsSync(join(paths.data, 'maintenance.lock')), false);
});

test('an installer that exits during verification leaves its enabled candidate recoverable', async t => {
  for (const legacy of [false, true]) {
    await t.test(legacy ? 'supervisor with a legacy marker' : 'status with a verifying marker', async t => {
      const { home, paths, plan, planPath, job } = workerFixture(t);
      const registration = { plugins: { 'agy-powertools': { enabled: false, extra: 'kept' }, other: { enabled: true } } };
      atomicJson(paths.config, registration);
      atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: '1.0.0' });
      writeFileSync(join(paths.installed, 'old-only.txt'), 'previous installation');
      const source = fileURLToPath(new URL('../', import.meta.url));
      const { version } = JSON.parse(readFileSync(join(source, 'plugin.json'), 'utf8'));
      const lifecycleUrl = new URL('../lib/lifecycle.mjs', import.meta.url).href;
      atomicJson(join(paths.data, 'update-state.json'), { status: 'installing', version, at: Date.now() });
      const interrupted = spawnSync(process.execPath, ['--input-type=module', '-e', `
        import { installPlugin } from ${JSON.stringify(lifecycleUrl)};
        await installPlugin({ home: ${JSON.stringify(home)}, source: ${JSON.stringify(source)},
          recoverOnInterrupt: true, stop: async () => {}, verify: () => process.exit(71) });
      `], { encoding: 'utf8', windowsHide: true });
      assert.equal(interrupted.status, 71, interrupted.stderr);
      assert.deepEqual(JSON.parse(readFileSync(paths.config, 'utf8')).plugins['agy-powertools'], { enabled: true, extra: 'kept' });
      assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'), 'utf8')).version, version);
      assert.equal(existsSync(join(paths.installed, 'old-only.txt')), false);
      const markerPath = join(paths.data, 'install-recovery.json');
      const marker = JSON.parse(readFileSync(markerPath, 'utf8'));

      if (legacy) {
        delete marker.phase;
        atomicJson(markerPath, marker);
        atomicJson(join(paths.data, 'update.lock'), { pid: interrupted.pid, nonce: plan.lockNonce });
        await recoverUpdateJob({ ...plan, version }, planPath);
        assert.equal(existsSync(job), false);
        assert.equal(existsSync(join(paths.data, 'update.lock')), false);
      }

      const state = await updateStatus(home);
      assert.equal(state.status, 'rolled-back');
      assert.equal(state.version, version);
      assert.deepEqual(JSON.parse(readFileSync(paths.config, 'utf8')), registration);
      assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'), 'utf8')).version, '1.0.0');
      assert.equal(readFileSync(join(paths.installed, 'old-only.txt'), 'utf8'), 'previous installation');
      assert.equal(existsSync(join(paths.installed, 'lib', 'native-host.mjs')), false);
      assert.equal(existsSync(markerPath), false);
      assert.equal(existsSync(join(paths.data, 'maintenance.lock')), false);
      if (!legacy) assert.equal(marker.phase, 'verifying');
    });
  }
});

test('Issue #693: host-managed updateStatus schedules detached recovery for verifying installs and stays passive during live installation', async t => {
  const home = mkdtempSync(join(tmpdir(), 'agy-host-recovery-'));
  t.after(() => { markHostManagedSidecar(false); rmSync(home, { recursive: true, force: true }); });
  const paths = maintenancePaths(home);
  const id = '11111111-2222-3333-4444-555555555555';
  const backup = join(paths.data, 'backups', id, 'plugin');
  const marker = join(paths.data, 'install-recovery.json');
  const previous = { enabled: true, extra: 'kept' };
  atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: true, extra: 'candidate' }, other: { enabled: true } } });
  atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: '2.99.0' });
  writeFileSync(join(paths.installed, 'candidate.txt'), 'candidate');
  atomicJson(join(backup, 'plugin.json'), { name: 'agy-powertools', version: '2.21.0' });
  writeFileSync(join(backup, 'previous.txt'), 'previous');
  atomicJson(marker, { id, previous, replacement: 'directory', hadInstallation: true, phase: 'verifying' });
  atomicJson(join(paths.data, 'update-state.json'), { status: 'installing', version: '2.99.0', attemptId: 'attempt-1', at: Date.now() - 10_000 });
  atomicJson(join(paths.data, 'update.lock'), { pid: 999999999, nonce: 'dead-update-worker', startedAt: Date.now() - 1000 });
  atomicJson(join(paths.data, 'maintenance.lock'), { pid: 999999999, nonce: 'stale-maintenance', startedAt: Date.now() - 1000 });

  let captured;
  const scheduledEvents = [];
  markHostManagedSidecar(true);
  const configBefore = readFileSync(paths.config, 'utf8');
  const status = await updateStatus(home, '', undefined, {
    platform: 'linux',
    onRecoveryScheduled: info => scheduledEvents.push(info),
    launch: async (script, planPath, launchHome) => {
      captured = { script, planPath, launchHome, plan: JSON.parse(readFileSync(planPath, 'utf8')) };
      return process.pid;
    }
  });
  assert.ok(captured, 'detached install recovery must be scheduled');
  assert.equal(captured.launchHome, home);
  assert.equal(captured.script, join(captured.plan.job, 'bootstrap', 'scripts', 'update-worker.mjs'));
  assert.equal(existsSync(captured.script), true);
  assert.equal(existsSync(join(captured.plan.job, 'bootstrap', 'lib', 'update-manager.mjs')), true);
  assert.equal(captured.plan.format, 1);
  assert.equal(captured.plan.kind, 'recover-install');
  assert.equal(captured.plan.home, paths.home);
  assert.equal(captured.plan.expectedRoot, paths.root);
  assert.equal(captured.plan.expectedAppRoot, paths.appRoot);
  assert.equal(captured.plan.version, '2.99.0');
  assert.equal(captured.plan.attemptId, 'attempt-1');
  const lock = JSON.parse(readFileSync(join(paths.data, 'update.lock'), 'utf8'));
  assert.equal(lock.nonce, captured.plan.lockNonce);
  assert.equal(lock.pid, process.pid);
  assert.equal(readFileSync(paths.config, 'utf8'), configBefore, 'config.json must not be disabled in-process');
  assert.equal(JSON.parse(readFileSync(paths.config, 'utf8')).plugins['agy-powertools'].enabled, true);
  assert.equal(existsSync(marker), true);
  assert.equal(existsSync(join(paths.data, 'maintenance.lock')), false);
  assert.equal(status.status, 'installing');
  assert.equal(scheduledEvents.length, 1);
  assert.equal(scheduledEvents[0].scheduled, true);
  assert.equal(scheduledEvents[0].pid, process.pid);
});

test('Issue #693: host-managed updateStatus does not schedule recovery while maintenance.lock has a live owner', async t => {
  const home = mkdtempSync(join(tmpdir(), 'agy-host-live-'));
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true });
  await new Promise((resolveSpawn, rejectSpawn) => {
    child.once('spawn', resolveSpawn);
    child.once('error', rejectSpawn);
  });
  t.after(async () => {
    markHostManagedSidecar(false);
    const exited = new Promise(resolveExit => child.once('exit', resolveExit));
    child.kill();
    await exited;
    rmSync(home, { recursive: true, force: true });
  });
  const paths = maintenancePaths(home);
  const id = '11111111-2222-3333-4444-555555555555';
  const backup = join(paths.data, 'backups', id, 'plugin');
  const marker = join(paths.data, 'install-recovery.json');
  atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: true, extra: 'candidate' } } });
  atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: '2.99.0' });
  atomicJson(join(backup, 'plugin.json'), { name: 'agy-powertools', version: '2.21.0' });
  atomicJson(marker, { id, previous: { enabled: true, extra: 'kept' }, replacement: 'directory', hadInstallation: true, phase: 'verifying' });
  atomicJson(join(paths.data, 'update-state.json'), { status: 'installing', version: '2.99.0', at: Date.now() - 10_000 });
  atomicJson(join(paths.data, 'maintenance.lock'), { pid: child.pid, nonce: 'live-maintenance', startedAt: Date.now() });
  atomicJson(join(paths.data, 'update.lock'), { pid: child.pid, nonce: 'live-update', startedAt: Date.now() });
  const launch = t.mock.fn(async () => { throw Error('must not schedule recovery during live installation'); });

  markHostManagedSidecar(true);
  assert.equal(isMaintenanceLockBusy(paths), true);
  assert.equal(inspectPendingInstallRecovery(paths).needsRollback, true);
  let recoveryNotified = false;
  const status = await updateStatus(home, '', undefined, {
    platform: 'linux',
    launch,
    onRecoveryScheduled: () => { recoveryNotified = true; }
  });
  assert.equal(status.status, 'installing');
  assert.equal(launch.mock.callCount(), 0);
  assert.equal(recoveryNotified, false);
  assert.equal(JSON.parse(readFileSync(paths.config, 'utf8')).plugins['agy-powertools'].enabled, true);
  assert.equal(existsSync(marker), true);
  assert.deepEqual(await scheduleDetachedInstallRecovery(home, { platform: 'linux', launch }), { scheduled: false, reason: 'busy' });
  assert.equal(launch.mock.callCount(), 0);
  rmSync(join(paths.data, 'maintenance.lock'));
  assert.deepEqual(await scheduleDetachedInstallRecovery(home, { platform: 'linux', launch }), { scheduled: false, reason: 'busy' });
  assert.equal(launch.mock.callCount(), 0);
});

test('Issue #693: detached recovery worker rolls back an interrupted verifying install in a real child process', async t => {
  const home = mkdtempSync(join(tmpdir(), 'agy-detached-recovery-'));
  t.after(() => { markHostManagedSidecar(false); rmSync(home, { recursive: true, force: true }); });
  const paths = maintenancePaths(home);
  const id = '11111111-2222-3333-4444-555555555555';
  const backup = join(paths.data, 'backups', id, 'plugin');
  const marker = join(paths.data, 'install-recovery.json');
  const previous = { enabled: true, extra: 'kept' };
  atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: true, extra: 'candidate' }, other: { enabled: true } } });
  atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: '2.99.0' });
  writeFileSync(join(paths.installed, 'candidate.txt'), 'candidate');
  atomicJson(join(backup, 'plugin.json'), { name: 'agy-powertools', version: '2.21.0' });
  writeFileSync(join(backup, 'previous.txt'), 'previous');
  atomicJson(marker, { id, previous, replacement: 'directory', hadInstallation: true, phase: 'verifying' });
  atomicJson(join(paths.data, 'update-state.json'), { status: 'installing', version: '2.99.0', attemptId: 'recover-attempt', at: Date.now() });

  let captured;
  markHostManagedSidecar(true);
  const scheduled = await scheduleDetachedInstallRecovery(home, {
    platform: 'linux',
    launch: async (script, planPath) => {
      captured = { script, planPath, plan: JSON.parse(readFileSync(planPath, 'utf8')) };
      return process.pid;
    }
  });
  assert.equal(scheduled.scheduled, true);
  assert.equal(existsSync(captured.plan.job), true);
  const managerUrl = pathToFileURL(join(captured.plan.job, 'bootstrap', 'lib', 'update-manager.mjs')).href;
  const harness = join(home, 'recovery-harness.mjs');
  writeFileSync(harness, `
    import { runUpdateWorkerCli } from ${JSON.stringify(managerUrl)};
    process.exitCode = await runUpdateWorkerCli(process.argv[1], {
      planPath: ${JSON.stringify(captured.planPath)},
      platform: 'linux',
      env: process.env,
      awaitGrant: async () => {}
    });
  `);
  const logPath = join(home, 'recovery-child.log');
  const logFd = openSync(logPath, 'w');
  let exitCode;
  try {
    exitCode = await new Promise((resolveExit, rejectExit) => {
      const child = spawn(process.execPath, [harness, captured.script], { stdio: ['ignore', 'ignore', logFd], windowsHide: true });
      child.once('error', rejectExit);
      child.once('exit', code => resolveExit(code));
    });
  } finally {
    closeSync(logFd);
  }
  assert.equal(exitCode, 0, existsSync(logPath) ? readFileSync(logPath, 'utf8') : 'recovery child failed');
  assert.deepEqual(JSON.parse(readFileSync(paths.config, 'utf8')).plugins['agy-powertools'], previous);
  assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'), 'utf8')).version, '2.21.0');
  assert.equal(readFileSync(join(paths.installed, 'previous.txt'), 'utf8'), 'previous');
  assert.equal(existsSync(join(paths.installed, 'candidate.txt')), false);
  assert.equal(existsSync(marker), false);
  const state = JSON.parse(readFileSync(join(paths.data, 'update-state.json'), 'utf8'));
  assert.equal(state.status, 'rolled-back');
  assert.equal(state.version, '2.99.0');
  assert.equal(state.attemptId, 'recover-attempt');
  assert.equal(state.error, '已恢复中断的安装');
  assert.equal(existsSync(join(paths.data, 'update.lock')), false);
  assert.equal(existsSync(join(paths.data, 'maintenance.lock')), false);
  assert.equal(existsSync(captured.plan.job), false);
});

function detachPlan(fixture, overrides = {}) {
  const plan = {
    format: 1, home: fixture.home, expectedRoot: fixture.paths.root, expectedAppRoot: fixture.paths.appRoot,
    version: '2.99.0', job: fixture.job, lockNonce: fixture.plan.lockNonce, ...overrides
  };
  atomicJson(fixture.planPath, plan);
  return plan;
}

test('Issue #693: recoverUpdateJob handles a crashed recover-install worker and preserves metadata', async t => {
  const fixture = workerFixture(t);
  const id = '11111111-2222-3333-4444-555555555555';
  const backup = join(fixture.paths.data, 'backups', id, 'plugin');
  const marker = join(fixture.paths.data, 'install-recovery.json');
  const previous = { enabled: true, extra: 'kept' };
  atomicJson(fixture.paths.config, { plugins: { 'agy-powertools': { enabled: true, extra: 'candidate' } } });
  atomicJson(join(fixture.paths.installed, 'plugin.json'), { name: 'agy-powertools', version: '2.99.0' });
  atomicJson(join(backup, 'plugin.json'), { name: 'agy-powertools', version: '2.21.0' });
  atomicJson(marker, { id, previous, replacement: 'directory', hadInstallation: true, phase: 'verifying' });
  atomicJson(join(fixture.paths.data, 'update-state.json'), { status: 'installing', version: '2.99.0', attemptId: 'recover-attempt', at: Date.now() });
  const plan = detachPlan(fixture, { kind: 'recover-install', version: '2.99.0', attemptId: 'recover-attempt' });
  atomicJson(join(fixture.paths.data, 'update.lock'), { pid: 999999999, nonce: plan.lockNonce });
  await recoverUpdateJob(plan, fixture.planPath);
  assert.equal(existsSync(marker), false);
  assert.deepEqual(JSON.parse(readFileSync(fixture.paths.config, 'utf8')).plugins['agy-powertools'], previous);
  const state = JSON.parse(readFileSync(join(fixture.paths.data, 'update-state.json'), 'utf8'));
  assert.equal(state.status, 'rolled-back');
  assert.equal(state.version, '2.99.0');
  assert.equal(state.attemptId, 'recover-attempt');
  assert.equal(state.error, '已恢复中断的安装');
  assert.equal(existsSync(join(fixture.paths.data, 'update.lock')), false);
  assert.equal(existsSync(fixture.job), false);
});

test('Issue #693: runUpdateWorkerCli routes recover-install plans to runRecovery with the Windows grant handshake', async t => {
  const fixture = workerFixture(t);
  const plan = detachPlan(fixture, { kind: 'recover-install', version: '2.99.0', attemptId: 'recover-attempt' });
  for (const platform of ['win32', 'linux']) {
    const awaitGrant = t.mock.fn(async () => {});
    const runRecovery = t.mock.fn(async () => true);
    const runJob = t.mock.fn(async () => { throw Error('unexpected update job'); });
    const env = { ELECTRON_RUN_AS_NODE: '1' };
    const code = await runUpdateWorkerCli(resolve('scripts/update-worker.mjs'), {
      planPath: fixture.planPath, platform, env, awaitGrant, runRecovery, runJob
    });
    assert.equal(code, 0);
    assert.equal(awaitGrant.mock.callCount(), platform === 'win32' ? 1 : 0);
    if (platform === 'win32') assert.deepEqual(awaitGrant.mock.calls[0].arguments, [plan, fixture.planPath]);
    assert.equal(runJob.mock.callCount(), 0);
    assert.equal(runRecovery.mock.callCount(), 1);
    assert.equal(runRecovery.mock.calls[0].arguments[0].kind, 'recover-install');
    assert.deepEqual(runRecovery.mock.calls[0].arguments[1], { env });
  }
});

test('Issue #693: sidecar startup marks host-managed before updateStatus, uses per-call callback, and exits cleanly if rollback replaced or disabled the plugin', () => {
  const mainSrc = readFileSync(new URL('../sidecars/inspector/main.mjs', import.meta.url), 'utf8');
  assert.match(mainSrc, /import\s*\{[^}]*markHostManagedSidecar[^}]*inspectPendingInstallRecovery[^}]*\}\s*from\s*'\.\.\/\.\.\/lib\/lifecycle\.mjs'/);
  assert.doesNotMatch(mainSrc, /consumeDetachedInstallRecoveryScheduled/);
  const directStart = mainSrc.slice(mainSrc.indexOf('if (isDirectRun)'));
  const markIndex = directStart.indexOf('markHostManagedSidecar(true)');
  const statusIndex = directStart.indexOf('await updateStatus(paths.home');
  const waitIndex = directStart.indexOf('await waitForStartupInstallRecovery(');
  const repairIndex = directStart.indexOf('repairWakeup(12)');
  assert.ok(markIndex >= 0, 'markHostManagedSidecar(true) must be called during direct startup');
  assert.ok(statusIndex > markIndex, 'updateStatus must run after markHostManagedSidecar(true)');
  assert.ok(waitIndex > statusIndex, 'waitForStartupInstallRecovery must run after updateStatus');
  assert.ok(repairIndex > waitIndex, 'waitForStartupInstallRecovery must run before repairWakeup(12)');
  assert.match(directStart, /onRecoveryScheduled:/);
  assert.match(directStart, /if\s*\(recoveryCheck\.shouldExit\)\s*process\.exit\(0\)/);
});

test('PR #695 audit: permanent detached recovery failure respects 30s cooldown and 3-attempt cap per marker identity/mtime', async t => {
  const home = mkdtempSync(join(tmpdir(), 'agy-recovery-throttle-'));
  t.after(() => {
    markHostManagedSidecar(false);
    resetDetachedInstallRecoveryAttempts(home);
    rmSync(home, { recursive: true, force: true });
  });
  const paths = maintenancePaths(home);
  const id = '11111111-2222-3333-4444-555555555555';
  const backup = join(paths.data, 'backups', id, 'plugin');
  const marker = join(paths.data, 'install-recovery.json');
  atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: true } } });
  atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: '2.99.0' });
  atomicJson(join(backup, 'plugin.json'), { name: 'agy-powertools', version: '2.21.0' });
  atomicJson(marker, { id, previous: { enabled: true }, replacement: 'directory', hadInstallation: true, phase: 'verifying' });
  atomicJson(join(paths.data, 'update-state.json'), { status: 'installing', version: '2.99.0', at: Date.now() - 10_000 });

  assert.ok(DETACHED_RECOVERY_COOLDOWN_MS >= 30_000, 'default cooldown must be >= 30s');
  assert.equal(DETACHED_RECOVERY_MAX_ATTEMPTS, 3);

  let clock = 1_000_000;
  let launches = 0;
  const launch = async (script, planPath) => {
    launches++;
    // Simulate a worker that immediately exits with a permanent error (leaving marker on disk and unlocking update.lock)
    const plan = JSON.parse(readFileSync(planPath, 'utf8'));
    rmSync(join(paths.data, 'update.lock'), { force: true });
    rmSync(plan.job, { recursive: true, force: true });
    return 999999999;
  };

  markHostManagedSidecar(true);

  // Attempt 1 succeeds at t=0
  const scheduled = [];
  await updateStatus(home, '', undefined, { platform: 'linux', launch, now: () => clock, onRecoveryScheduled: info => scheduled.push(info) });
  assert.equal(launches, 1);
  assert.equal(scheduled.length, 1);

  // Rapid polls within cooldown window must NOT spawn or stage bootstrap jobs
  clock += DETACHED_RECOVERY_COOLDOWN_MS - 1;
  const cooled = await scheduleDetachedInstallRecovery(home, { platform: 'linux', launch, now: () => clock });
  assert.equal(cooled.scheduled, false);
  assert.equal(cooled.reason, 'cooldown');
  assert.equal(launches, 1);
  await updateStatus(home, '', undefined, { platform: 'linux', launch, now: () => clock, onRecoveryScheduled: info => scheduled.push(info) });
  assert.equal(launches, 1);
  assert.equal(scheduled.length, 1);

  // Attempt 2 allowed once cooldown elapses
  clock += 1;
  const attempt2 = await scheduleDetachedInstallRecovery(home, { platform: 'linux', launch, now: () => clock });
  assert.equal(attempt2.scheduled, true);
  assert.equal(attempt2.attempt, 2);
  assert.equal(launches, 2);

  // Attempt 3 allowed after another cooldown window, simulating persistent launch throw (e.g. EPERM)
  clock += DETACHED_RECOVERY_COOLDOWN_MS;
  await assert.rejects(
    () => scheduleDetachedInstallRecovery(home, {
      platform: 'linux',
      now: () => clock,
      launch: async () => { launches++; throw Object.assign(new Error('EPERM'), { code: 'EPERM' }); }
    }),
    /EPERM/
  );
  assert.equal(launches, 3);

  // Further polls beyond retry cap must NOT spawn even after long wait
  clock += DETACHED_RECOVERY_COOLDOWN_MS * 10;
  const capped = await scheduleDetachedInstallRecovery(home, { platform: 'linux', launch, now: () => clock });
  assert.equal(capped.scheduled, false);
  assert.equal(capped.reason, 'retry-limit');
  assert.equal(capped.attempts, 3);
  assert.equal(launches, 3);
  await updateStatus(home, '', undefined, { platform: 'linux', launch, now: () => clock, onRecoveryScheduled: info => scheduled.push(info) });
  assert.equal(launches, 3);
  assert.equal(scheduled.length, 1);

  // Updating marker mtime (new recovery attempt on disk) resets throttle cleanly
  const nextMtime = new Date(Date.now() + 60_000);
  utimesSync(marker, nextMtime, nextMtime);
  const resetAfterChange = await scheduleDetachedInstallRecovery(home, { platform: 'linux', launch, now: () => clock });
  assert.equal(resetAfterChange.scheduled, true);
  assert.equal(resetAfterChange.attempt, 1);
  assert.equal(launches, 4);
});

test('PR #695 audit: malformed and missing-backup recovery markers never spawn detached workers or stage bootstrap jobs', async t => {
  for (const scenario of ['malformed-json', 'missing-fields', 'missing-backup']) {
    await t.test(scenario, async t => {
      const home = mkdtempSync(join(tmpdir(), `agy-unrecoverable-${scenario}-`));
      t.after(() => {
        markHostManagedSidecar(false);
        resetDetachedInstallRecoveryAttempts(home);
        rmSync(home, { recursive: true, force: true });
      });
      const paths = maintenancePaths(home);
      const id = '11111111-2222-3333-4444-555555555555';
      const marker = join(paths.data, 'install-recovery.json');
      atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: true } } });
      atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: '2.99.0' });
      mkdirSync(paths.data, { recursive: true });
      if (scenario === 'malformed-json') {
        writeFileSync(marker, '{not-valid-json');
      } else if (scenario === 'missing-fields') {
        atomicJson(marker, { phase: 'verifying' });
      } else {
        atomicJson(marker, { id, previous: { enabled: true }, replacement: 'directory', hadInstallation: true, phase: 'verifying' });
      }
      const launch = t.mock.fn(async () => { throw Error('must not launch detached worker for unrecoverable marker'); });
      let notified = false;
      markHostManagedSidecar(true);

      const expectedReason = scenario === 'missing-backup' ? 'missing-backup' : 'malformed';
      const pending = inspectPendingInstallRecovery(paths);
      assert.equal(pending.exists, true);
      assert.equal(pending.recoverable, false);
      assert.equal(pending.needsRollback, false);
      assert.equal(pending.reason, expectedReason);

      const direct = await scheduleDetachedInstallRecovery(home, { platform: 'linux', launch });
      assert.deepEqual(direct, { scheduled: false, reason: expectedReason });

      await updateStatus(home, '', undefined, {
        platform: 'linux',
        launch,
        onRecoveryScheduled: () => { notified = true; }
      });
      assert.equal(launch.mock.callCount(), 0);
      assert.equal(notified, false);
      const jobsDir = join(paths.data, 'jobs');
      assert.equal(existsSync(jobsDir) ? readdirSync(jobsDir).length : 0, 0, 'must not copy bootstrap files for unrecoverable marker');
    });
  }
});

test('PR #695 audit: waitForStartupInstallRecovery detects version rollback, removed install, or disabled config and exits cleanly', async t => {
  for (const scenario of ['rolled-back-version', 'disabled-config', 'removed-install', 'still-matching-enabled']) {
    await t.test(scenario, async t => {
      const home = mkdtempSync(join(tmpdir(), `agy-startup-wait-${scenario}-`));
      t.after(() => rmSync(home, { recursive: true, force: true }));
      const paths = maintenancePaths(home);
      const id = '11111111-2222-3333-4444-555555555555';
      const marker = join(paths.data, 'install-recovery.json');
      const backup = join(paths.data, 'backups', id, 'plugin');
      atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: true } } });
      atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: '2.99.0' });
      atomicJson(join(paths.installed, 'package.json'), { name: 'agy-powertools', version: '2.99.0' });
      atomicJson(join(backup, 'plugin.json'), { name: 'agy-powertools', version: '2.21.0' });
      atomicJson(marker, { id, previous: { enabled: true }, replacement: 'directory', hadInstallation: true, phase: 'verifying' });

      let polls = 0;
      let clock = 1000;
      const result = await waitForStartupInstallRecovery(paths, {
        loadedVersion: '2.99.0',
        timeoutMs: 4000,
        pollIntervalMs: 100,
        now: () => clock,
        sleep: async ms => {
          clock += ms;
          polls++;
          if (polls === 1) {
            // Simulate detached recovery worker completing during the startup wait
            rmSync(marker, { force: true });
            if (scenario === 'rolled-back-version') {
              atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: '2.21.0' });
              atomicJson(join(paths.installed, 'package.json'), { name: 'agy-powertools', version: '2.21.0' });
            } else if (scenario === 'disabled-config') {
              atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: false } } });
            } else if (scenario === 'removed-install') {
              rmSync(paths.installed, { recursive: true, force: true });
            }
          }
        }
      });

      assert.equal(polls, 1);
      assert.equal(result.stillPending, false);
      if (scenario === 'still-matching-enabled') {
        assert.equal(result.shouldExit, false);
        assert.equal(result.reason, 'ok');
      } else if (scenario === 'disabled-config') {
        assert.equal(result.shouldExit, true);
        assert.equal(result.reason, 'disabled');
      } else {
        assert.equal(result.shouldExit, true);
        assert.equal(result.reason, 'version-mismatch');
      }
    });
  }
});

test('PR #695 audit: concurrent updateStatus calls do not clobber per-call recovery scheduling state', async t => {
  const homeA = mkdtempSync(join(tmpdir(), 'agy-concurrent-a-'));
  const homeB = mkdtempSync(join(tmpdir(), 'agy-concurrent-b-'));
  t.after(() => {
    markHostManagedSidecar(false);
    resetDetachedInstallRecoveryAttempts(homeA);
    resetDetachedInstallRecoveryAttempts(homeB);
    rmSync(homeA, { recursive: true, force: true });
    rmSync(homeB, { recursive: true, force: true });
  });

  const setupPending = home => {
    const paths = maintenancePaths(home);
    const id = '11111111-2222-3333-4444-555555555555';
    const backup = join(paths.data, 'backups', id, 'plugin');
    atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: true } } });
    atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: '2.99.0' });
    atomicJson(join(backup, 'plugin.json'), { name: 'agy-powertools', version: '2.21.0' });
    atomicJson(join(paths.data, 'install-recovery.json'), { id, previous: { enabled: true }, replacement: 'directory', hadInstallation: true, phase: 'verifying' });
    atomicJson(join(paths.data, 'update-state.json'), { status: 'installing', version: '2.99.0', at: Date.now() });
    return paths;
  };

  setupPending(homeA);
  // homeB has no pending recovery
  const pathsB = maintenancePaths(homeB);
  atomicJson(pathsB.config, { plugins: { 'agy-powertools': { enabled: true } } });

  let releaseLaunch;
  const launchStarted = new Promise(resolveStart => {
    releaseLaunch = resolveStart;
  });
  let finishLaunch;
  const launchGate = new Promise(resolveGate => {
    finishLaunch = resolveGate;
  });

  let launchesA = 0;
  const launchA = async () => {
    launchesA++;
    releaseLaunch();
    await launchGate;
    return process.pid;
  };

  markHostManagedSidecar(true);

  let callAScheduled = false;
  let callBSameHomeScheduled = false;
  let callCOtherHomeScheduled = false;

  const pA = updateStatus(homeA, '', undefined, {
    platform: 'linux',
    launch: launchA,
    onRecoveryScheduled: () => { callAScheduled = true; }
  });
  await launchStarted;

  // Concurrent calls while call A is mid-launch: one against the same home, one against a clean home
  const pB = updateStatus(homeA, '', undefined, {
    platform: 'linux',
    launch: async () => { throw Error('concurrent same-home call must not launch duplicate worker'); },
    onRecoveryScheduled: () => { callBSameHomeScheduled = true; }
  });
  const pC = updateStatus(homeB, '', undefined, {
    platform: 'linux',
    onRecoveryScheduled: () => { callCOtherHomeScheduled = true; }
  });

  await Promise.all([pB, pC]);
  finishLaunch();
  await pA;

  assert.equal(launchesA, 1);
  assert.equal(callAScheduled, true, 'call A must still observe its own recovery scheduling despite concurrent calls');
  assert.equal(callBSameHomeScheduled, false, 'concurrent same-home call must not claim it scheduled recovery');
  assert.equal(callCOtherHomeScheduled, false, 'clean-home call must not claim recovery was scheduled');
});

test('non-semver currentVersion does not treat compareVersions() === null as >= 0', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-nonsemver-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const store = createUpdateCheckStore(root, {
    check: async () => ({ status: 'available', version: '2.21.0', canInstall: true, releaseUrl: 'https://github.com/owner/repo/releases/tag/v2.21.0' })
  });
  store.recordResult(
    { status: 'available', version: '2.21.0', canInstall: true, releaseUrl: 'https://github.com/owner/repo/releases/tag/v2.21.0' },
    { currentVersion: '2.20.0' }
  );
  store.dismiss('2.21.0', '2.20.0');

  const snap = store.snapshot('dev');
  assert.equal(snap.status, 'available', 'null >= 0 must not flip available update to current');
  assert.equal(snap.dismissedVersion, '2.21.0', 'null >= 0 must not wipe dismissedVersion');

  const rec = store.recordResult(
    { status: 'available', version: '2.21.0', canInstall: true },
    { currentVersion: 'dev' }
  );
  assert.equal(rec.status, 'available');
  assert.equal(rec.dismissedVersion, '2.21.0');

  const auto = await store.autoCheck({ currentVersion: 'dev', autoEnabled: false });
  assert.equal(auto.status, 'available');
  assert.equal(auto.dismissedVersion, '2.21.0');

  const home = join(root, 'home');
  const paths = maintenancePaths(home);
  mkdirSync(paths.data, { recursive: true });
  const statusPath = join(paths.data, 'update-state.json');
  atomicJson(statusPath, { status: 'completed', version: '2.21.0', at: Date.now() });
  const status = await updateStatus(home, 'dev');
  assert.equal(status.status, 'completed', 'null >= 0 must not clear completed update state');
  assert.equal(existsSync(statusPath), true, 'update-state.json must not be deleted for non-semver currentVersion');
});

test('#835 automatic update defers when external workers are busy at start, download, and pre-replace stages, while manual updates proceed', async t => {
  const { home, paths, options, version, ready } = automaticUpdateFixture(t);
  const workerFile = join(paths.data, 'external-workers', 'live-status', 'codex_835_1.json');
  const setBusy = busy => {
    mkdirSync(dirname(workerFile), { recursive: true });
    atomicJson(workerFile, {
      updatedAt: Date.now(),
      record: busy
        ? { sessionId: 'codex_835_1', runId: 'run_835_1', status: 'running', pid: process.pid, startedAt: Date.now() - 1000, updatedAt: Date.now() }
        : { sessionId: 'codex_835_1', runId: 'run_835_1', status: 'completed', finishedAt: Date.now(), updatedAt: Date.now() }
    });
  };

  // 1. 启动前已有存活外部子代理 -> 自动更新直接延后，不拉起 worker、不留锁。
  setBusy(true);
  const deferredAtStart = await startUpdate({ ...options, automatic: true });
  assert.deepEqual(deferredAtStart, { status: 'skipped', reason: 'external-workers-active' });
  assert.equal(existsSync(join(paths.data, 'update.lock')), false);
  assert.equal(existsSync(join(paths.data, 'jobs')), false);

  // 2. 手动更新（省略 automatic）在有活跃子代理时仍可正常发起且 plan 不带 automatic。
  let manualPlan;
  const manualStarted = await startUpdate({
    currentVersion: options.currentVersion,
    expectedVersion: version,
    home,
    project: options.project,
    fetcher: options.fetcher,
    launch: async (_script, planPath) => {
      manualPlan = ready(planPath);
      return process.pid;
    }
  });
  assert.equal(manualStarted.status, 'preparing');
  assert.equal(manualPlan.automatic, undefined);
  rmSync(manualPlan.job, { recursive: true, force: true });
  rmSync(join(paths.data, 'update.lock'), { force: true });
  rmSync(join(paths.data, 'update-state.json'), { force: true });

  // 3. 空闲时启动自动更新，下载阶段新启动子代理 -> runUpdateJob 写入 skipped 并清理锁与 job。
  setBusy(false);
  const pkgBundle = collectPackage(resolve('.'));
  const targetBundle = {
    ...pkgBundle,
    version,
    files: pkgBundle.files.map(file => {
      if (file.path === 'package.json' || file.path === 'plugin.json') {
        const parsed = JSON.parse(Buffer.from(file.data, 'base64').toString('utf8'));
        parsed.version = version;
        const buf = Buffer.from(JSON.stringify(parsed));
        return { path: file.path, sha256: sha256(buf), data: buf.toString('base64') };
      }
      if (file.path === 'sidecars/inspector/sidecar.json') {
        const parsed = JSON.parse(Buffer.from(file.data, 'base64').toString('utf8'));
        parsed.env = { ...(parsed.env || {}), AGY_POWERTOOLS_VERSION: version };
        const buf = Buffer.from(JSON.stringify(parsed));
        return { path: file.path, sha256: sha256(buf), data: buf.toString('base64') };
      }
      return file;
    })
  };
  const encodedBytes = encodePackage(targetBundle);
  const digest = sha256(encodedBytes);
  let autoPlan;
  const startedAuto = await startUpdate({
    ...options,
    automatic: true,
    fetcher: async () => Response.json({
      tag_name: 'v' + version,
      assets: [{ name: releaseName(version), state: 'uploaded', digest: 'sha256:' + digest }]
    }),
    launch: async (_script, planPath) => {
      autoPlan = ready(planPath);
      return process.pid;
    }
  });
  assert.equal(startedAuto.status, 'preparing');
  assert.equal(autoPlan.automatic, true);

  const downloadDeferred = await runUpdateJob(autoPlan, {
    fetcher: async () => {
      setBusy(true);
      return new Response(encodedBytes, { status: 200 });
    }
  });
  assert.deepEqual(downloadDeferred, {
    status: 'skipped',
    reason: 'external-workers-active',
    version,
    attemptId: options.attemptId
  });
  assert.equal(existsSync(autoPlan.job), false);
  assert.equal(existsSync(join(paths.data, 'update.lock')), false);
  assert.equal((await updateStatus(home, options.currentVersion, options.attemptId)).reason, 'external-workers-active');
  // 无 attemptId 时对外显示 idle（避免 About 页展示空白状态），但保留 state 文件供协调器在 31 分钟后核对。
  assert.deepEqual(await updateStatus(home, options.currentVersion), { status: 'idle' });
  assert.equal(existsSync(join(paths.data, 'update-state.json')), true);

  // 4. 安装准备阶段（installPlugin 解压完成、停服前 beforeReplace）出现子代理 -> 不禁用插件、不写恢复标记、清理 staging 与 job。
  setBusy(false);
  mkdirSync(join(paths.root, 'config'), { recursive: true });
  atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: true } } });
  let preReplacePlan;
  await startUpdate({
    ...options,
    attemptId: 'window-pre-replace',
    automatic: true,
    fetcher: async () => Response.json({
      tag_name: 'v' + version,
      assets: [{ name: releaseName(version), state: 'uploaded', digest: 'sha256:' + digest }]
    }),
    launch: async (_script, planPath) => {
      preReplacePlan = ready(planPath);
      return process.pid;
    }
  });
  let checkCalls = 0;
  const preReplaceDeferred = await runUpdateJob(preReplacePlan, {
    fetcher: async () => new Response(encodedBytes, { status: 200 }),
    checkExternalRuntimeBusy: () => {
      checkCalls += 1;
      // 第 1 次在 runUpdateJob 下载校验后返回空闲，第 2 次在 installPlugin 停服前返回繁忙。
      return checkCalls >= 2;
    }
  });
  assert.equal(preReplaceDeferred.status, 'skipped');
  assert.equal(preReplaceDeferred.reason, 'external-workers-active');
  assert.equal(checkCalls >= 2, true);
  assert.equal(JSON.parse(readFileSync(paths.config, 'utf8')).plugins['agy-powertools'].enabled, true);
  assert.equal(existsSync(join(paths.data, 'install-recovery.json')), false);
  assert.equal(existsSync(join(paths.data, 'update.lock')), false);
  assert.equal(existsSync(preReplacePlan.job), false);
  const stagingDir = join(paths.data, 'staging');
  assert.equal(existsSync(stagingDir) ? readdirSync(stagingDir).length : 0, 0);

  // 5. 空闲后自动更新可正常完成安装。
  let finalPlan;
  await startUpdate({
    ...options,
    attemptId: 'window-final',
    automatic: true,
    fetcher: async () => Response.json({
      tag_name: 'v' + version,
      assets: [{ name: releaseName(version), state: 'uploaded', digest: 'sha256:' + digest }]
    }),
    launch: async (_script, planPath) => {
      finalPlan = ready(planPath);
      return process.pid;
    }
  });
  let stopCalled = false;
  const completed = await runUpdateJob(finalPlan, {
    fetcher: async () => new Response(encodedBytes, { status: 200 }),
    verify: async () => {},
    checkExternalRuntimeBusy: () => false
  });
  assert.equal(completed.version, version);
  assert.equal(stopCalled, false);
  assert.equal((await updateStatus(home, options.currentVersion, 'window-final')).status, 'completed');
});

test('#835 staged update worker bootstrap loads update-manager.mjs cleanly in an isolated process', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-bootstrap-835-'));
  try {
    stageWorkerBootstrap(resolve('.'), dir);
    const entryUrl = pathToFileURL(join(dir, 'bootstrap', 'lib', 'update-manager.mjs')).href;
    const res = spawnSync(process.execPath, [
      '--input-type=module',
      '-e',
      `const mod = await import(${JSON.stringify(entryUrl)}); if (typeof mod.runUpdateJob !== 'function' || typeof mod.startUpdate !== 'function') process.exit(2);`
    ], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr || res.stdout);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
