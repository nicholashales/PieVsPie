import { qualifyingCandidates } from './qualifying-roster.mjs';
import { sameOrigin } from './battle.js';

const byId = new Map(qualifyingCandidates.map(fighter => [fighter.id, fighter.name]));
const encoder = new TextEncoder();
const json = (body, status = 200) => Response.json(body, {status, headers: {'Cache-Control': 'no-store'}});
const tokenPattern = /^([a-f0-9-]{36})\.(\d{1,4})\.(\d{1,4})\.([A-Za-z0-9_-]{43})$/;
export const qualifyingEnabled = env => env.SITE_MODE === 'qualifying';
export const qualifyingConfigured = env => typeof env.QUALIFYING_SIGNING_KEY === 'string' &&
  /^[0-9a-f]{64}$/i.test(env.QUALIFYING_SIGNING_KEY);

function signKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign', 'verify']);
}

function randomIndex(size) {
  const choice = new Uint32Array(1);
  const limit = 2 ** 32 - (2 ** 32 % size);
  do { crypto.getRandomValues(choice); } while (choice[0] >= limit);
  return choice[0] % size;
}

export async function availableCandidates(request, env) {
  const response = await env.ASSETS.fetch(new Request(new URL('/arena/qualifying-roster.json', request.url)));
  if (!response.ok) throw new Error('Qualifying artwork manifest unavailable');
  const entries = await response.json();
  if (!Array.isArray(entries)) throw new Error('Invalid qualifying artwork manifest');
  return entries.filter(fighter => fighter.bespoke === true && byId.has(fighter.id));
}

async function newRound(key, fighters) {
  if (fighters.length < 2) return json({error: 'At least two characters need completed artwork'}, 503);
  const red = randomIndex(fighters.length);
  const pick = randomIndex(fighters.length - 1);
  const white = pick + Number(pick >= red);
  const id = crypto.randomUUID();
  const payload = [id, fighters[red].id, fighters[white].id].join('.');
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(payload)));
  const signature = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return json({id, token: payload + '.' + signature, red: byId.get(fighters[red].id), white: byId.get(fighters[white].id),
    art: {red: fighters[red].bespoke ? fighters[red].id : null, white: fighters[white].bespoke ? fighters[white].id : null}});
}

