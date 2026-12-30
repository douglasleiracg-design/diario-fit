// Tratamento das fotos: reduz o tamanho (economiza espaço no celular e no Drive),
// gera a miniatura e lê a data em que a foto foi tirada (dados EXIF da câmera).

const FULL_MAX = 1600, FULL_Q = 0.85; // ~200–400 KB por foto
const THUMB_MAX = 480, THUMB_Q = 0.75; // ~25–40 KB

async function decode(blob) {
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }); // respeita a rotação da câmera
      return { img: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close?.() };
    } catch { /* tenta pelo <img> abaixo */ }
  }
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch {
    URL.revokeObjectURL(url);
    throw new Error('Não foi possível abrir esta imagem (formato não suportado). Use JPG ou PNG.');
  }
  return { img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

function drawScaled(src, w0, h0, max) {
  const s = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w0 * s)); c.height = Math.max(1, Math.round(h0 * s));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); // PNG com transparência fica com fundo branco
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const toBlob = (canvas, q) => new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('Falha ao converter a imagem')), 'image/jpeg', q));

/** Recebe o arquivo escolhido e devolve { full, thumb, w, h } prontos para guardar. */
export async function processImage(file) {
  const d = await decode(file);
  try {
    const big = drawScaled(d.img, d.w, d.h, FULL_MAX);
    const small = drawScaled(big, big.width, big.height, THUMB_MAX);
    return { full: await toBlob(big, FULL_Q), thumb: await toBlob(small, THUMB_Q), w: big.width, h: big.height };
  } finally { d.done(); }
}

/** Gera só a miniatura (usada quando a foto chega da nuvem). */
export async function makeThumb(blob) {
  const d = await decode(blob);
  try { return await toBlob(drawScaled(d.img, d.w, d.h, THUMB_MAX), THUMB_Q); } finally { d.done(); }
}

/** Data em que a foto foi tirada (AAAA-MM-DD), lida do EXIF do JPEG; null se não houver. */
export async function readExifDate(file) {
  try {
    const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (v.getUint16(0) !== 0xFFD8) return null; // não é JPEG
    let p = 2;
    while (p + 4 < v.byteLength) {
      const marker = v.getUint16(p), len = v.getUint16(p + 2);
      if ((marker & 0xFF00) !== 0xFF00 || marker === 0xFFDA) return null;
      if (marker === 0xFFE1 && v.getUint32(p + 4) === 0x45786966) return exifDate(v, p + 10); // "Exif"
      p += 2 + len;
    }
  } catch { /* arquivo sem EXIF legível */ }
  return null;
}

function exifDate(v, t) {
  const le = v.getUint16(t) === 0x4949; // "II" = little endian
  const u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le);
  const ifd = off => { const tags = {}, n = u16(off); for (let i = 0; i < n; i++) { const e = off + 2 + i * 12; tags[u16(e)] = e; } return tags; };
  const ascii = e => {
    const n = u32(e + 4), off = n > 4 ? u32(e + 8) : e + 8;
    let s = ''; for (let i = 0; i < n - 1; i++) s += String.fromCharCode(v.getUint8(t + off + i));
    return s;
  };
  const ifd0 = ifd(u32(4));
  let s = null;
  if (ifd0[0x8769] != null) { // sub-IFD com os dados da câmera
    const ex = ifd(u32(ifd0[0x8769] + 8));
    if (ex[0x9003] != null) s = ascii(ex[0x9003]); // DateTimeOriginal
    else if (ex[0x9004] != null) s = ascii(ex[0x9004]);
  }
  if (!s && ifd0[0x0132] != null) s = ascii(ifd0[0x0132]); // DateTime
  const m = /^(\d{4}):(\d{2}):(\d{2})/.exec(s || '');
  return m && m[1] !== '0000' ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
