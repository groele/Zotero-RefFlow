/**
 * Zotero RefFlow - Architecture & Compliance Guard
 *
 * Enforces workspace AGENTS.md clauses statically:
 *   §3   Status label governance: releaseStatus must be released | unreleased
 *   §3   Fluent symmetry across en-US, zh-CN, it-IT catalogues; zero hardcoded UI strings
 *   §3   Naming governance: no temporary or version-prefixed identifiers/filenames
 *   §4.1 Full native preference implementation and single first-card default open
 *   §4.2 Settings pane 16px/24px/40px alignment grid declarations
 *   §5.2 TypeScript purity across source modules
 *   §5.9 360-line ceiling across ALL source files with freeze-and-shrink baseline
 *   §6   Version alignment across package, manifest, brand, update feed
 *   §9   Update feed integrity: HTTPS links, SHA-512 hashes, compatibility scope
 *
 * Run standalone: node scripts/architecture-guard.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertCurrentHostAPIs } from './gecko153-build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const readJson = (rel) => JSON.parse(read(rel));
const lines = (rel) => read(rel).trimEnd().split(/\r?\n/).length;

const SKIP_DIRS = new Set(['node_modules', '.git', 'build', 'dist', 'output', 'assets', '.scaffold']);

function walk(relDir, extensions = ['.ts', '.tsx', '.js', '.mjs']) {
  const out = [];
  const visit = (dir) => {
    const fullDir = path.join(root, dir);
    if (!fs.existsSync(fullDir)) return;
    for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
      const rel = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) visit(rel);
      } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
        out.push(rel);
      }
    }
  };
  visit(relDir);
  return out.sort();
}

const baseline = readJson('scripts/architecture-baseline.json');
const MAX_LINES = baseline.maxSourceLines || 360;

test('§5.9 all source files respect 360-line ceiling (freeze-and-shrink baseline)', (t) => {
  const sourceFiles = walk('src', ['.ts', '.tsx']);
  const failures = [];
  const debt = [];

  for (const file of sourceFiles) {
    const count = lines(file);
    const frozen = baseline.oversized[file];
    if (frozen !== undefined) {
      if (count > frozen) failures.push(`${file}: ${count} lines, exceeds frozen ceiling ${frozen}`);
      if (count > MAX_LINES) debt.push(`${file} (${count})`);
    } else if (count > MAX_LINES) {
      failures.push(`${file}: ${count} lines exceeds ${MAX_LINES} ceiling and is not recorded in baseline`);
    }
  }

  t.diagnostic(`scanned ${sourceFiles.length} source files; ${debt.length} known oversized modules frozen in baseline`);
  assert.deepEqual(failures, [], `§5.9 violations:\n${failures.join('\n')}`);
});

test('§5.9 baseline integrity: no stale or misleading entries', (t) => {
  const entries = Object.entries(baseline.oversized);
  const problems = [];
  for (const [file, frozen] of entries) {
    if (!fs.existsSync(path.join(root, file))) {
      problems.push(`${file}: baseline entry points to a non-existent file`);
      continue;
    }
    const count = lines(file);
    if (count <= MAX_LINES) {
      problems.push(`${file}: frozen at ${frozen} but now only ${count} lines - remove stale entry from baseline`);
    }
    if (!Number.isInteger(frozen) || frozen < count) {
      problems.push(`${file}: frozen ceiling ${frozen} is below current count ${count}`);
    }
  }

  if (baseline.debtCleared === true) {
    assert.deepEqual(entries, [], 'debtCleared is true but entries remain in baseline.oversized');
  } else {
    assert.ok(entries.length > 0, 'baseline must declare debtCleared: true when oversized is empty');
  }

  assert.deepEqual(problems, [], `baseline integrity issues:\n${problems.join('\n')}`);
  t.diagnostic(`baseline valid: ${entries.length} frozen entries, debtCleared=${baseline.debtCleared}`);
});

test('§3 status label governance: releaseStatus is released or unreleased (no "stable")', (t) => {
  const product = readJson('docs/brand/product.json');
  assert.ok(
    ['released', 'unreleased'].includes(product.releaseStatus),
    `releaseStatus must be "released" or "unreleased", got "${product.releaseStatus}"`,
  );
  t.diagnostic(`product.json releaseStatus="${product.releaseStatus}" aligned with Zotero Flow suite`);
});

test('§3 Fluent catalogues are symmetric and free of duplicate keys across en-US, zh-CN, it-IT', (t) => {
  for (const file of ['addon.ftl', 'preferences.ftl']) {
    const keys = {};
    for (const lang of ['en-US', 'zh-CN', 'it-IT']) {
      const text = read(`addon/locale/${lang}/${file}`);
      const k = [...text.matchAll(/^([A-Za-z0-9_-]+)\s*=/gm)].map((m) => m[1]);
      keys[lang] = k;
      const dup = k.filter((x, i) => k.indexOf(x) !== i);
      assert.deepEqual(dup, [], `duplicate keys in ${lang}/${file}: ${dup.join(', ')}`);
    }
    const en = new Set(keys['en-US']);
    for (const lang of ['zh-CN', 'it-IT']) {
      const s = new Set(keys[lang]);
      const missing = [...en].filter((x) => !s.has(x));
      const extra = [...s].filter((x) => !en.has(x));
      assert.deepEqual(missing, [], `${lang}/${file} missing keys from en-US: ${missing.join(', ')}`);
      assert.deepEqual(extra, [], `${lang}/${file} extra keys not in en-US: ${extra.join(', ')}`);
    }
    t.diagnostic(`${file}: ${en.size} symmetric keys across 3 languages`);
  }
});

test('§3 preferences.xhtml has zero hardcoded UI strings (100% Fluent driven)', (t) => {
  const xhtml = read('addon/chrome/content/preferences.xhtml');
  // Check for raw unlocalized Chinese characters in content tags
  const rawChinese = [...xhtml.matchAll(/>([^<]*[\u4e00-\u9fa5]+[^<]*)</g)].map((m) => m[1].trim());
  assert.deepEqual(rawChinese, [], `raw Chinese text detected in preferences.xhtml: ${rawChinese.join(', ')}`);

  // Check for static label="..." attributes that bypass Fluent
  const staticLabels = [...xhtml.matchAll(/<[^>]+\slabel="([^"]+)"[^>]*>/g)].map(m => m[0]);
  assert.deepEqual(staticLabels, [], `static label="..." attributes detected in preferences.xhtml: ${staticLabels.join(', ')}`);

  // Verify all summary elements have data-l10n-id
  const summaries = [...xhtml.matchAll(/<html:summary[^>]*>([\s\S]*?)<\/html:summary>/g)];
  const missingL10n = summaries.filter((s) => !s[0].includes('data-l10n-id=')).map((s) => s[0]);
  assert.deepEqual(missingL10n, [], `summaries missing data-l10n-id: ${missingL10n.join(', ')}`);

  // Verify BridgeFlow-aligned horizontal tablist: 6 tabs, 6 panels, exactly 1 active by default
  assert.ok(xhtml.includes('role="tablist"'), 'preferences.xhtml must declare role="tablist"');
  const tabCount = (xhtml.match(/role="tab"/g) || []).length;
  const panelCount = (xhtml.match(/role="tabpanel"/g) || []).length;
  assert.equal(tabCount, 6, `expected 6 preference tabs, found ${tabCount}`);
  assert.equal(panelCount, 6, `expected 6 preference panels, found ${panelCount}`);
  const activeTabCount = (xhtml.match(/role="tab"[^>]*aria-selected="true"/g) || []).length;
  assert.equal(activeTabCount, 1, `exactly one preference tab must be active by default, found ${activeTabCount}`);

  // Verify no hardcoded versions or empty placeholders in FTL catalogues across 3 languages
  for (const lang of ['en-US', 'zh-CN', 'it-IT']) {
    const ftl = read(`addon/locale/${lang}/preferences.ftl`);
    const versionMatches = ftl.match(/10\.\d+|11\.\*|12\.\*/g) || [];
    assert.deepEqual(versionMatches, [], `hardcoded versions detected in ${lang}/preferences.ftl: ${versionMatches.join(', ')}`);
    assert.equal(ftl.includes('{ "" }'), false, `empty placeholder { "" } found in ${lang}/preferences.ftl`);
  }

  t.diagnostic('preferences.xhtml confirmed 100% Fluent driven with BridgeFlow-aligned 6-tab layout and zero hardcoded versions');
});

