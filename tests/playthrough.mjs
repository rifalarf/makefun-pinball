import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = '/home/ubuntu/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const PORT = 8089;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer(url, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await sleep(100);
  }
  throw new Error(`Server at ${url} did not start within ${timeoutMs}ms`);
}

async function main() {
  const server = spawn(process.execPath, ['serve.ts', '--port', String(PORT)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const externalRequests = [];

  let browser;
  try {
    await waitForServer(BASE_URL);
    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('request', (req) => {
      const u = req.url();
      if (!u.startsWith(BASE_URL) && !u.startsWith('data:')) {
        externalRequests.push(u);
      }
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__NEON_TIDE__));

    // 1. Verify title screen
    let state = await page.evaluate(() => window.__NEON_TIDE__.snapshot);
    assert.equal(state.phase, 'title');

    // 2. Start game with Space & verify paused plunger cannot launch out of sync
    await page.keyboard.press('Space');
    await sleep(80);
    state = await page.evaluate(() => window.__NEON_TIDE__.snapshot);
    assert.equal(state.phase, 'playing');
    assert.equal(state.ballsRemaining, 3);
    assert.equal(state.ballInShooter, true);

    await page.keyboard.press('KeyP');
    await sleep(40);
    await page.keyboard.down('Space');
    await sleep(220);
    await page.keyboard.up('Space');
    await sleep(120);
    const pausedLaunch = await page.evaluate(() => window.__NEON_TIDE__);
    assert.equal(pausedLaunch.snapshot.phase, 'paused');
    assert.equal(pausedLaunch.snapshot.ballInShooter, true);
    assert.ok(pausedLaunch.physics.balls[0].x > 486, 'paused plunger release must not launch ball');
    await page.keyboard.press('KeyP');
    await sleep(40);

    // 3. Launch ball with Space hold & release
    await page.keyboard.down('Space');
    await sleep(620);
    await page.keyboard.up('Space');
    await sleep(900);

    const postLaunch = await page.evaluate(() => window.__NEON_TIDE__);
    assert.equal(postLaunch.snapshot.ballInShooter, false, 'ball should have launched out of shooter');
    assert.ok(
      postLaunch.physics.balls.some((b) => b.x < 486),
      'ball should have entered playfield past shooter divider',
    );

    // 4. Test pause (P) & mute (M)
    await page.keyboard.press('KeyP');
    await sleep(60);
    assert.equal((await page.evaluate(() => window.__NEON_TIDE__.snapshot.phase)), 'paused');
    await page.keyboard.press('KeyP');
    await sleep(60);
    assert.equal((await page.evaluate(() => window.__NEON_TIDE__.snapshot.phase)), 'playing');

    await page.keyboard.press('KeyM');
    await sleep(40);
    assert.equal((await page.evaluate(() => window.__NEON_TIDE__.muted)), true);
    await page.keyboard.press('KeyM');
    await sleep(40);
    assert.equal((await page.evaluate(() => window.__NEON_TIDE__.muted)), false);

    // 5. Play actively for up to 18s with real flipper presses + nudge, verifying flipper moves ball & score > 0
    let flipperHitBall = false;
    let nudged = false;
    const playStart = Date.now();
    while (Date.now() - playStart < 18000) {
      const data = await page.evaluate(() => window.__NEON_TIDE__);
      if (data.snapshot.ballInShooter) {
        await page.keyboard.down('Space');
        await sleep(550);
        await page.keyboard.up('Space');
        await sleep(450);
        continue;
      }
      if (!nudged && data.physics.balls.length > 0) {
        await page.keyboard.press('ArrowLeft');
        nudged = true;
      }
      for (const b of data.physics.balls) {
        if (b.y > 670 && b.y < 815 && b.vy > 40) {
          const key = b.x < 259 ? 'KeyZ' : 'Slash';
          await page.keyboard.down(key);
          for (let check = 0; check < 6; check++) {
            await sleep(30);
            const after = await page.evaluate(() => window.__NEON_TIDE__.physics.balls);
            if (after.some((nb) => nb.id === b.id && nb.vy < -180)) {
              flipperHitBall = true;
              break;
            }
          }
          await page.keyboard.up(key);
        }
      }
      if (flipperHitBall && data.snapshot.score > 0 && Date.now() - playStart > 4500) {
        break;
      }
      await sleep(25);
    }

    const midGame = await page.evaluate(() => window.__NEON_TIDE__.snapshot);
    assert.ok(flipperHitBall, 'expected flipper key press to strike ball strongly upward (vy < -180)');
    assert.ok(midGame.score > 0, `expected score > 0 after active play, got ${midGame.score}`);
    console.log(`Active play verified: score=${midGame.score}, flipperHitBall=${flipperHitBall}`);

    // 6. Let all balls drain to reach gameover (launching next balls when ready)
    const drainDeadline = Date.now() + 120000;
    let sawDrainToNextBall = false;
    while (Date.now() < drainDeadline) {
      const snap = await page.evaluate(() => window.__NEON_TIDE__.snapshot);
      if (snap.ballsRemaining < 3) sawDrainToNextBall = true;
      if (snap.phase === 'gameover') break;
      if (snap.ballInShooter) {
        await page.keyboard.down('Space');
        await sleep(520);
        await page.keyboard.up('Space');
        await sleep(600);
      } else {
        await sleep(200);
      }
    }

    const gameOverSnap = await page.evaluate(() => window.__NEON_TIDE__.snapshot);
    assert.equal(gameOverSnap.phase, 'gameover', `expected gameover, got ${gameOverSnap.phase}`);
    assert.ok(sawDrainToNextBall, 'expected ball count to advance across drains');
    const savedHigh = await page.evaluate(() => Number(localStorage.getItem('neon_tide_high_score')));
    assert.ok(savedHigh >= gameOverSnap.score && savedHigh > 0, `expected localStorage highScore > 0, got ${savedHigh}`);
    console.log(`Drain & Game Over verified: finalScore=${gameOverSnap.score}, savedHigh=${savedHigh}`);

    // 7. Restart with Space
    await page.keyboard.press('Space');
    await sleep(100);
    const restarted = await page.evaluate(() => window.__NEON_TIDE__.snapshot);
    assert.equal(restarted.phase, 'playing');
    assert.equal(restarted.score, 0);
    assert.equal(restarted.ballsRemaining, 3);
    assert.equal(restarted.highScore, savedHigh);
    console.log('Restart verified cleanly.');

    // 8. Capture 4 real screenshots via ?shot=...
    mkdirSync('screenshots', { recursive: true });
    const shots = JSON.parse(readFileSync('shots.json', 'utf8'));
    for (const shot of shots) {
      await page.goto(`${BASE_URL}/${shot.query}`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.__NEON_TIDE__));
      await sleep(150);

      let buf = null;
      for (const quality of [90, 84, 76, 68]) {
        const candidate = await page.screenshot({ type: 'jpeg', quality });
        if (candidate.byteLength <= 262144) {
          buf = candidate;
          break;
        }
      }
      assert.ok(buf, `could not compress ${shot.name} under 256 KiB`);
      const outPath = join('screenshots', shot.name);
      writeFileSync(outPath, buf);
      const size = statSync(outPath).size;
      console.log(`Captured ${outPath}: ${size} bytes`);
    }

    assert.deepEqual(consoleErrors, [], `console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(externalRequests, [], `external requests: ${externalRequests.join('; ')}`);
    console.log('Playthrough and screenshot capture passed with ZERO console/page/network errors.');
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
