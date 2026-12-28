/* Stockage local : documents et photos dans IndexedDB, sur le téléphone. Rien n'est envoyé sur Internet.
   Expose window.claude.use('db' | 'assets'), l'interface dont index.html a besoin, et window.LOCAL (sauvegardes). */
(() => {
  const COLS = ['products', 'lots', 'settings'];
  const docs = {}, urls = {}, subs = [];
  const p = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const fini = t => new Promise((ok, ko) => { t.oncomplete = ok; t.onerror = t.onabort = () => ko(t.error); });
  const ouvrir = (async () => {
    const o = indexedDB.open('etagere', 1);
    o.onupgradeneeded = () => { o.result.createObjectStore('docs'); o.result.createObjectStore('photos'); };
    const b = await p(o), t = b.transaction(['docs', 'photos']);
    const [dk, dv, pk, pv] = await Promise.all([p(t.objectStore('docs').getAllKeys()), p(t.objectStore('docs').getAll()), p(t.objectStore('photos').getAllKeys()), p(t.objectStore('photos').getAll())]);
    dk.forEach((k, i) => docs[k] = dv[i]);
    pk.forEach((k, i) => urls[k] = URL.createObjectURL(new Blob([pv[i].data], { type: pv[i].type })));
    navigator.storage?.persist?.().catch(() => {});
    return b;
  })();
  const liste = c => ({ docs: Object.keys(docs).filter(k => k.startsWith(c + '/')).map(k => ({ id: k.slice(c.length + 1), data: () => docs[k] })) });
  const prevenir = c => subs.filter(s => s.c === c).forEach(s => s.f(liste(c)));
  const ecrire = async (chemin, doc) => {
    const b = await ouvrir, t = b.transaction('docs', 'readwrite'), s = t.objectStore('docs');
    doc === null ? s.delete(chemin) : s.put(doc, chemin);
    await fini(t);
    doc === null ? delete docs[chemin] : docs[chemin] = doc;
    prevenir(chemin.split('/')[0]);
  };
  const db = {
    collection: c => ({ onSnapshot: (f, ko) => { subs.push({ c, f }); ouvrir.then(() => f(liste(c)), ko); } }),
    doc: chemin => ({ set: d => ecrire(chemin, JSON.parse(JSON.stringify(d))), delete: () => ecrire(chemin, null) }),
  };
  const poser = (t, id, data, type) => { t.objectStore('photos').put({ data, type }, id); };
  const assets = {
    upload: async blob => {
      const b = await ouvrir, data = await blob.arrayBuffer(), id = 'ph' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const t = b.transaction('photos', 'readwrite'); poser(t, id, data, blob.type); await fini(t);
      urls[id] = URL.createObjectURL(blob);
      return { id };
    },
  };
  const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const octets = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

  async function exporter() {
    const b = await ouvrir, t = b.transaction('photos'), [k, v] = await Promise.all([p(t.objectStore('photos').getAllKeys()), p(t.objectStore('photos').getAll())]);
    const out = { format: 'etagere-1' }; COLS.forEach(c => out[c] = {});
    for (const [chemin, d] of Object.entries(docs)) { const [c, id] = chemin.split('/'); out[c][id] = d; }
    const utiles = new Set(Object.values(out.products).map(x => x.img)); out.photos = {};
    k.forEach((id, i) => { if (utiles.has(id)) out.photos[id] = { type: v[i].type, data: b64(v[i].data) }; });
    const j = new Date(), nom = `sauvegarde-etagere-${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, '0')}-${String(j.getDate()).padStart(2, '0')}.json`;
    const f = new File([JSON.stringify(out)], nom, { type: 'application/json' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] });
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  }

  const objet = x => x && typeof x === 'object' && !Array.isArray(x);
  const idOk = i => /^[\w-]+$/.test(i), nb = x => typeof x === 'number' && isFinite(x) && x >= 0;
  function verifier(d) {
    if (!objet(d) || !objet(d.products) || !objet(d.lots)) throw 0;
    for (const c of COLS) for (const [i, x] of Object.entries(d[c] || {})) if (!idOk(i) || !objet(x)) throw 0;
    for (const x of Object.values(d.products)) if (typeof x.name !== 'string' || !['pokemon', 'topps'].includes(x.lic) || !(x.price == null || nb(x.price)) || !(x.hist == null || Array.isArray(x.hist))) throw 0;
    for (const x of Object.values(d.lots)) if (!d.products[x.pid] || !nb(x.qty) || !nb(x.unit)) throw 0;
  }
  async function importer(texte) {
    const d = JSON.parse(texte); verifier(d);
    const ph = Object.entries(d.photos || {}).filter(([i, x]) => idOk(i) && /^image\/(webp|png|jpeg)$/.test(x.type)).map(([i, x]) => [i, octets(x.data), x.type]);
    const b = await ouvrir, t = b.transaction(['docs', 'photos'], 'readwrite');
    t.objectStore('docs').clear(); t.objectStore('photos').clear();
    for (const c of COLS) for (const [i, x] of Object.entries(d[c] || {})) t.objectStore('docs').put(x, c + '/' + i);
    ph.forEach(([i, data, type]) => poser(t, i, data, type));
    await fini(t);   // tout ou rien
    Object.keys(docs).forEach(k => delete docs[k]); Object.keys(urls).forEach(k => { URL.revokeObjectURL(urls[k]); delete urls[k]; });
    for (const c of COLS) for (const [i, x] of Object.entries(d[c] || {})) docs[c + '/' + i] = x;
    ph.forEach(([i, data, type]) => urls[i] = URL.createObjectURL(new Blob([data], { type })));
    COLS.forEach(prevenir);
    return Object.keys(d.lots).length;
  }
  function choisir(ok, ko) {
    const i = document.getElementById('fichier');
    i.onchange = async () => {
      const f = i.files[0]; i.value = ''; if (!f) return;
      if (Object.keys(docs).some(k => k.startsWith('lots/')) && !confirm('Remplacer toute la collection de ce téléphone par cette sauvegarde ?')) return;
      try { ok(await importer(await f.text())); } catch { ko('Ce fichier n’est pas une sauvegarde valide. Rien n’a été changé.'); }
    };
    i.click();
  }
  window.LOCAL = { url: i => urls[i] || '', exporter, choisir };
  window.claude = { use: async n => { await ouvrir; return n === 'db' ? db : n === 'assets' ? assets : null; } };
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
