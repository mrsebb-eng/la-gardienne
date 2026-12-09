// @ts-nocheck
const enc = new TextEncoder(), dec = new TextDecoder();
export const ITER = 600000;
export const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));
export async function kek(password: string, salt: Uint8Array, iter = ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function newDataKey() { return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']); }
export async function wrap(dk: CryptoKey, k: CryptoKey) {
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dk)); const iv = rand(12);
  return { iv, ct: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, raw)) };
}
export async function unwrap(w: { iv: Uint8Array; ct: Uint8Array }, k: CryptoKey) {
  const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: w.iv }, k, w.ct);
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', true, ['encrypt', 'decrypt']);
}
export async function encBytes(k: CryptoKey, data: Uint8Array | ArrayBuffer) {
  const iv = rand(12); return { iv, ct: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, data)) };
}
export async function decBytes(k: CryptoKey, v: { iv: Uint8Array; ct: Uint8Array }) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: v.iv }, k, v.ct));
}
export const encJSON = (k: CryptoKey, o: unknown) => encBytes(k, enc.encode(JSON.stringify(o)));
export const decJSON = async (k: CryptoKey, v: { iv: Uint8Array; ct: Uint8Array }) => JSON.parse(dec.decode(await decBytes(k, v)));
export const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function gzip(u: Uint8Array) {
  if (typeof CompressionStream === 'undefined') return u;
  return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
export async function gunzip(u: Uint8Array) {
  if (u[0] !== 0x1f || u[1] !== 0x8b) return u;
  return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export { enc, dec };
