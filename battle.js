import {browserIdentity,withBrowser,ipIdentity} from './vote-identity.js';
import { fighterNames } from './roster.mjs';

export const demoCode = code => typeof code === 'string' && /^DEMO-[A-Za-z0-9-]{1,64}$/.test(code);
export const registeredCode = code => typeof code === 'string' &&
  /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(code) && !/^(DEMO-|TEST-|ARENA-TEST-)/i.test(code);
const securedCode = code => typeof code === 'string' && /^\d{4}$/.test(code);
const invalidVerification = () => json({error: 'Code or fighter verification failed. Check the card and try again.'}, 403);
async function verifyAccess(request, env, code, proof, writing=false) {
  if (!env.BATTLE_RATE_LIMITER) return json({error:'Fight verification is temporarily unavailable'},503);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const qr = proof != null && Object.hasOwn(proof,'token');
  // Manual lookups are rate-limited by client and code. QR guesses and vote writes are limited too.
  const limit = async key => (await env.BATTLE_RATE_LIMITER.limit({key})).success;
  if ((!qr && !await limit('manual:'+ip)) || (writing && !await limit('write:'+ip+':'+code))) {
    return json({error:'Too many attempts. Please wait and try again.'},429);
  }
  const row = await env.DB.prepare('SELECT s.red_id,s.white_id,s.token_hash,st.token_hash AS short_token_hash FROM mince_meet_security s JOIN registered_fights f ON f.fight_code=s.fight_code LEFT JOIN mince_meet_short_tokens st ON st.fight_code=s.fight_code WHERE s.fight_code=? AND f.active=1').bind(code).first();
  const validPair = row && Number.isSafeInteger(proof?.redId) && Number.isSafeInteger(proof?.whiteId) &&
    proof.redId !== proof.whiteId && proof.redId === row.red_id && proof.whiteId === row.white_id;
  let validToken = !qr;
  if (qr && typeof proof.token === 'string' && /^(?:[A-Za-z0-9_-]{16}|[A-Za-z0-9_-]{32})$/.test(proof.token)) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof.token)));
    const hex = Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('');
    let difference = 0;
    const expected = (proof.token.length === 16 ? row?.short_token_hash : row?.token_hash) || '0'.repeat(64);
    for(let i=0;i<64;i++) difference |= hex.charCodeAt(i)^expected.charCodeAt(i);
    validToken = difference === 0;
  }
  if (!validPair || !validToken) {
    if (qr && !await limit('qr-fail:'+ip)) return json({error:'Too many attempts. Please wait and try again.'},429);
    return invalidVerification();
  }
  return {red:row.red_id,white:row.white_id};
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUUID = value => typeof value === 'string' && uuid.test(value);
const json = (body, status = 200) => Response.json(body, {status, headers: {'Cache-Control': 'no-store'}});
const conflict = () => json({error: 'Battle pairing or revision changed. Reload and review the current votes.'}, 409);
const receipt = operationId => json({success: true, operationId});

export function sameOrigin(request) {
  return request.headers.get('Origin') === new URL(request.url).origin;
}

async function pairFor(db, code, demo) {
  const sql = demo ? 'SELECT code,red,white FROM battle_pairs WHERE code=?' :
    'SELECT fight_code AS code,red_fighter AS red,white_fighter AS white FROM registered_fights WHERE fight_code=? AND active=1';
  return db.prepare(sql).bind(code).first();
}

async function operation(db, id) {
  return db.prepare('SELECT * FROM judge_events WHERE operation_id=?').bind(id).first();
}

async function readBattle(db, code, demo, art) {
  const pair = await pairFor(db, code, demo);
  if (!pair) return json({error: 'Battle not found'}, 404);
  const {results: votes} = await db.prepare(
    "SELECT judge_id,revision,winner,notes FROM counted_judges WHERE code=? AND action<>'remove' ORDER BY seq"
  ).bind(code).all();
  const redVotes = votes.filter(vote => vote.winner === pair.red).length;
  const whiteVotes = votes.length - redVotes;
  return json({pair, ...(art ? {art} : {}), votes, redVotes, whiteVotes, redScore: votes.length ? redVotes / votes.length : 0,
    whiteScore: votes.length ? whiteVotes / votes.length : 0});
}