test('§3 source filenames carry no version numbers or transient prefixes', () => {
  const files = [
    ...walk('src'),
    ...walk('scripts', ['.mjs', '.js', '.py']),
  ];
  const invalidNamePattern = /(^|\/)(?:v\d+[-_]|temp[-_]|test[-_]|draft-)/i;
  const bad = files.filter((file) => invalidNamePattern.test(path.basename(file)));
  assert.deepEqual(bad, [], `transient or version-prefixed source filenames: ${bad.join(', ')}`);
});

function checkVersionAlignment(t) {
  const pkg = readJson('package.json');
  const lock = readJson('package-lock.json');
  const manifest = readJson('addon/manifest.json');
  const product = readJson('docs/brand/product.json');
  const update = readJson('update.json');

  const ver = pkg.version;
  const versions = {
    'package.json': ver,
    'package-lock.json': lock.version,
    'docs/brand/product.json': product.version,
    'docs/brand/product.json#releaseTag': product.releaseTag,
    'update-template.json': readJson('update-template.json').addons.__addonID__.updates[0].version.replace('__buildVersion__', ver),
  };

  for (const [field, value] of Object.entries(versions)) {
    if (field.endsWith("#releaseTag")) continue;
    assert.equal(value, ver, field);
  }
  assert.equal(lock.packages[""].version, ver);
  assert.ok([ver,"__buildVersion__"].includes(manifest.version));
  for (const name of ["README.md","README.zh-CN.md","README.en.md"]) {
    assert.ok(read(name).split("\n")[0].includes(ver), name + " release notice");
  }
  assert.equal(product.version, ver);
  assert.equal(product.releaseTag, `v${ver}`);
  assert.equal(pkg.config.releaseTag, `v${ver}`);
  const published = update.addons[pkg.config.addonID].updates[0].version;
  assert.equal(baseline.lastReleasedVersion, published);
  if (product.releaseStatus === "released") assert.equal(published, ver);
  else assert.ok(ver.localeCompare(published, "en", {numeric:true}) > 0, "candidate must follow published feed");
  t.diagnostic(`version fields aligned at v${ver}`);
}

