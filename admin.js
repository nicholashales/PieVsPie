import { championshipPage } from './championship-page.js';
import {integrityAdmin} from './integrity-admin.js';
import { demoCode, restoreVote, sameOrigin } from './battle.js';
import { availableCandidates, qualifyingStandings, fighterRatings, ensureRatings, ratingFields } from './qualifying.js';
import { standings, battleQuery, battleWeights } from './standings.js';
import { qualifyingCandidates } from './qualifying-roster.mjs';

const legacyFields = ['request_id', 'competition', 'fight_code', 'red_fighter', 'white_fighter', 'winner',
  'loser', 'tasting_notes', 'created_at'];
const voteFields = ['seq', 'operation_id', 'code', 'judge_id', 'revision', 'action', 'winner', 'notes', 'created_at',
  'restored_from_seq'];
const weightFields = ['code', 'red', 'white', 'red_votes', 'white_votes', 'judges', 'red_weight', 'white_weight', 'total_weight'];
const standingsFields = ['name', 'played', 'judges', 'wins', 'losses', 'winPct', 'btl'];
const headers = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => (
  {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]
));
const plain = (body, status) => new Response(body, {status, headers});
const html = body => new Response(body, {headers: {...headers, 'Content-Type': 'text/html; charset=utf-8'}});
const dateOrder = 'created_at DESC,request_id DESC';
const reports = {
  '/admin': 'Legacy results',
  '/admin/integrity': 'Vote Integrity',
  '/admin/audit': 'Audit history',
  '/admin/votes': 'Raw current votes',
  '/admin/weights': 'Battle weights',
  '/admin/standings': 'Weighted standings',
  '/admin/qualifying': 'Qualifying standings',
  '/admin/qualifying-votes': 'Raw qualifying votes',
  '/admin/qualifying-ratings': 'Final card ratings',
  '/admin/qualifying-rating-votes': 'Raw character ratings',
  '/admin/inventory': 'Private inventory'
};

async function equal(a, b) {
  const enc = new TextEncoder();
  const x = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(a)));
  const y = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(b)));
  let mismatch = 0;
  for (let i = 0; i < x.length; i++) mismatch |= x[i] ^ y[i];
  return mismatch === 0;
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

function download(fields, rows, name) {
  if (rows.length > 10000) return plain('Export exceeds 10,000 rows. Use a SQL backup for the full export.', 413);
  const text = '\uFEFF' + [fields.join(','), ...rows.map(row => fields.map(key => csvCell(row[key])).join(','))].join('\r\n');
  return new Response(text, {headers: {...headers, 'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="pievspie-' + name + '.csv"'}});
}

function restoreForm(row) {
  if (row.action === 'remove' || row.current_action !== 'remove') return '';
  return '<form method="post" action="/admin/restore">' +
    '<input type="hidden" name="seq" value="' + row.seq + '">' +
    '<input type="hidden" name="revision" value="' + (row.current_revision + 1) + '">' +
    '<input type="hidden" name="operationId" value="' + crypto.randomUUID() + '">' +
    '<button>Restore this revision</button></form>';
}

