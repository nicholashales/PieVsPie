const cookieName = '__Host-pvp-browser';
export function browserIdentity(request) {
  const cookies = (request.headers.get('Cookie') || '').split(';').map(c => c.trim());
  const id = cookies.find(c => c.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) return {id};
  const fresh = crypto.randomUUID();
  return {id:fresh,cookie:cookieName+'='+fresh+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000'};
}

export function withBrowser(response, browser) {
  if (browser.cookie) response.headers.append('Set-Cookie',browser.cookie);
  return response;
}

export async function ipIdentity(request,env) {
  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip) return null;
  const secret = env.INTEGRITY_HMAC_KEY || env.ADMIN_PASSWORD;
  if (!secret || secret.length < 24) throw new Error('Integrity signing key unavailable');
  const encode = value => new TextEncoder().encode(value);
  const key = await crypto.subtle.importKey('raw',encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC',key,encode('pvp-2026/vote-ip/v1/'+ip)));
  return Array.from(bytes.slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');
}