export const ratingFields = ["pun_quality","style","humour","detail","finishing_moves"];
export async function ensureRatings(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS qualifying_ratings (round_id TEXT NOT NULL, fighter_id INTEGER NOT NULL, pun_quality INTEGER CHECK (pun_quality IS NULL OR (typeof(pun_quality)='integer' AND pun_quality BETWEEN 0 AND 100)), style INTEGER CHECK (style IS NULL OR (typeof(style)='integer' AND style BETWEEN 0 AND 100)), humour INTEGER CHECK (humour IS NULL OR (typeof(humour)='integer' AND humour BETWEEN 0 AND 100)), detail INTEGER CHECK (detail IS NULL OR (typeof(detail)='integer' AND detail BETWEEN 0 AND 100)), finishing_moves INTEGER CHECK (finishing_moves IS NULL OR (typeof(finishing_moves)='integer' AND finishing_moves BETWEEN 0 AND 100)), PRIMARY KEY(round_id,fighter_id), FOREIGN KEY(round_id) REFERENCES qualifying_votes(round_id))").run();
}
function parseRatings(value) {
  if (value === undefined) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2) throw new Error('Invalid ratings');
  return ['red','white'].map(corner => {
    const scores = value[corner];
    if (!scores || typeof scores !== 'object' || Array.isArray(scores) || Object.keys(scores).length !== ratingFields.length) throw new Error('Invalid ratings');
    return ratingFields.map(field => {
      const n = scores[field];
      if (n !== null && (!Number.isInteger(n) || n < 0 || n > 100)) throw new Error('Invalid rating');
      return n;
    });
  });
}
export async function fighterRatings(db) {
  await ensureRatings(db);
  const {results} = await db.prepare('SELECT fighter_id,' + ratingFields.map(f => 'ROUND(AVG('+f+'),2) AS '+f+',COUNT('+f+') AS '+f+'_count').join(',') + ' FROM qualifying_ratings GROUP BY fighter_id').all();
  const indexed = new Map(results.map(row => [row.fighter_id,row]));
  return [...byId].map(([id,name]) => ({id,name,...Object.fromEntries(ratingFields.flatMap(f => [[f,null],[f+'_count',0]])),...indexed.get(id)}));
}
async function recordVote(request, db, key) {
  if (!sameOrigin(request)) return json({error: 'Same-origin request required'}, 403);
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json({error: 'JSON required'}, 415);
  }
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 32000) return json({error: 'Request too large'}, 413);
    body = JSON.parse(raw);
  } catch {
    return json({error: 'Invalid JSON'}, 400);
  }
  const match = typeof body?.token === 'string' && tokenPattern.exec(body.token);
  if (!match || !['red', 'white'].includes(body.winner) || typeof body.notes !== 'string' || body.notes.length > 4000) {
    return json({error: 'Invalid qualifying vote'}, 400);
  }
  const [token, id, redId, whiteId, signature] = match;
  const red = Number(redId);
  const white = Number(whiteId);
  if (red === white || !byId.has(red) || !byId.has(white)) return json({error: 'Invalid qualifying pair'}, 400);
  const bytes = Uint8Array.from(atob(signature.replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0));
  const valid = await crypto.subtle.verify('HMAC', key, bytes, encoder.encode(token.slice(0, token.lastIndexOf('.'))));
  if (!valid) return json({error: 'Invalid qualifying round'}, 400);
  const winner = body.winner === 'red' ? red : white;
  let ratings;
  try { ratings = parseRatings(body.ratings); } catch { return json({error: 'Invalid ratings: use whole numbers from 0 to 100 or null'},400); }
  const insert = db.prepare('INSERT INTO qualifying_votes(round_id,red_id,white_id,winner_id,notes) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING').bind(id, red, white, winner, body.notes);
  if (ratings) {
    await ensureRatings(db);
    // Atomic batch. Only a newly inserted vote may create ratings. Existing rounds are immutable.
    const add = (fighter, values) => db.prepare('INSERT INTO qualifying_ratings(round_id,fighter_id,' + ratingFields.join(',') + ') SELECT ?,?,?,?,?,?,? WHERE changes() > 0 AND EXISTS (SELECT 1 FROM qualifying_votes WHERE round_id=? AND red_id=? AND white_id=? AND winner_id=? AND notes=?) ON CONFLICT DO NOTHING').bind(id,fighter,...values,id,red,white,winner,body.notes);
    await db.batch([insert,add(red,ratings[0]),add(white,ratings[1])]);
  } else await insert.run();
  const saved = await db.prepare('SELECT red_id,white_id,winner_id,notes FROM qualifying_votes WHERE round_id=?').bind(id).first();
  if (!saved) return json({error: 'Vote could not be confirmed'}, 503);
  if (saved.red_id !== red || saved.white_id !== white || saved.winner_id !== winner || saved.notes !== body.notes) {
    return json({error: 'A different vote was already saved for this round'}, 409);
  }
  if (ratings) {
    const {results} = await db.prepare('SELECT fighter_id,'+ratingFields.join(',')+' FROM qualifying_ratings WHERE round_id=?').bind(id).all();
    if (results.length !== 2 || [red,white].some((fighter,i) => {
      const row = results.find(r => r.fighter_id === fighter);
      return !row || ratingFields.some((f,j) => row[f] !== ratings[i][j]);
    })) return json({error:'Different ratings already saved for this round'},409);
  }
  return json({success: true, operationId: id});
}

export async function qualifying(request, env) {
  if (!qualifyingEnabled(env)) return json({error: 'Qualifying is closed'}, 404);
  if (!qualifyingConfigured(env)) return json({error: 'Qualifying is not configured'}, 503);
  try {
    const key = await signKey(env.QUALIFYING_SIGNING_KEY);
    if (request.method === 'GET') return await newRound(key, await availableCandidates(request, env));
    if (request.method === 'POST') return await recordVote(request, env.DB, key);
    return json({error: 'Method not allowed'}, 405);
  } catch (error) {
    console.error('Qualifying could not complete', error);
    return json({error: 'Qualifying is temporarily unavailable'}, 503);
  }
}

export async function qualifyingStandings(db, candidates) {
  const {results} = await db.prepare(`
    SELECT fighter_id, COUNT(*) AS votes, SUM(won) AS wins FROM (
      SELECT red_id AS fighter_id, winner_id=red_id AS won FROM qualifying_votes
      UNION ALL
      SELECT white_id, winner_id=white_id FROM qualifying_votes
    ) GROUP BY fighter_id
  `).all();
  const byFighter = new Map(results.map(row => [row.fighter_id, row]));
  const active = new Set(candidates.map(candidate => candidate.id));
  const rows = Array.from(byId).filter(([id]) => active.has(id)).map(([id, name]) => {
    const {votes, wins} = byFighter.get(id) ?? {votes: 0, wins: 0};
    return {id, name, drawable: active.has(id) ? 'yes' : 'no', votes, wins, losses: votes - wins, winPct: votes ? 100 * wins / votes : null};
  });
  return rows.sort((a, b) => (b.winPct ?? -1) - (a.winPct ?? -1) || b.votes - a.votes || a.id - b.id);
}