test('§6 version fields are aligned across package, lock, manifest, brand, UI and update feed', checkVersionAlignment);

test('§6 check retired APIs in RefFlow source and bootstrap before bundling', () => {
  for (const file of ['addon/bootstrap.js', ...walk('src')]) assertCurrentHostAPIs(path.join(root, file));
});

test('§6 progress and clipboard use the host without private icon polling or global close', () => {
  assert.match(read('src/modules/utils.ts'), /Zotero\.Utilities\.Internal\.copyTextToClipboard\(/);
  const progress = read('src/utils/progressWindow.ts');
  assert.match(progress, /new Zotero\.ProgressWindow\(/);
  assert.doesNotMatch(progress, /\._image\b|setInterval\(|ProgressWindowSet\.closeAll/);
  assert.doesNotMatch(read('src/utils/ztoolkit.ts'), /ClipboardHelper|ProgressWindowHelper/);
  assert.doesNotMatch(read('src/modules/connectedpapers.ts'), /closeOtherProgressWindows/);
});

test('§6 strict TypeScript, shared build options and type checks are required', () => {
  assert.deepEqual(walk('src', ['.js', '.mjs', '.cjs', '.jsx']), []);
  assert.equal(baseline.debtCleared, true);
  assert.ok(parseInt(readJson('package-lock.json').packages['node_modules/typescript'].version, 10) >= 6);
  const ts = readJson('tsconfig.json').compilerOptions;
  for (const key of ['strict', 'isolatedModules', 'verbatimModuleSyntax', 'noEmit']) assert.equal(ts[key], true, key);
  const scripts = readJson('package.json').scripts;
  for (const command of [scripts.build, scripts.test]) assert.match(command, /^npm run (?:typecheck|tsc) &&/);
  const build = read('scripts/build.mjs');
  for (const option of ['bundle: true', 'treeShaking: true', 'minify: false', '"firefox140"', 'charset: "utf8"']) {
    assert.ok(build.includes(option), option);
  }
  assert.equal(build.match(/\.\.\.bundleOptions\b/g)?.length, 2);
});

test('§6 use native library lifecycle and item menu context, without a fixed first tab', () => {
  for (const hook of ['onLibraryViewLoad', 'onLibraryViewUnload']) {
    assert.ok(read('addon/bootstrap.js').includes('function ' + hook + '('), hook);
    assert.ok(read('src/hooks.ts').includes(hook), hook);
  }
  const menu = read('src/modules/multiItemActions.ts');
  assert.match(menu, /Zotero\.MenuManager\.registerMenu\(/);
  assert.match(menu, /Zotero\.MenuManager\.unregisterMenu\(/);
  assert.doesNotMatch(menu, /zotero-itemmenu|\.getSelectedItems\(/);
  for (const file of walk('src')) {
    assert.doesNotMatch(read(file), /getMainWindows\(\)\s*\[0\]|\.select\(["']zotero-pane["']\)/, file);
  }
});

test('§9 update feeds point at valid released HTTPS URLs and complete SHA-512 hashes', (t) => {
  const pkg = readJson('package.json');
  const update = readJson('update.json');
  const entry = update.addons[pkg.config.addonID]?.updates?.[0];
  assert.ok(entry, 'missing update entry in update.json');

  assert.match(
    entry.update_link,
    new RegExp('^https://github\\.com/groele/Zotero-RefFlow/releases/download/v' + entry.version.replace(/\./g, '\\.') + '/'),
    'update_link must point to official release',
  );
  assert.match(entry.update_hash, /^sha512:[0-9a-f]{128}$/i, 'update_hash must be a valid 128-hex sha512 digest');
  assert.equal(entry.applications?.zotero?.strict_min_version, '10.0');
  assert.equal(entry.applications?.zotero?.strict_max_version, '12.*');
  t.diagnostic('update.json validated with compliant hash and release URL');
});

test('§4.3 virtual reference cards use compact natural heights and full-scale sidenav brand icon', (t) => {
  const cardRow = read('src/modules/referenceCardRow.ts');
  const cards = read('src/modules/referenceCards.ts');
  const sidenavSvg = read('addon/chrome/content/icons/reference-sidenav.svg');

  const virtualStyleMatch = cardRow.match(/if\s*\(\s*ctx\.virtual\s*\)\s*\{([\s\S]*?)\}/);
  assert.ok(virtualStyleMatch, 'expected ctx.virtual styling block in referenceCardRow.ts');
  assert.equal(
    /(?:^|[\s{,])height\s*:/.test(virtualStyleMatch[1]),
    false,
    'virtual reference cards must never assign fixed inline height (prevents >200-ref card blank gaps)',
  );
  assert.equal(
    /rowHeight\s*=\s*144|Math\.max\(\s*144/.test(cards),
    false,
    'referenceCards.ts must not restore inflated 144px fixed rowHeight ceiling',
  );
  assert.equal(
    sidenavSvg.includes('context-fill'),
    false,
    'reference-sidenav.svg must remain full-color Flow suite iconography (not monochrome context-fill)',
  );
  assert.ok(
    /width="20"\s+height="20"/.test(sidenavSvg),
    'reference-sidenav.svg must declare unit pixel dimensions width="20" height="20" (larger intrinsic sizes get cropped in Zotero sidenav)',
  );
  t.diagnostic('virtual card natural-height layout & full-scale sidenav SVG constraints verified');
});

test('§10 documentation metrics are dynamically synchronized with source count', (t) => {
  const sourceCount = walk('src', ['.ts', '.tsx']).length;
  assert.ok(baseline.note.includes(`All ${sourceCount} source files`), `architecture-baseline.json note mismatch (expected ${sourceCount})`);
  assert.ok(read('README.md').includes(`全仓 ${sourceCount} 个源码模块`), `README.md source module count mismatch (expected ${sourceCount})`);
  assert.ok(read('README.en.md').includes(`all ${sourceCount} source modules`), `README.en.md source module count mismatch (expected ${sourceCount})`);
  t.diagnostic(`documentation metrics synchronized at ${sourceCount} source modules`);
});
