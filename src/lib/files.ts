export async function compress(file: Blob, max = 1600, q = .8): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null); if (!bmp) return file;
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(b => r(b || file), 'image/webp', q));
}
export async function share(opts: { title?: string; text?: string; files?: File[] }) {
  const n: any = navigator;
  try {
    if (opts.files?.length && n.canShare?.({ files: opts.files })) { await n.share(opts); return true; }
    if (!opts.files?.length && n.share) { await n.share(opts); return true; }
  } catch (e: any) { if (e?.name === 'AbortError') return true; }
  if (opts.files?.length) { for (const f of opts.files) download(f, f.name); return true; }
  return false;
}
export function download(b: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export const pick = (accept = 'image/*', multiple = false, capture = false): Promise<File[]> => new Promise(res => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; if (capture) i.setAttribute('capture', 'environment');
  i.onchange = () => res([...(i.files || [])]); i.click();
});
export const waLink = (tel: string, text: string) => `https://wa.me/${tel.replace(/[^\d]/g, '').replace(/^0/, '32')}?text=${encodeURIComponent(text)}`;
export const mapLink = (adr: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(adr)}`;
