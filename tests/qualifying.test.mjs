import {test} from 'node:test';
import assert from 'node:assert/strict';
import {access, mkdir, mkdtemp, readFile, rm, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {chromium} from 'playwright';
import {applyMigrations, basic, startWorker} from './local-worker.mjs';

test('the build admits only candidates with a complete set of published poses', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pvp-qualifying-art-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  for (const file of ['arena-preview.html', 'arena.js', 'roster.mjs']) {
    await symlink(resolve(file), join(root, file));
  }
  await mkdir(join(root, 'images/qualifying'), {recursive: true});
  await symlink(resolve('images/other'), join(root, 'images/other'));
  const sample = resolve('images/fighters/800h/Alan-Star-1.png');
  const sprite = (id, corner, pose) => join(root, 'images/qualifying', id + '-' + corner + '-' + pose + '.png');
  for (const id of [29, 30]) {
    for (const corner of ['red', 'white']) {
      for (const pose of ['neutral', 'win', 'lose']) {
        if (id === 30 && corner === 'white' && pose === 'lose') continue;
        await symlink(sample, sprite(id, corner, pose));
      }
    }
  }
  await promisify(execFile)(process.execPath, [resolve('build-arena.mjs')], {cwd: root});
  const manifest = JSON.parse(await readFile(join(root, 'arena-assets/arena/qualifying-roster.json')));
  assert.deepEqual(manifest, [{id: 29, bespoke: true}]);
  await access(join(root, 'arena-assets/images/qualifying/29-white-lose.png'));
  await assert.rejects(access(join(root, 'arena-assets/images/qualifying/30-red-win.png')));
});

test('qualifying pairs are distinct, authenticated, repeatable and isolated from registered results', async t => {
  const {worker, base, db} = await startWorker({qualifying: true, practice: true});
  t.after(() => worker.dispose());
  const path = base + '/api/qualifying';
  const draw = async () => (await fetch(path)).json();
  const post = (vote, origin = base) => fetch(path, {
    method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify(vote)
  });
  const roster = JSON.parse(await readFile('arena-assets/arena/qualifying-roster.json'));
  const response = await fetch(base + '/', {redirect: 'manual'});
  assert.equal(response.headers.get('Location'), base + '/qualifying/');
  assert.equal((await fetch(base + '/api/health')).status, 200);
  assert.equal((await fetch(base + '/api/battle?code=MANUAL-01')).status, 404);
  assert.equal((await fetch(base + '/test')).status, 404);
  assert.match(await (await fetch(base + '/rules')).text(), /QUALIFYING SESSION/);

  const round = await draw();
  assert.notEqual(round.red, round.white);
  const [, red, white, signature] = round.token.split('.');
  assert.ok(roster.some(candidate => candidate.id === Number(red)));
  assert.ok(roster.some(candidate => candidate.id === Number(white)));
  const vote = {token: round.token, winner: 'red', notes: '=example'};
  assert.equal((await post(vote, 'https://other.invalid')).status, 403);
  assert.equal((await post({...vote, token: [round.id, white, red, signature].join('.')})).status, 400);
  const accepted = await Promise.all([post(vote), post(vote)]);
  for (const receipt of accepted) assert.deepEqual(await receipt.json(), {success: true, operationId: round.id});
  assert.equal((await post({...vote, winner: 'white'})).status, 409);
  const next = await draw();
  assert.notEqual(next.id, round.id);
  assert.notEqual(next.red, next.white);
  assert.equal((await post({token: next.token, winner: 'white', notes: ''})).status, 200);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM qualifying_votes').first()).n, 2);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM judge_events').first()).n, 0);

  assert.equal((await fetch(base + '/admin/qualifying.csv')).status, 401);
  const admin = async route => (await fetch(base + route, {headers: {Authorization: basic}})).text();
  const standings = await admin('/admin/qualifying.csv');
  assert.equal(standings.split('\r\n').length, 51);
  assert.match(standings, /id,name,drawable,votes,wins,losses,winPct/);
  assert.match(await admin('/admin/qualifying-votes.csv'), /"'=example"/);
  assert.doesNotMatch(await admin('/admin/audit.csv'), /example/);
});

test('qualifying availability requires its migration and a signing key', async t => {
  const unconfigured = await startWorker({qualifying: true, signingKey: ''});
  t.after(() => unconfigured.worker.dispose());
  assert.equal((await fetch(unconfigured.base + '/api/health')).status, 503);
  assert.equal((await fetch(unconfigured.base + '/api/qualifying')).status, 503);
  const missingMigration = await startWorker({qualifying: true, migrate: false});
  t.after(() => missingMigration.worker.dispose());
  assert.equal((await fetch(missingMigration.base + '/api/health')).status, 503);
  await applyMigrations(missingMigration.db, ['0006_qualifying_votes.sql']);
  assert.equal((await fetch(missingMigration.base + '/api/health')).status, 200);
  const closed = await startWorker();
  t.after(() => closed.worker.dispose());
  assert.equal((await fetch(closed.base + '/api/qualifying')).status, 404);
});

test('qualifying arena changes poses and recovers an offline vote before accepting another round', {timeout: 30000}, async t => {
  const {worker, base, db} = await startWorker({qualifying: true});
  t.after(() => worker.dispose());
  const profile = await mkdtemp(join(tmpdir(), 'pvp-qualifying-browser-'));
  t.after(() => rm(profile, {recursive: true, force: true}));
  const system = '/usr/bin/chromium';
  const hasSystem = await access(system).then(() => true, () => false);
  const browser = await chromium.launch({
    executablePath: process.env.PVP_CHROMIUM || (hasSystem ? system : undefined),
    args: ['--disable-dev-shm-usage', '--no-proxy-server'],
    env: {...process.env, XDG_CONFIG_HOME: profile, XDG_CACHE_HOME: profile}
  });
  try {
    const context = await browser.newContext({viewport: {width: 390, height: 844}});
    const page = await context.newPage();
    await page.goto(base);
    await page.getByRole('heading', {name: 'Qualifying Session'}).waitFor();
    assert.equal(await page.getByLabel('Mince Meet #').isVisible(), false);
    const [winPose, losePose] = [
      page.waitForResponse(r => r.ok() && /-(?:2|win)\.png$/.test(r.url())),
      page.waitForResponse(r => r.ok() && /-(?:3|lose)\.png$/.test(r.url()))
    ];
    await page.locator('input[value=red]').check();
    await Promise.all([winPose, losePose]);
    await context.setOffline(true);
    await page.getByRole('button', {name: /CAST VOTE/}).evaluate(button => {button.click(); button.click();});
    await page.getByText(/Pending votes are saved/).waitFor();
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM qualifying_votes').first()).n, 0);
    await context.setOffline(false);
    await page.getByText(/Vote confirmed\. Receipt:/).waitFor();
    const next = page.waitForResponse(r => r.ok() && r.url().endsWith('/api/qualifying') && r.request().method() === 'GET');
    await page.getByRole('button', {name: 'Next pair'}).click();
    await next;
    await page.locator('input[value=white]').check();
    await page.getByRole('button', {name: /CAST VOTE/}).click();
    await page.getByText(/Vote confirmed\. Receipt:/).waitFor();
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM qualifying_votes').first()).n, 2);
  } finally {
    await browser.close();
  }
});
