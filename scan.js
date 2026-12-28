/* Lecture d'une photo de boîte, entièrement sur le téléphone : code-barres (zxing) puis texte (tesseract).
   Les outils (dossier lecture/) ne sont chargés qu'à la première photo. Expose window.SCAN. */
(() => {
  const base = new URL('lecture/', document.baseURI).href, faits = {};
  const script = f => faits[f] ??= new Promise((ok, ko) => { const s = document.createElement('script'); s.src = base + f; s.onload = ok; s.onerror = () => { delete faits[f]; s.remove(); ko(new Error('chargement')); }; document.head.append(s); });
  const net = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  /* ressemblance de deux mots, de 0 à 1 (distance d'édition) */
  const sim = (a, b) => {
    if (a === b) return 1; if (Math.abs(a.length - b.length) > 3) return 0;
    let r = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { let d = r[0]; r[0] = i; for (let j = 1; j <= b.length; j++) { const t = r[j]; r[j] = Math.min(r[j] + 1, r[j - 1] + 1, d + (a[i - 1] !== b[j - 1])); d = t; } }
    return 1 - r[b.length] / Math.max(a.length, b.length);
  };
  const VIDE = new Set(['les', 'des', 'the', 'and', 'pokemon', 'collection', 'coffre']);
  /* noms imprimés sur toutes les boîtes d'une génération : retenus seulement s'il n'y a rien de plus précis */
  const BLOC = /^(ecarlate et violet|mega evolution|epee et bouclier|soleil et lune|xy|noir blanc|evolutions?)$/;
  const trouve = (nom, mots) => {
    const m = net(nom).split(' ').filter(x => x.length > 2 && !VIDE.has(x)); if (!m.length) return 0;
    let s = 0, n = 0, tout = true;
    for (const x of m) { const b = Math.max(0, ...mots.map(y => sim(x, y))); n += x.length; if (x.length < 5 ? b === 1 : b >= .72) s += b * x.length; else tout = false; }
    if (tout) return n < 6 && s < n ? 0 : s / n + Math.min(m.length, 3) * .1;
    return s >= 5 && s / n >= .35 ? s / n * .5 : 0;   /* nom lu à moitié : proposé, mais après les autres */
  };
  function classe(texte) {
    const mots = [...new Set(net(texte).split(' ').filter(x => x.length > 2))];
    const r = (window.SERIES || []).map((s, i) => ({ i, s, n: Math.max(trouve(s[0], mots), trouve(s[1], mots)) })).filter(x => x.n).sort((a, b) => b.n - a.n || a.i - b.i);
    const precis = r.filter(x => !BLOC.test(net(x.s[0])));
    return precis.length ? precis : r;
  }
  const series = t => { const r = classe(t); return (r[0]?.n > 1 ? r.filter(x => x.n > .6) : r).slice(0, 3).map(x => x.s); };
  const sur = t => { const r = classe(t)[0]; return !!r && r.n > 1.1 && !BLOC.test(net(r.s[0])); };
  function format(texte) {
    const m = net(texte).split(' '), a = (...l) => l.every(x => m.some(y => sim(x, y) >= .75));
    return a('coffret', 'dresseur') || a('dresseur', 'elite') || a('elite', 'trainer') ? 'etb' : a('booster', 'bundle') || a('lot', 'boosters') ? 'bundle' : a('mini', 'boite') || a('mini', 'tin') ? 'tin' : a('coffret') || a('poster') ? 'coffret' : '';
  }
  async function toile(f, max) {
    const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close?.(); return c;
  }
  async function code(f) {
    await script('zxing.js');
    ZXingWASM.prepareZXingModule({ overrides: { locateFile: n => base + n } });
    const c = await toile(f, 2200), d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const r = await ZXingWASM.readBarcodes(d, { formats: ['EAN13', 'EAN8', 'UPCA'], tryHarder: true, maxNumberOfSymbols: 1 });
    const t = r.find(x => x.isValid !== false && x.text)?.text; return t ? t.padStart(13, '0') : '';
  }
  /* une image en gris, contrastée, à partir d'une couleur : 0 rouge, 1 vert, 2 bleu, -1 négatif. Les logos ne ressortent pas tous de la même façon. */
  function variante(c, v) {
    const o = document.createElement('canvas'); o.width = c.width; o.height = c.height;
    const g = o.getContext('2d'), im = c.getContext('2d').getImageData(0, 0, c.width, c.height), d = im.data, h = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) { const x = v < 0 ? 255 - (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11 | 0) : d[i + v]; d[i] = x; h[x]++; }
    const s = d.length / 200; let a = 0, z = 255, n = 0; while (a < 254 && (n += h[a]) < s) a++; n = 0; while (z > a + 1 && (n += h[z]) < s) z--;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = (d[i] - a) * 255 / (z - a);
    g.putImageData(im, 0, 0); return o;
  }
  let ouvrier = null;
  async function texte(f, continuer = () => true) {
    await script('tesseract.min.js');
    ouvrier ??= Tesseract.createWorker('fra', 1, { workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base.slice(0, -1), workerBlobURL: false, cacheMethod: 'none' }).then(async w => { await w.setParameters({ tessedit_pageseg_mode: '11' }); return w; });
    let w; try { w = await ouvrier; } catch (e) { ouvrier = null; throw e; }
    const c = await toile(f, 1800); let t = '';
    for (const v of [-1, 1, 2, 0]) { if (!continuer()) break; t += ' ' + (await w.recognize(variante(c, v))).data.text; if (sur(t) && format(t)) break; }
    return t;
  }
  window.SCAN = { code, texte, series, format, net, sim };
})();
