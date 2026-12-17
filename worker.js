import { championshipPage } from './championship-page.js';
import { battle } from './battle.js';
import { trialDatabase } from './trial-db.mjs';
import { qualifying, qualifyingEnabled } from './qualifying.js';
import { qualifyingRulesPage, rulesPage } from './rules-page.js';
import { admin } from './admin.js';
import { testPage } from './test-page.js';
import { holdingPage } from './holding-page.js';
import { onRequestPost } from './functions/api/results.js';
import { onRequestGet } from './functions/api/health.js';
import { standings } from './standings.js';

const html = {'Content-Type': 'text/html; charset=utf-8'};
const missing = () => new Response('Not found', {status: 404});
async function trialArena(response, headers, request) {
  headers.set('Cache-Control','no-store');
  for (const name of ['Content-Length','Content-Encoding','ETag']) headers.delete(name);
  if (request.method === 'HEAD') return new Response(null,{status:response.status,headers});
  const html = await response.text();
  return new Response(html.replace(/<head[^>]*>/i, '$&<meta name="pvp-mode" content="test">').replace(/<body[^>]*>/i, '$&<div role="status" style="position:sticky;top:0;z-index:99999;background:#dc143c;color:#fff;text-align:center;padding:8px 12px;font:bold 14px Arial;">TEST MODE — Verdicts are recorded for the trial only and will not count.</div>'),{status:response.status,headers});
}

