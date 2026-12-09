import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STARTER_VENDOR_PATH =
  '/home/ubuntu/pinball-kit-work/best-pinball-game-20261208-1600-kit/starter/vendor/makefun-game.ts';

test('vendor/makefun-game.ts matches starter kit byte-for-byte', () => {
  const ours = readFileSync('vendor/makefun-game.ts');
  const starter = readFileSync(STARTER_VENDOR_PATH);
  assert.equal(Buffer.compare(ours, starter), 0);
});

test('shots.json defines the 4 NEON TIDE screenshots in cover-first order', () => {
  const shots = JSON.parse(readFileSync('shots.json', 'utf8'));
  assert.deepEqual(
    shots.map((s) => s.name),
    ['1-cover.jpg', '2-ramp.jpg', '3-multiball.jpg', '4-title.jpg'],
  );
  assert.deepEqual(
    shots.map((s) => s.query),
    ['?shot=cover', '?shot=ramp', '?shot=multiball', '?shot=title'],
  );
});

test('main.ts writes deterministic dossier.json under 1.5 MiB when screenshots exist', () => {
  assert.ok(existsSync('screenshots/1-cover.jpg'), 'screenshots/1-cover.jpg must exist before running protocol check');
  const outA = mkdtempSync(join(tmpdir(), 'neontide-a-'));
  const outB = mkdtempSync(join(tmpdir(), 'neontide-b-'));
  try {
    execFileSync(process.execPath, ['main.ts'], { env: { ...process.env, MAKEFUN_OUTPUT_DIR: outA } });
    execFileSync(process.execPath, ['main.ts'], { env: { ...process.env, MAKEFUN_OUTPUT_DIR: outB } });
    const dA = readFileSync(join(outA, 'dossier.json'));
    const dB = readFileSync(join(outB, 'dossier.json'));
    assert.equal(Buffer.compare(dA, dB), 0, 'dossier.json must be deterministic across runs');
    assert.ok(dA.byteLength <= 1_572_864, `dossier.json ${dA.byteLength} exceeds 1.5 MiB`);
  } finally {
    rmSync(outA, { recursive: true, force: true });
    rmSync(outB, { recursive: true, force: true });
  }
});
