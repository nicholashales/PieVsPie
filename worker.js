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

const html = {'Content-Type': 'text/html; charset=utf-8'};
const missing = () => new Response('Not found', {status: 404});
async function trialArena(response, headers, request) {
  headers.set('Cache-Control','no-store');
  for (const name of ['Content-Length','Content-Encoding','ETag']) headers.delete(name);
  if (request.method === 'HEAD') return new Response(null,{status:response.status,headers});
  const html = await response.text();
  return new Response(html.replace(/<head[^>]*>/i, '$&<meta name="pvp-mode" content="test">').replace(/<body[^>]*>/i, '$&<div role="status" style="position:sticky;top:0;z-index:99999;background:#dc143c;color:#fff;text-align:center;padding:8px 12px;font:bold 14px Arial;">TEST MODE — Verdicts are recorded for the trial only and will not count.</div>'),{status:response.status,headers});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const {pathname: path} = url;
    const read = request.method === 'GET' || request.method === 'HEAD';
    if (env.ENABLE_CHAMPIONSHIP_PREVIEW === 'true' && (path === '/championship-preview/' || path === '/championship-preview')) return championshipPage(request, env);
    // The finale is deliberately unlinked, but remains directly accessible in holding mode.
    if (read && (path === '/grand-finale.html' || path === '/grand-finale')) {
      const response = await env.ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', 'no-store');
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(response.body, {status: response.status, headers});
    }
    if (read && (path === '/deep-dive' || path === '/deep-dive/' || path === '/deep-dive.html')) {
      const response = await env.ASSETS.fetch(new Request(new URL('/deep-dive.html', url), request));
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