async function appendVote(db, p, demo, audit) {
  const matches = event => event && event.code === p.code && event.judge_id === p.judgeId &&
    event.revision === p.revision && event.action === p.action && event.winner === p.winner && event.notes === p.notes;
  async function acknowledge(event) {
    if (!matches(event)) return conflict();
    if (demo) {
      const pair = await pairFor(db, p.code, true);
      if (pair?.red !== p.red || pair?.white !== p.white) return conflict();
    }
    return receipt(p.operationId);
  }
  const previous = await operation(db, p.operationId);
  if (previous) return acknowledge(previous);

  const pair = await pairFor(db, p.code, demo);
  if (!pair && (!demo || p.action !== 'add')) return json({error: 'Battle not found'}, 404);
  if (demo && (!fighterNames.has(p.red) || !fighterNames.has(p.white) || p.red === p.white)) {
    return json({error: 'Choose two different practice fighters'}, 400);
  }
  if (demo && pair && (p.red !== pair.red || p.white !== pair.white)) return conflict();
  const {red, white} = pair ?? p;
  if (![red, white].includes(p.winner)) return json({error: 'Winner must belong to the registered battle'}, 400);

  const eligible = demo ? '' :
    'AND EXISTS(SELECT 1 FROM registered_fights WHERE fight_code=? AND red_fighter=? AND white_fighter=? AND active=1)';
  const eligibility = demo ? [] : [p.code, red, white];
  const statements = [];
  if (p.action === 'add') {
    statements.push(db.prepare(`
      INSERT INTO battle_pairs(code,red,white) SELECT ?,?,?
      WHERE NOT EXISTS(SELECT 1 FROM judge_events WHERE operation_id=?) ${eligible}
      ON CONFLICT(code) DO NOTHING
    `).bind(p.code, red, white, p.operationId, ...eligibility));
  }
  statements.push(db.prepare(`
    INSERT INTO judge_events(operation_id,code,judge_id,revision,action,winner,notes)
    SELECT ?,?,?,?,?,?,?
    WHERE EXISTS(SELECT 1 FROM battle_pairs WHERE code=? AND red=? AND white=?) ${eligible}
    AND (
      (?='add' AND NOT EXISTS(SELECT 1 FROM judge_events WHERE code=? AND judge_id=?))
      OR (?<>'add' AND EXISTS(SELECT 1 FROM current_judges WHERE code=? AND judge_id=? AND revision=? AND action<>'remove'
        AND (?<>'remove' OR (winner=? AND notes=?))))
    )
    ON CONFLICT DO NOTHING
  `).bind(p.operationId, p.code, p.judgeId, p.revision, p.action, p.winner, p.notes,
    p.code, red, white, ...eligibility, p.action, p.code, p.judgeId, p.action, p.code, p.judgeId, p.revision - 1, p.action, p.winner, p.notes));
  statements.push(db.prepare(`
    INSERT INTO vote_provenance(scope,operation_id,method,browser_id,ip_id)
    SELECT ?,operation_id,?,?,? FROM judge_events WHERE operation_id=? AND code=? AND judge_id=?
    AND revision=? AND action=? AND winner=? AND notes=? ON CONFLICT DO NOTHING
  `).bind(audit.scope,audit.method,audit.browser,audit.ip,p.operationId,p.code,p.judgeId,p.revision,p.action,p.winner,p.notes));
  await db.batch(statements);
  return acknowledge(await operation(db, p.operationId));
}

export async function battle(request, env) {
  const url = new URL(request.url);
  const trial = env.SITE_MODE === 'test';
  const canUseDemo = !trial && env.ENABLE_PRACTICE === 'true';
  const accepts = code => trial ? securedCode(code) : registeredCode(code) || (canUseDemo && demoCode(code));
  try {
    if (request.method === 'GET') {
      const code = url.searchParams.get('code');
      if (securedCode(code)) return invalidVerification();
      return accepts(code) ? await readBattle(env.DB, code, demoCode(code)) : json({error: 'Invalid fight code'}, 400);
    }
    if (request.method !== 'POST') return json({error: 'Method not allowed'}, 405);
    if (!sameOrigin(request)) return json({error: 'Same-origin request required'}, 403);
    if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json({error: 'JSON required'}, 415);
    }
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 24000) return json({error: 'Request too large'}, 413);
    let p;
    try { p = JSON.parse(raw); } catch { return json({error: 'Invalid JSON'}, 400); }
    if (p?.action === 'verify' && securedCode(p.code)) {
      const art = await verifyAccess(request,env,p.code,p.verification);
      if (art instanceof Response) return art;
      return withBrowser(await readBattle(env.DB,p.code,false,art), browserIdentity(request));
    }
    if (!p || !accepts(p.code) || !isUUID(p.operationId) || !isUUID(p.judgeId) ||
        !['add', 'edit', 'remove'].includes(p.action) || !Number.isSafeInteger(p.revision) ||
        (p.action === 'add' ? p.revision !== 1 : p.revision < 2) ||
        typeof p.winner !== 'string' || typeof p.notes !== 'string' || p.notes.length > 4000) {
      return json({error: 'Invalid operation'}, 400);
    }
    if (securedCode(p.code)) {
      const art = await verifyAccess(request,env,p.code,p.verification,true);
      if (art instanceof Response) return art;
    }
    const browser = browserIdentity(request);
    // The method follows the proof that verifyAccess validated on this write.
    const method = securedCode(p.code) ? (Object.hasOwn(p.verification,'token') ? 'qr' : 'manual') : 'unknown';
    const audit = {scope:trial?'trial':'official',method,browser:browser.id,ip:await ipIdentity(request,env)};
    return withBrowser(await appendVote(env.DB,p,demoCode(p.code),audit),browser);
  } catch (error) {
    console.error('Battle API unavailable', error);
    return json({error: 'Battle database unavailable'}, 503);
  }
}

export async function restoreVote(db, {operationId, seq, revision}) {
  if (!isUUID(operationId) || !Number.isSafeInteger(seq) || seq < 1 ||
      !Number.isSafeInteger(revision) || revision < 2) return 400;
  await db.prepare(`
    INSERT INTO judge_events(operation_id,code,judge_id,revision,action,winner,notes,restored_from_seq)
    SELECT ?,source.code,source.judge_id,?,'restore',source.winner,source.notes,source.seq
    FROM judge_events source JOIN current_judges current
      ON current.code=source.code AND current.judge_id=source.judge_id
    WHERE source.seq=? AND source.action<>'remove'
      AND current.action='remove' AND current.revision=?
    ON CONFLICT DO NOTHING
  `).bind(operationId, revision, seq, revision - 1).run();
  const saved = await operation(db, operationId);
  return saved?.action === 'restore' && saved.revision === revision && saved.restored_from_seq === seq ? 200 : 409;
}
