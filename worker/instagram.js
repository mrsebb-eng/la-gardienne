// Service en ligne minimal « La Gardienne » : connexion Instagram uniquement (Cloudflare Workers + KV).
// Ne reçoit JAMAIS de données d'animaux ou de maîtres : seulement un identifiant de session anonyme.
// Variables : IG_APP_ID, IG_APP_SECRET (secret), ENC_KEY (secret, 32 octets en base64), APP_ORIGIN (ex. https://gardienne.pages.dev). KV : SESSIONS.
const IG_AUTH = 'https://www.instagram.com/oauth/authorize', IG_TOKEN = 'https://api.instagram.com/oauth/access_token', G = 'https://graph.instagram.com';
const rnd = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
const b64 = u => btoa(String.fromCharCode(...u)), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function key(env) { return crypto.subtle.importKey('raw', unb64(env.ENC_KEY), 'AES-GCM', false, ['encrypt', 'decrypt']); }
async function seal(env, o) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(env), new TextEncoder().encode(JSON.stringify(o)))); return b64(iv) + '.' + b64(ct); }
async function open(env, s) { const [iv, ct] = s.split('.').map(unb64); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await key(env), ct))); }
const cors = env => ({ 'Access-Control-Allow-Origin': env.APP_ORIGIN, 'Access-Control-Allow-Headers': 'Authorization', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Vary': 'Origin' });
const json = (env, o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...cors(env) } });
async function refresh(env, sid, s) {
  if (s.expires - Date.now() > 10 * 864e5) return s;
  const r = await fetch(`${G}/refresh_access_token?grant_type=ig_refresh_token&access_token=${s.token}`); if (!r.ok) return s;
  const j = await r.json(); s = { ...s, token: j.access_token, expires: Date.now() + j.expires_in * 1000 }; await env.SESSIONS.put('s:' + sid, await seal(env, s)); return s;
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url); const cb = `${url.origin}/auth/callback`;
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(env) });
    if (url.pathname === '/auth/start') {
      const ret = url.searchParams.get('return') || ''; if (!ret.startsWith(env.APP_ORIGIN)) return new Response('Adresse de retour refusée', { status: 400 });
      const state = rnd(); await env.SESSIONS.put('st:' + state, ret, { expirationTtl: 600 });
      return Response.redirect(`${IG_AUTH}?client_id=${env.IG_APP_ID}&redirect_uri=${encodeURIComponent(cb)}&response_type=code&scope=instagram_business_basic&state=${state}`, 302);
    }
    if (url.pathname === '/auth/callback') {
      const state = url.searchParams.get('state'); const ret = state && await env.SESSIONS.get('st:' + state); if (!ret) return new Response('Session expirée, recommence.', { status: 400 });
      await env.SESSIONS.delete('st:' + state); const back = (q) => Response.redirect(`${ret}?${q}`, 302);
      if (url.searchParams.get('error')) return back('erreur=' + encodeURIComponent(url.searchParams.get('error_description') || 'refus'));
      const f = new URLSearchParams({ client_id: env.IG_APP_ID, client_secret: env.IG_APP_SECRET, grant_type: 'authorization_code', redirect_uri: cb, code: url.searchParams.get('code') || '' });
      const r1 = await fetch(IG_TOKEN, { method: 'POST', body: f }); if (!r1.ok) return back('erreur=code');
      const short = (await r1.json()).access_token;
      const r2 = await fetch(`${G}/access_token?grant_type=ig_exchange_token&client_secret=${env.IG_APP_SECRET}&access_token=${short}`); if (!r2.ok) return back('erreur=jeton');
      const j2 = await r2.json(); const me = await (await fetch(`${G}/me?fields=user_id,username&access_token=${j2.access_token}`)).json();
      const sid = rnd(); await env.SESSIONS.put('s:' + sid, await seal(env, { token: j2.access_token, expires: Date.now() + j2.expires_in * 1000, user: me.username }));
      return back(`session=${sid}&compte=${encodeURIComponent(me.username || '')}`);
    }
    const sid = (req.headers.get('Authorization') || '').replace('Bearer ', ''); const raw = sid && await env.SESSIONS.get('s:' + sid);
    if (url.pathname === '/auth/logout' && req.method === 'POST') { if (sid) await env.SESSIONS.delete('s:' + sid); return json(env, { ok: true }); }
    if (url.pathname === '/media') {
      if (!raw) return json(env, { error: 'non connecté' }, 401);
      let s = await open(env, raw); if (s.expires < Date.now()) return json(env, { error: 'expiré' }, 401); s = await refresh(env, sid, s);
      const out = []; let next = `${G}/me/media?fields=id,caption,media_type,media_product_type,media_url,permalink,thumbnail_url,timestamp&limit=100&access_token=${s.token}`;
      for (let i = 0; next && i < 5; i++) { const r = await fetch(next); if (!r.ok) return json(env, { error: 'instagram' }, 502); const j = await r.json(); out.push(...(j.data || [])); next = j.paging?.next; }
      return json(env, { data: out });
    }
    return new Response('La Gardienne · service Instagram', { headers: cors(env) });
  },
  async scheduled(_e, env) { // renouvelle chaque jour les autorisations proches de l'échéance
    const l = await env.SESSIONS.list({ prefix: 's:' }); for (const k of l.keys) { try { await refresh(env, k.name.slice(2), await open(env, await env.SESSIONS.get(k.name))); } catch { } }
  },
};