async function deepDiveData(env) {
  try {
    const current = await env.DB.prepare(`SELECT b.fight_code AS code,b.red_fighter AS red,b.white_fighter AS white,
      SUM(CASE WHEN j.action<>'remove' AND j.winner=b.red_fighter THEN 1 ELSE 0 END) AS red_votes,
      SUM(CASE WHEN j.action<>'remove' AND j.winner=b.white_fighter THEN 1 ELSE 0 END) AS white_votes,
      GROUP_CONCAT(CASE WHEN j.action<>'remove' AND length(trim(j.notes))>0 THEN trim(j.notes) END, char(30)) AS note_text
      FROM registered_fights b LEFT JOIN counted_judges j ON j.code=b.fight_code
      GROUP BY b.fight_code,b.red_fighter,b.white_fighter ORDER BY b.fight_code`).all();
    const legacy = await env.DB.prepare(`SELECT strftime('%Y',created_at) AS year,fight_code AS code,red_fighter AS red,white_fighter AS white,
      SUM(CASE WHEN winner=red_fighter THEN 1 ELSE 0 END) AS red_votes,
      SUM(CASE WHEN winner=white_fighter THEN 1 ELSE 0 END) AS white_votes
      FROM fight_results WHERE competition='pie' AND strftime('%Y',created_at)='2025'
      GROUP BY year,fight_code,red_fighter,white_fighter ORDER BY fight_code`).all();
    const history = {};
    for (const year of ['2025']) {
      const rows = legacy.results.filter(row => row.year === year);
      history[year] = standings(rows).map((row, index) => ({...row, rank:index+1}));
    }
    const matches = current.results.map(row => ({code:row.code,red:row.red,white:row.white,
      red_votes:Number(row.red_votes)||0,white_votes:Number(row.white_votes)||0,
      notes:row.note_text ? row.note_text.split(String.fromCharCode(30)).filter(Boolean) : []}));
    return Response.json({matches,history},{headers:{'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
  } catch (error) {
    return Response.json({error:'Deep-dive data is temporarily unavailable.'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
}
const publicPages = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const {pathname: path} = url;
    const read = request.method === 'GET' || request.method === 'HEAD';
    if (read && path === '/behind-the-scenes') return Response.redirect(new URL('/behind-the-scenes/',url),301);
    if (read && path.startsWith('/behind-the-scenes/')) return env.ASSETS.fetch(request);
    if (read && path === '/') return Response.redirect(new URL('/grand-finale' + url.search, url), 302);
    if (env.ENABLE_CHAMPIONSHIP_PREVIEW === 'true' && (path === '/championship-preview/' || path === '/championship-preview')) return championshipPage(request, env);
    // The finale is deliberately unlinked, but remains directly accessible in holding mode.
    if (read && (path === '/grand-finale.html' || path === '/grand-finale')) {
      const response = await env.ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', 'no-store');
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(response.body, {status: response.status, headers});
    }
    if (path === '/api/deep-dive-data' && request.method === 'GET') return deepDiveData(env);
    if (read && (path === '/deep-dive' || path === '/deep-dive/' || path === '/deep-dive.html')) {
      // Use the canonical extensionless asset URL to avoid an HTML redirect loop.
      const response = await env.ASSETS.fetch(new Request(new URL('/deep-dive', url), request));
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', 'public, max-age=300');
      headers.set('Referrer-Policy', 'no-referrer');
      headers.set('X-Content-Type-Options', 'nosniff');
      return new Response(response.body, {status: response.status, headers});
    }
    // Holding mode closes all public judging endpoints, without deleting any votes.
    // Admin reporting and health checks stay available.
    if (env.SITE_MODE === 'holding') {
      if (path === '/admin' || path.startsWith('/admin/')) return admin(request, env);
      if (path === '/api/health' && request.method === 'GET') return onRequestGet({request, env});
      if (path === '/api/trial-battle') return battle(request, {...env, SITE_MODE:'test', DB:trialDatabase(env.DB)});
      if (read && path === '/late/') {
        const response = await env.ASSETS.fetch(new Request(new URL('/arena/',url),request));
        const headers = new Headers(response.headers);
        headers.set('Referrer-Policy','no-referrer');
        headers.set('X-Robots-Tag','noindex');
        const page = await trialArena(response,headers,request);
        if (request.method === 'HEAD') return page;
        return new Response((await page.text()).replace('TEST MODE — Verdicts are recorded for the trial only and will not count.','LATE SUBMISSION — Your vote will not count towards the championship.'),{status:page.status,headers:page.headers});
      }
      if (read && (path.startsWith('/arena/') && path !== '/arena/' && path !== '/arena/index.html' || path.startsWith('/images/'))) return env.ASSETS.fetch(request);
      if (path.startsWith('/api/')) return Response.json({error:'Official voting has closed. Results will be published soon.'},{status:503,headers:{'Cache-Control':'no-store','Retry-After':'300'}});
      if (read && ['/coming-soon/','/','/m','/m/','/arena','/arena/','/arena/index.html'].includes(path)) return new Response(request.method==='HEAD'?null:holdingPage,{headers:{...html,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
      if (read) return new Response(null,{status:302,headers:{Location:'/coming-soon/','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
      return new Response('Voting is closed',{status:503,headers:{'Cache-Control':'no-store','Retry-After':'300'}});
    }
    const trial = env.SITE_MODE === 'test';
    const isQualifying = qualifyingEnabled(env);
    const practice = !trial && !isQualifying && env.ENABLE_PRACTICE === 'true';
    if (read && (path === '/rules' || path === '/rules/')) {
      return new Response(request.method === 'HEAD' ? null : isQualifying ? qualifyingRulesPage : rulesPage, {headers: html});
    }
    if (path === '/api/qualifying') return qualifying(request, env);
    if (path === '/api/trial-battle') return trial ? battle(request, {...env, DB:trialDatabase(env.DB)}) : Response.json({error:'The trial has ended. Trial votes cannot be submitted to the championship.'},{status:409,headers:{'Cache-Control':'no-store'}});
    if (path === '/api/battle') return trial ? Response.json({error:'Official judging is closed; reload for test mode.'},{status:409,headers:{'Cache-Control':'no-store'}}) : isQualifying ? missing() : battle(request, env);
    if (path === '/admin' || path.startsWith('/admin/')) return admin(request, env);
    if (path === '/api/health' && request.method === 'GET') return onRequestGet({request, env});
    if (practice && path === '/api/results' && request.method === 'POST') return onRequestPost({request, env});
    if (practice && path === '/test' && request.method === 'GET') {
      return new Response(testPage, {headers: {...html, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex'}});
    }
    if (practice && path === '/api/test-count' && request.method === 'GET') {
      const code = url.searchParams.get('code') || '';
      if (!/^TEST-[0-9a-f-]{36}$/i.test(code)) return new Response('Invalid code', {status: 400});
      try {
        const row = await env.DB.prepare("SELECT COUNT(*) AS count FROM fight_results WHERE competition='pie' AND fight_code=? AND red_fighter='TEST Red' AND white_fighter='TEST White'").bind(code).first();
        return Response.json({count: row.count}, {headers: {'Cache-Control': 'no-store'}});
      } catch {
        return Response.json({error: 'Database unavailable'}, {status: 503});
      }
    }
    if (read && isQualifying && ['/', '/arena', '/arena/', '/arena/index.html', '/qualifying','/m','/m/'].includes(path)) {
      return Response.redirect(new URL('/qualifying/', url), 302);
    }
    if (read && isQualifying && path === '/qualifying/') {
      const response = await env.ASSETS.fetch(new Request(new URL('/arena/', url), request));
      const headers = new Headers(response.headers);
      headers.set('Referrer-Policy', 'no-referrer');
      return new Response(response.body, {status: response.status, headers});
    }
    if (read && (path === '/' || path === '/arena')) {
      return Response.redirect(new URL('/arena/' + url.search, url), 302);
    }
    if (read && (path === '/m' || path === '/m/')) {
      // Render the same arena without redirecting, preserving the compact URL fragment client-side.
      const response = await env.ASSETS.fetch(new Request(new URL('/arena/', url), request));
      const headers = new Headers(response.headers);
      headers.set('Referrer-Policy','no-referrer');
      headers.set('Cache-Control','no-store');
      headers.set('X-Robots-Tag','noindex');
      return trial ? trialArena(response,headers,request) : new Response(response.body,{status:response.status,headers});
    }
    if (read && (path === '/grand-finale.html' || path === '/grand-finale')) {
      const response = await env.ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(response.body, {status: response.status, headers});
    }
    if (read && (path === '/arena/' || path.startsWith('/arena/') || path.startsWith('/images/'))) {
      if (path === '/arena/' || path === '/arena/index.html') {
        const response = await env.ASSETS.fetch(request);
        const headers = new Headers(response.headers);
        headers.set('Referrer-Policy', 'no-referrer');
        headers.set('X-Robots-Tag', 'noindex');
        return trial ? trialArena(response,headers,request) : new Response(response.body, {status: response.status, headers});
      }
      return env.ASSETS.fetch(request);
    }
    return missing();
  }
};


export default {
  async fetch(request,env) {
    const response = await publicPages.fetch(request,env);
    if (request.method !== 'GET' || !/^\/(late|coming-soon|rules|arena|qualifying|m)\/?(index\.html)?$/.test(new URL(request.url).pathname) ||
        !response.headers.get('content-type')?.includes('text/html')) return response;
    return new HTMLRewriter().on('body',{element(body){
      body.prepend("<nav aria-label=\"Pie vs Pie\" style=\"display:flex;flex-wrap:wrap;justify-content:center;gap:8px 20px;background:#17192e;padding:13px;font:700 15px/1.35 Arial,sans-serif\"><a style=\"color:#fff1cf;text-decoration:underline;text-underline-offset:4px\" href=\"/grand-finale\">Championship Replay</a><a style=\"color:#fff1cf;text-decoration:underline;text-underline-offset:4px\" href=\"/deep-dive\">Results Deep Dive</a><a style=\"color:#fff1cf;text-decoration:underline;text-underline-offset:4px\" href=\"/behind-the-scenes/\">Behind the scenes</a></nav>",{html:true});
      body.append("<div style=\"background:#9e1230;color:white;text-align:center;padding:15px;font:16px/1.45 Arial,sans-serif\"><a style=\"display:block;color:white\" href=\"https://givestar.io/gs/dragons-back-race-2027-7182\" target=\"_blank\" rel=\"noopener noreferrer\">If you have enjoyed Pie vs Pie, please consider <strong>donating to CALM on my fundraising page.</strong></a><a style=\"display:block;color:white\" href=\"https://givestar.io/gs/dragons-back-race-2027-7182\" target=\"_blank\" rel=\"noopener noreferrer\">If you have any feedback or character suggestions, please use the Message box on this page.</a></div>",{html:true});
    }}).transform(response);
  }
};
