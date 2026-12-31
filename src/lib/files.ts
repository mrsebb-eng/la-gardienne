async function decode(file: Blob): Promise<CanvasImageSource & { width: number; height: number } | null> {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' } as any); } catch { /* repli */ }
  try { const u = URL.createObjectURL(file); const i = new Image(); i.src = u; await i.decode(); return Object.assign(i, { width: i.naturalWidth, height: i.naturalHeight }); } catch { return null; }
}
export async function compress(file: Blob, max = 1600, q = .8): Promise<Blob> {
  const bmp = await decode(file); if (!bmp || !bmp.width) return file;
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const out: Blob | null = await new Promise(r => c.toBlob(b => r(b), 'image/webp', q));
  if (out && out.size > 0) return out;
  const jpg: Blob | null = await new Promise(r => c.toBlob(b => r(b), 'image/jpeg', q));
  return jpg && jpg.size > 0 ? jpg : file;
}
export let partageAnnule = false; // dernier partage fermé sans choisir
export async function share(opts: { title?: string; text?: string; files?: File[] }) {
  const n: any = navigator; partageAnnule = false;
  try {
    if (opts.files?.length && n.canShare?.({ files: opts.files })) { await n.share(opts); return true; }
    if (!opts.files?.length && n.share) { await n.share(opts); return true; }
  } catch (e: any) { if (e?.name === 'AbortError') { partageAnnule = true; return true; } }
  if (opts.files?.length) { for (const f of opts.files) download(f, f.name); return true; }
  return false;
}
export function download(b: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
// Le champ est ajouté à la page : sur Android, un champ détaché peut perdre la photo au retour de l'appareil photo.
export const pick = (accept = 'image/*', multiple = false, capture = false): Promise<File[]> => new Promise(res => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; if (capture) i.setAttribute('capture', 'environment');
  i.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px;opacity:0'; document.body.appendChild(i);
  let done = false; const fin = (f: File[]) => { if (done) return; done = true; res(f); setTimeout(() => i.remove(), 1000); };
  i.addEventListener('change', () => fin([...(i.files || [])])); i.addEventListener('cancel', () => fin([]));
  i.click();
});
export const waLink = (tel: string, text: string) => `https://wa.me/${tel.replace(/[^\d]/g, '').replace(/^0/, '32')}?text=${encodeURIComponent(text)}`;
export const mapLink = (adr: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(adr)}`;
