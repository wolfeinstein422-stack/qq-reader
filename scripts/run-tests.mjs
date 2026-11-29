// Runs the tests and prints a short summary:
//   passing → one line; failing → one line per failed test + full reason for the first.
// Usage: node scripts/run-tests.mjs quick | all | screens | crash-check
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';

const mode = process.argv[2] ?? 'all';
const strip = (s) => String(s ?? '').replace(/\u001b\[[0-9;]*m/g, '');
const out = 'test-results';
mkdirSync(out, { recursive: true });

function run(cmd, args, env = {}) {
  const start = Date.now();
  const r = spawnSync(cmd, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...env },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return { ...r, secs: ((Date.now() - start) / 1000).toFixed(1) };
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

/** Unit tests (Vitest). */
function unit(quick) {
  const file = `${out}/unit.json`;
  rmSync(file, { force: true });
  // Two reporters: the JSON file for the summary, the normal one (kept quiet
  // unless something fails) for errors that happen outside any test.
  const args = ['vitest', 'run', '--reporter=json', '--reporter=dot', `--outputFile.json=${file}`];
  if (quick) args.push('--exclude', '**/*.slow.test.*');
  const r = run('npx', args);
  const j = readJson(file);
  if (!j) return { name: 'unit', ok: false, total: 0, failed: [], crash: r.stderr || r.stdout, secs: r.secs };
  const failed = [];
  for (const f of j.testResults ?? []) {
    for (const a of f.assertionResults ?? []) {
      if (a.status === 'failed') failed.push({ title: `${a.ancestorTitles.join(' › ')} › ${a.title}`, why: a.failureMessages.join('\n') });
    }
    if (f.status === 'failed' && !(f.assertionResults ?? []).some((a) => a.status === 'failed')) {
      failed.push({ title: `${f.name} (could not run)`, why: f.message });
    }
  }
  // Vitest also fails (non-zero exit) on errors outside any test, e.g. a crash
  // in a click handler. Those aren't in the JSON report, so show its output.
  const outside = r.status !== 0 && failed.length === 0;
  const errText = outside ? strip(`${r.stdout}\n${r.stderr}`).split(/Unhandled Errors/).slice(1).join('\n').slice(0, 3000) || strip(r.stderr).slice(-3000) : undefined;
  return { name: 'unit', ok: failed.length === 0 && j.success !== false && r.status === 0, total: j.numTotalTests, failed, crash: outside ? `errors outside tests:\n${errText}` : undefined, secs: r.secs };
}

/** Screen checks (Playwright, pretend phone browser). */
function screens() {
  const file = `${out}/screens.json`;
  rmSync(file, { force: true });
  const r = run('npx', ['playwright', 'test', '--reporter=json'], { PLAYWRIGHT_JSON_OUTPUT_NAME: file });
  const j = readJson(file);
  if (!j) return { name: 'screens', ok: false, total: 0, failed: [], crash: r.stderr || r.stdout, secs: r.secs };
  const failed = [];
  let total = 0;
  const walk = (suite, path) => {
    for (const s of suite.suites ?? []) walk(s, [...path, s.title]);
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        total++;
        if (t.status !== 'expected' && t.status !== 'skipped') {
          const res = t.results?.at(-1);
          failed.push({ title: `[${t.projectName}] ${spec.title}`, why: res?.error?.message ?? res?.errors?.map((e) => e.message).join('\n') ?? 'failed' });
        }
      }
    }
  };
  walk(j, []);
  const crash = (j.errors ?? []).map((e) => e.message).join('\n');
  return { name: 'screens', ok: failed.length === 0 && !crash, total, failed, crash: crash || undefined, secs: r.secs };
}

/** Tests for the Android crash check script (simulated phone). */
function crashCheckScript() {
  const r = run('python3', ['-m', 'unittest', 'scripts/android/test_crash_check.py']);
  const text = (r.stderr || '') + (r.stdout || '');
  const total = Number(/Ran (\d+) test/.exec(text)?.[1] ?? 0);
  const failed = [...text.matchAll(/^(?:FAIL|ERROR): (\S+)/gm)].map((m) => ({ title: `crash-check script › ${m[1]}`, why: text.split(/^={10,}$/m).slice(1).join('\n').slice(0, 4000) }));
  const ok = r.status === 0 && /^OK/m.test(text);
  return { name: 'crash-check script', ok, total, failed, crash: ok || failed.length ? undefined : text.slice(-3000), secs: r.secs };
}

// The crash check script's own tests (~110 s) run on their own: when that
// script changes, and on GitHub before every pretend-phone check.
const results =
  mode === 'quick' ? [unit(true)]
  : mode === 'screens' ? [screens()]
  : mode === 'crash-check' ? [crashCheckScript()]
  : [unit(false), screens()];

const allFailed = results.flatMap((r) => r.failed);
const crashed = results.filter((r) => r.crash);

if (allFailed.length === 0 && crashed.length === 0 && results.every((r) => r.ok)) {
  console.log(`✔ All passed — ${results.map((r) => `${r.name} ${r.total} (${r.secs}s)`).join(', ')}`);
  process.exit(0);
}

console.log(`✘ ${allFailed.length} failed${crashed.length ? `, ${crashed.map((r) => r.name).join('+')} could not run` : ''}`);
for (const f of allFailed) console.log(`  - ${f.title}`);
const first = allFailed[0];
console.log('\nReason for the first problem:\n' + strip(first ? first.why : crashed[0]?.crash).slice(0, 4000));
process.exit(1);