function report({path, fields, rows, page, scope, practice, paged, message, privateProducts = false}) {
  const qualifying = path.startsWith('/admin/qualifying');
  const restore = path === '/admin/audit';
  const query = scope ? '?scope=' + scope : '';
  const pageUrl = n => path + query + (query ? '&amp;' : '?') + 'page=' + n;
  const csvPath = path === '/admin' ? '/admin/results.csv' : path + '.csv';
  const shown = paged ? rows.slice(0, 100) : rows;
  const headings = fields.map(key => '<th scope="col">' + esc(key === 'product_name' ? 'Actual pie' : key) + '</th>').join('');
  const content = shown.map(row => '<tr>' + fields.map(key => {
    const value = row[key];
    return '<td>' + esc(typeof value === 'number' && !Number.isInteger(value) ? value.toFixed(4) : value) + '</td>';
  }).join('') + (restore ? '<td>' + restoreForm(row) + '</td>' : '') + '</tr>').join('');
  const nav = '<a href="/admin/championship-replay">Championship replay</a>' + Object.entries(reports).map(([url, label]) => '<a href="' + url +
    (url !== '/admin' && scope === 'demo' ? '?scope=demo' : '') + '">' + label + '</a>').join('');
  const scopes = path === '/admin' ? '<a href="/admin">All legacy</a><a href="/admin?scope=practice">Arena practice</a><a href="/admin?scope=load">Load tests</a>' :
    practice && !qualifying ? '<a href="' + path + '">Registered battles</a><a href="' + path + '?scope=demo">Demo battles</a>' : '';
  const response = html(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Pie vs Pie admin</title>
<style>body{background:#1a1a2e;color:#f4e4c1;font:16px Arial;padding:16px}a{color:#f4e4c1;margin-right:12px}
.table{overflow:auto}table{border-collapse:collapse;background:#f4e4c1;color:#1a1a2e;width:100%}
td,th{padding:10px;border-bottom:1px solid #aaa;text-align:left;overflow-wrap:anywhere}th{background:#a00000;color:white}</style>
<h1>PIE VS PIE — ${reports[path]}</h1><nav>${nav}</nav>
${privateProducts ? '<p><strong>TOP SECRET — Organiser only.</strong> Actual pie identities are visible on this page only. The CSV does not include them.</p>' : ''}
<p>${scopes}<a href="${csvPath + query}">Download CSV</a></p>${message ? '<p role="status">' + esc(message) + '</p>' : ''}
<p>${path === '/admin' ? 'Historical and synthetic legacy results' : qualifying ? 'Qualifying Session' : scope === 'demo' ? 'Demo battles' : 'Registered battles'}
${paged ? ' · Page ' + page : ''}</p>
<div class="table"><table><thead><tr>${headings}${restore ? '<th scope="col">Action</th>' : ''}</tr></thead>
<tbody>${content}</tbody></table></div><p>${paged && page > 1 ? '<a href="' + pageUrl(page - 1) + '">Previous</a>' : ''}
${paged && rows.length > 100 ? '<a href="' + pageUrl(page + 1) + '">Next</a>' : ''}</p></html>`);
  if (privateProducts) response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}

// Read only after admin authentication; never include actual pie identities in
// public assets, demo standings, or the existing shareable-format CSV export.
async function includePrivateProducts(db, rows) {
  if (!rows.length) return rows;
  const {results: products} = await db.prepare(
    'SELECT fighter_id, product_name FROM private_pie_assignments'
  ).all();
  const {results: registrations} = await db.prepare(`
    SELECT f.red_fighter AS name, s.red_id AS fighter_id
    FROM registered_fights f JOIN mince_meet_security s ON s.fight_code=f.fight_code
    UNION
    SELECT f.white_fighter AS name, s.white_id AS fighter_id
    FROM registered_fights f JOIN mince_meet_security s ON s.fight_code=f.fight_code
  `).all();
  const byId = new Map(products.map(({fighter_id, product_name}) => [Number(fighter_id), product_name]));
  const idsByName = new Map();
  // Match stable IDs from the roster and permanent card assignments. Conflicting
  // IDs intentionally show no product rather than an incorrectly revealed one.
  for (const {name, id} of qualifyingCandidates) idsByName.set(name, new Set([id]));
  for (const {name, fighter_id} of registrations) {
    if (!idsByName.has(name)) idsByName.set(name, new Set());
    idsByName.get(name).add(Number(fighter_id));
  }
  return rows.map(row => {
    const ids = idsByName.get(row.name);
    const product = ids?.size === 1 ? byId.get([...ids][0]) : undefined;
    return {...row, product_name: product || 'Not assigned / unverified'};
  });
}

// This page is reached only after the existing admin authentication and rate limit.
async function privateInventory(env) {
  const result = await env.DB.prepare(
    'SELECT fighter_id, product_name, quantity, website, pies_per_pack, regular_pack_price, regular_price_per_pie, offer_pack_price, offer_price_per_pie, vegetarian, vegan, allergens, warnings, ingredients, ingredient_source, price_source, verification_notes FROM private_pie_assignments ORDER BY inventory_order'
  ).all();
  const names = new Map(qualifyingCandidates.map(({id, name}) => [id, name]));
  const rows = result.results;
  const total = rows.reduce((sum, row) => sum + row.quantity, 0);
  function websiteLink(value, label = "Product website ↗") {
    if (!value) return "—";
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password) {
        return '<a href="' + esc(url.href) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>';
      }
    } catch { /* Do not turn malformed or non-HTTPS values into links. */ }
    return esc(value);
  }
  const columns = [
    ['pies_per_pack', 'Pies per pack'], ['regular_pack_price', 'Regular pack price'],
    ['regular_price_per_pie', 'Regular price per pie'], ['offer_pack_price', 'Offer pack price'],
    ['offer_price_per_pie', 'Offer price per pie'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan'],
    ['allergens', 'Contains allergens'], ['warnings', 'May contain / other warnings'],
    ['ingredients', 'Ingredients (grouped)'], ['ingredient_source', 'Ingredient / allergen source'],
    ['price_source', 'Price source'], ['verification_notes', 'Verification / price notes']
  ];
  const headings = columns.map(([, label]) => '<th scope="col">' + esc(label) + '</th>').join('');
  const details = row => columns.map(([key]) => {
    const value = row[key];
    const display = value == null || value === '' ? '—' : key.endsWith('_source') ? websiteLink(value, 'Source ↗') :
      key.includes('price') && typeof value === 'number' ? '£' + value.toFixed(2) : esc(value);
    return '<td>' + display + '</td>';
  }).join('');
  const content = rows.map(row => '<tr><td>' + esc(row.fighter_id) + '</td><td>' +
    esc(names.get(row.fighter_id) ?? 'Unknown fighter') + '</td><td>' + esc(row.product_name) +
    '</td><td class="quantity">' + esc(row.quantity) + '</td><td>' + websiteLink(row.website) + '</td>' + details(row) + '</tr>').join('');
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Pie vs Pie | Private inventory</title>
<style>body{background:#1a1a2e;color:#f4e4c1;font:16px Arial,sans-serif;padding:20px}a{color:inherit}nav a{margin-right:12px}
.notice{border-left:4px solid #dc143c;padding:10px;background:#303046}.summary{display:flex;gap:12px;flex-wrap:wrap;margin:18px 0}
.metric{padding:12px;background:#f4e4c1;color:#1a1a2e;min-width:110px;border-radius:4px}.metric strong{display:block;font-size:25px}
.table{overflow:auto}table{border-collapse:collapse;background:#f4e4c1;color:#1a1a2e;width:100%}
td,th{padding:9px;border-bottom:1px solid #c9bc9f;text-align:left}th{background:#a00000;color:white;white-space:nowrap}
.quantity{text-align:right;font-variant-numeric:tabular-nums}tbody a{color:#a00000}td{vertical-align:top;min-width:100px}td:nth-child(3),td:nth-child(14),td:nth-child(15),td:nth-child(18){min-width:240px}</style></head><body>
<h1>PIE VS PIE — Private inventory</h1><nav><a href="/admin/qualifying">Admin reports</a></nav>
<p class="notice"><strong>CONFIDENTIAL — Organiser only.</strong> Do not share this page with voters before the reveal. Check original packaging before providing allergen or dietary advice; missing values are not verified.</p>
<div class="summary"><div class="metric"><strong>${rows.length}</strong>Fighters</div><div class="metric"><strong>${total}</strong>Pies</div>
<div class="metric"><strong>${Math.floor(total / 2)}</strong>Potential Mince Meets</div></div>
${rows.length ? '<div class="table"><table><thead><tr><th scope="col">ID</th><th scope="col">Fighter</th><th scope="col">Product</th><th scope="col">Quantity</th><th scope="col">Website</th>'+headings+'</tr></thead><tbody>'+content+'</tbody><tfoot><tr><th colspan="3" scope="row">Total</th><th class="quantity">'+total+'</th><th colspan="'+(columns.length+1)+'"></th></tr></tfoot></table></div>' : '<p>No private inventory has been imported yet.</p>'}
</body></html>`, {headers: {...headers, 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'no-referrer'}});
}

async function restore(request, env) {
  if (!sameOrigin(request)) return plain('Same-origin request required', 403);
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded') {
    return plain('Form data required', 415);
  }
  const raw = await request.text();
  if (raw.length > 1024) return plain('Request too large', 413);
  const form = new URLSearchParams(raw);
  const seq = Number(form.get('seq'));
  const source = await env.DB.prepare('SELECT code FROM judge_events WHERE seq=?').bind(Number.isSafeInteger(seq) ? seq : 0).first();
  const demo = source && demoCode(source.code);
  if (demo && env.ENABLE_PRACTICE !== 'true') return plain('Not found', 404);
  const status = await restoreVote(env.DB, {operationId: form.get('operationId'), seq, revision: Number(form.get('revision'))});
  if (status !== 200) return plain(status === 409 ? 'Vote changed. Reload the audit before retrying.' : 'Invalid restoration', status);
  const location = '/admin/audit?restored=1' + (demo ? '&scope=demo' : '');
  return new Response(null, {status: 303, headers: {...headers, Location: location}});
}

export async function admin(request, env) {
  if (typeof env.ADMIN_PASSWORD !== 'string' || !/^[!-~]{24,}$/.test(env.ADMIN_PASSWORD) || !env.ADMIN_RATE_LIMITER) {
    return plain('Administration is disabled. Configure authentication and the rate limiter.', 503);
  }
  let supplied = '';
  try {
    const authorization = request.headers.get('Authorization') || '';
    if (authorization.startsWith('Basic ') && authorization.length < 1024) supplied = atob(authorization.slice(6));
  } catch { /* Malformed Basic credentials. */ }
  const url = new URL(request.url);
  const path = url.pathname === '/admin/results.csv' ? '/admin' : url.pathname.replace(/\.csv$/, '');
  try {
    if (!await equal(supplied, 'admin:' + env.ADMIN_PASSWORD)) {
      const key = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (!(await env.ADMIN_RATE_LIMITER.limit({key})).success) {
        return new Response('Too many attempts', {status: 429, headers: {...headers, 'Retry-After': '60'}});
      }
      return new Response('Authentication required', {status: 401,
        headers: {...headers, 'WWW-Authenticate': 'Basic realm="Pie vs Pie admin", charset="UTF-8"'}});
    }
    if (['/admin/championship-preview','/admin/championship-replay','/admin/championship-replay/'].includes(url.pathname)) return championshipPage(request, env, true);
    if (path === '/admin/integrity') return await integrityAdmin(request,env,{html,plain,esc,download});
    if (url.pathname === '/admin/restore') {
      return request.method === 'POST' ? await restore(request, env) : plain('Method not allowed', 405);
    }
    if (url.pathname === '/admin/inventory' || url.pathname === '/admin/inventory/') {
      return request.method === 'GET' ? await privateInventory(env) : plain('Method not allowed', 405);
    }
    if (path === '/admin/inventory') return plain('Not found', 404);
    if (!Object.hasOwn(reports, path)) return plain('Not found', 404);
    if (request.method !== 'GET') return plain('Method not allowed', 405);

    const csv = url.pathname.endsWith('.csv');
    const page = Math.min(10000, Math.max(1, Number.parseInt(url.searchParams.get('page'), 10) || 1));
    const practice = env.ENABLE_PRACTICE === 'true';
    const selected = url.searchParams.get('scope');
    const scope = path === '/admin' && ['practice', 'load'].includes(selected) ? selected :
      path !== '/admin' && !path.startsWith('/admin/qualifying') && practice && selected === 'demo' ? 'demo' : '';
    const filter = column => column + (scope === 'demo' ? " GLOB 'DEMO-*'" : " NOT GLOB 'DEMO-*'");
    let fields;
    let sql;
    let rows;
    const privateProducts = path === '/admin/standings' && !csv && scope !== 'demo';
    if (path === '/admin/qualifying') {
      fields = ['id', 'name', 'drawable', 'votes', 'wins', 'losses', 'winPct'];
      rows = await qualifyingStandings(env.DB, await availableCandidates(request, env));
    } else if (path === '/admin/qualifying-ratings') {
      fields = ['id','name',...ratingFields.flatMap(f => [f,f+'_count'])];
      rows = await fighterRatings(env.DB);
    } else if (path === '/admin/qualifying-rating-votes') {
      await ensureRatings(env.DB);
      fields = ['round_id','fighter_id',...ratingFields,'created_at'];
      sql = 'SELECT r.round_id,r.fighter_id,'+ratingFields.map(f=>'r.'+f).join(',')+',v.created_at FROM qualifying_ratings r JOIN qualifying_votes v ON v.round_id=r.round_id ORDER BY v.created_at DESC,r.round_id,r.fighter_id';
    } else if (path === '/admin/qualifying-votes') {
      fields = ['round_id', 'red_id', 'white_id', 'winner_id', 'notes', 'created_at'];
      sql = 'SELECT ' + fields.join(',') + ' FROM qualifying_votes ORDER BY created_at DESC,round_id DESC';
    } else if (path === '/admin') {
      fields = legacyFields;
      const where = scope ? " WHERE fight_code LIKE '" + (scope === 'load' ? 'TEST-' : 'ARENA-TEST-') + "%'" : '';
      sql = 'SELECT ' + fields.join(',') + ' FROM fight_results' + where + ' ORDER BY ' + dateOrder;
    } else if (path === '/admin/audit' || path === '/admin/votes') {
      fields = voteFields;
      const audit = path === '/admin/audit';
      sql = 'SELECT ' + fields.map(key => 'e.' + key).join(',') +
        (audit ? ',c.action AS current_action,c.revision AS current_revision FROM judge_events e JOIN current_judges c ON c.code=e.code AND c.judge_id=e.judge_id' :
          ' FROM current_judges e') + ' WHERE ' + filter('e.code') + ' ORDER BY e.seq DESC';
    } else {
      const result = await env.DB.prepare(battleQuery(scope === 'demo')).all();
      fields = path === '/admin/weights' ? weightFields : standingsFields;
      rows = path === '/admin/weights' ? battleWeights(result.results) : standings(result.results);
      if (privateProducts) {
        fields = ['name', 'product_name', ...standingsFields.slice(1)];
        rows = await includePrivateProducts(env.DB, rows);
      }
    }
    if (sql) {
      const result = await env.DB.prepare(sql + ' LIMIT ? OFFSET ?').bind(csv ? 10001 : 101, csv ? 0 : (page - 1) * 100).all();
      rows = result.results;
    }
    if (csv) return download(fields, rows, (scope ? scope + '-' : '') + (path.split('/')[2] ?? 'legacy'));
    return report({path, fields, rows, page, scope, practice, paged: Boolean(sql), privateProducts,
      message: url.searchParams.has('restored') ? 'Vote restored.' : ''});
  } catch (error) {
    console.error('Admin request failed', error);
    return plain('Administration unavailable', 503);
  }
}
