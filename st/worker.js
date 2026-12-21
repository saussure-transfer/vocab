// 단어 듣기: 내장 고품질 음성
// Supertonic 3 (Supertone Inc.) runs in this browser with ONNX Runtime Web. No text is sent anywhere.
// Model: int8 build published on npm (@3sln/donki-lle-voice-multi*, served by jsDelivr), checked against SHA-256.
// Fallback: the official files on Hugging Face (Supertone/supertonic-3), about 400 MB.

const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const NPM = 'https://cdn.jsdelivr.net/npm/';
const PKG = {a: '@3sln/donki-lle-voice-multi@0.1.1', b: '@3sln/donki-lle-voice-multi-2@0.1.1', c: '@3sln/donki-lle-voice-multi-3@0.1.1'};
const FILES = {
  'duration_predictor.onnx': {size: 3700147, sha256: 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db', parts: 'a000'},
  'text_encoder.onnx': {size: 36416150, sha256: 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff', parts: 'a001 a002 a003 a004'},
  'vector_estimator.onnx': {size: 78400833, sha256: '20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd', parts: 'a005 a006 a007 b000 b001 b002 b003 b004 b005'},
  'vocoder.onnx': {size: 25991073, sha256: 'e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152', parts: 'b006 b007 c000'},
  'tts.json': {size: 8253, sha256: '42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09', parts: 'c001'},
  'unicode_indexer.bin': {size: 262144, sha256: '8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30', parts: 'c002'},
  'voice.bin': {size: 517168, sha256: '67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8', parts: 'c003'}
};
const HF = 'https://huggingface.co/Supertone/supertonic-3/resolve/main/';
const HF_FILES = [['onnx/duration_predictor.onnx', 3.7e6], ['onnx/text_encoder.onnx', 36.4e6], ['onnx/vector_estimator.onnx', 257e6], ['onnx/vocoder.onnx', 101e6], ['onnx/tts.json', 8.3e3], ['onnx/unicode_indexer.json', 2.78e5]];
const HF_VOICES = ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'];
const CACHE = 'saussure-vocab-voice-v1';

let ort = null;
const ortReady = import(ORT + 'ort.wasm.bundle.min.mjs').then(m => {
  ort = m;
  ort.env.wasm.wasmPaths = ORT;
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
  return m;
});
ortReady.catch(() => {}); // a failed download is reported when load() awaits it, not as an uncaught error

let sess = null, cfg = null, idx = null, TTL = null, DP = null, nVoices = 0, loading = null;
const queue = [];
let busy = false;
const post = (m, t) => self.postMessage(m, t || []);

/* ---------- download helpers ---------- */
async function cacheOpen() { try { return await caches.open(CACHE); } catch (e) { return null; } }
async function cacheGet(c, key) { if (!c) return null; try { const r = await c.match(key); return r ? new Uint8Array(await r.arrayBuffer()) : null; } catch (e) { return null; } }
function cachePut(c, key, bytes) { if (!c) return; try { c.put(key, new Response(bytes.slice())).catch(() => {}); } catch (e) {} }
const cacheKey = name => new URL('__voice__/' + name, self.location.href).href;

async function readAll(res, onBytes) {
  if (!res.body || !res.body.getReader) { const b = new Uint8Array(await res.arrayBuffer()); onBytes(b.length); return b; }
  const rd = res.body.getReader(); const parts = []; let n = 0;
  for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
async function get(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url.split('/').slice(-2).join('/'));
  return readAll(res, onBytes);
}
function b64(t) {
  t = t.replace(/[^A-Za-z0-9+/=]/g, '');
  if (typeof Uint8Array.fromBase64 === 'function') { try { return Uint8Array.fromBase64(t); } catch (e) {} }
  const bin = atob(t); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function sha256(bytes) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(h, x => x.toString(16).padStart(2, '0')).join('');
}
function concat(list) {
  const n = list.reduce((a, b) => a + b.length, 0); const out = new Uint8Array(n); let o = 0;
  for (const b of list) { out.set(b, o); o += b.length; }
  return out;
}

/* ---------- source 1: npm via jsDelivr (int8, ~145 MB) ---------- */
async function loadNpm(progress) {
  const c = await cacheOpen();
  const names = Object.keys(FILES);
  const total = names.reduce((a, k) => a + FILES[k].size, 0);
  let got = 0; const tick = n => { got += n; progress(got, total); };
  const out = {};
  for (const name of names) {
    const f = FILES[name]; const key = cacheKey('npm/' + name);
    let bytes = await cacheGet(c, key);
    if (bytes && bytes.length === f.size) { tick(f.size); out[name] = bytes; continue; }
    const pieces = [];
    for (const p of f.parts.split(' ')) {
      const url = NPM + PKG[p[0]] + '/c/' + p.slice(1) + '.js';
      const raw = await get(url, n => tick(n * 0.75));
      const txt = new TextDecoder().decode(raw);
      pieces.push(b64(txt.slice(txt.indexOf('"') + 1, txt.lastIndexOf('"'))));
    }
    bytes = concat(pieces);
    if (bytes.length !== f.size || await sha256(bytes) !== f.sha256) throw new Error('모델 파일 검사 실패: ' + name);
    cachePut(c, key, bytes);
    out[name] = bytes;
  }
  const vb = out['voice.bin'];
  const dv = new DataView(vb.buffer, vb.byteOffset, vb.byteLength);
  const h = []; for (let i = 0; i < 6; i++) h.push(Number(dv.getBigInt64(i * 8, true)));
  const fl = new Float32Array(vb.buffer.slice(vb.byteOffset + 48, vb.byteOffset + vb.byteLength));
  const ttlN = h[0] * h[1] * h[2];
  return {
    dp: out['duration_predictor.onnx'], te: out['text_encoder.onnx'], ve: out['vector_estimator.onnx'], voc: out['vocoder.onnx'],
    cfg: JSON.parse(new TextDecoder().decode(out['tts.json'])),
    idx: new Int32Array(out['unicode_indexer.bin'].buffer.slice(out['unicode_indexer.bin'].byteOffset, out['unicode_indexer.bin'].byteOffset + out['unicode_indexer.bin'].byteLength)),
    TTL: fl.subarray(0, ttlN), DP: fl.subarray(ttlN, ttlN + h[3] * h[4] * h[5]), n: h[0]
  };
}

/* ---------- source 2: official files on Hugging Face (fp32, ~400 MB) ---------- */
async function loadHF(progress) {
  const c = await cacheOpen();
  const total = HF_FILES.reduce((a, f) => a + f[1], 0) + HF_VOICES.length * 2.92e5;
  let got = 0; const tick = n => { got += n; progress(got, total); };
  const fetchHF = async (path, approx) => {
    const key = cacheKey('hf/' + path);
    let b = await cacheGet(c, key);
    if (b) { tick(approx); return b; }
    b = await get(HF + path, tick);
    cachePut(c, key, b);
    return b;
  };
  const o = {};
  for (const [path, approx] of HF_FILES) o[path] = await fetchHF(path, approx);
  const dec = b => JSON.parse(new TextDecoder().decode(b));
  const flat = a => Array.isArray(a) ? a.flat(Infinity) : a;
  const ttl = [], dp = [];
  for (const v of HF_VOICES) {
    const j = dec(await fetchHF('voice_styles/' + v + '.json', 2.92e5));
    ttl.push(Float32Array.from(flat(j.style_ttl.data))); dp.push(Float32Array.from(flat(j.style_dp.data)));
  }
  const join = list => { const n = list.reduce((a, b) => a + b.length, 0); const f = new Float32Array(n); let k = 0; for (const x of list) { f.set(x, k); k += x.length; } return f; };
  return {
    dp: o['onnx/duration_predictor.onnx'], te: o['onnx/text_encoder.onnx'], ve: o['onnx/vector_estimator.onnx'], voc: o['onnx/vocoder.onnx'],
    cfg: dec(o['onnx/tts.json']), idx: Int32Array.from(dec(o['onnx/unicode_indexer.json'])),
    TTL: join(ttl), DP: join(dp), n: HF_VOICES.length
  };
}

async function load() {
  if (loading) return loading;
  loading = (async () => {
    let last = 0;
    const progress = (got, total) => { const now = Date.now(); if (now - last > 150 || got >= total) { last = now; post({type: 'progress', got, total}); } };
    let m;
    try { m = await loadNpm(progress); }
    catch (e) {
      post({type: 'stage', text: '기본 경로에서 받지 못해 공식 원본(약 400MB)에서 받습니다…', why: String(e && e.message || e)});
      m = await loadHF(progress);
    }
    cfg = m.cfg; idx = m.idx; TTL = m.TTL; DP = m.DP; nVoices = m.n;
    await ortReady;
    post({type: 'stage', text: '음성 모델 준비 중…'});
    const opt = {executionProviders: ['wasm'], graphOptimizationLevel: 'all'};
    sess = {};
    for (const k of ['dp', 'te', 've', 'voc']) { sess[k] = await ort.InferenceSession.create(m[k], opt); m[k] = null; }
    post({type: 'ready', voices: nVoices, sr: cfg.ae.sample_rate});
  })();
  loading.catch(e => { loading = null; sess = null; post({type: 'loaderror', message: String(e && e.message || e)}); });
  return loading;
}

/* ---------- synthesis ---------- */
const REPL = [['–', '-'], ['‑', '-'], ['—', '-'], ['_', ' '], ['\u201C', '"'], ['\u201D', '"'], ['\u2018', "'"], ['\u2019', "'"], ['´', "'"], ['`', "'"], ['[', ' '], [']', ' '], ['|', ' '], ['/', ' '], ['#', ' '], ['→', ' '], ['←', ' '], ['@', ' at '], ['e.g.,', 'for example, '], ['i.e.,', 'that is, ']];
function prep(t, lang) {
  t = t.normalize('NFKD');
  for (const [a, b] of REPL) t = t.split(a).join(b);
  t = t.replace(/[♥☆♡©\\~<>]/g, '').replace(/ ([,.!?;:'])/g, '$1').replace(/\s+/g, ' ').trim();
  if (!/[.!?;:,'"\]}…。」』】〉》›»]$/.test(t)) t += '.';
  return '<' + lang + '>' + t + '</' + lang + '>';
}
function toIds(p) {
  const a = [];
  for (const ch of p) { const c = ch.codePointAt(0); const v = c < idx.length ? idx[c] : -1; if (v >= 0) a.push(v); }
  return a;
}
function chunks(text, lang) {
  const max = lang === 'ko' ? 120 : 300;
  if (text.length <= max) return [text];
  const out = []; let cur = '';
  for (const piece of text.split(/(?<=[.!?;,])\s+/)) {
    if (cur && (cur + ' ' + piece).length > max) { out.push(cur); cur = piece; } else cur = cur ? cur + ' ' + piece : piece;
    while (cur.length > max) { out.push(cur.slice(0, max)); cur = cur.slice(max); }
  }
  if (cur) out.push(cur);
  return out;
}
function randn(n) {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i += 2) {
    const u1 = Math.max(1e-10, Math.random()), u2 = Math.random(), r = Math.sqrt(-2 * Math.log(u1));
    x[i] = r * Math.cos(2 * Math.PI * u2); if (i + 1 < n) x[i + 1] = r * Math.sin(2 * Math.PI * u2);
  }
  return x;
}
async function infer(text, lang, voice, steps, speed) {
  const ids = toIds(prep(text, lang)); const T = ids.length;
  const textIds = new ort.Tensor('int64', BigInt64Array.from(ids, v => BigInt(v)), [1, T]);
  const textMask = new ort.Tensor('float32', new Float32Array(T).fill(1), [1, 1, T]);
  const v = Math.max(0, Math.min(nVoices - 1, voice | 0));
  const ttl = new ort.Tensor('float32', TTL.slice(v * 12800, (v + 1) * 12800), [1, 50, 256]);
  const dp = new ort.Tensor('float32', DP.slice(v * 128, (v + 1) * 128), [1, 8, 16]);
  const dur = (await sess.dp.run({text_ids: textIds, style_dp: dp, text_mask: textMask})).duration.data[0] / speed;
  const emb = (await sess.te.run({text_ids: textIds, style_ttl: ttl, text_mask: textMask})).text_emb;
  const SR = cfg.ae.sample_rate, cs = cfg.ae.base_chunk_size * cfg.ttl.chunk_compress_factor, D = cfg.ttl.latent_dim * cfg.ttl.chunk_compress_factor;
  const wl = Math.floor(dur * SR), L = Math.max(1, Math.ceil(wl / cs));
  let x = randn(D * L);
  const lm = new ort.Tensor('float32', new Float32Array(L).fill(1), [1, 1, L]);
  const tot = new ort.Tensor('float32', new Float32Array([steps]), [1]);
  for (let s = 0; s < steps; s++) {
    const r = await sess.ve.run({noisy_latent: new ort.Tensor('float32', x, [1, D, L]), text_emb: emb, style_ttl: ttl, latent_mask: lm, text_mask: textMask, current_step: new ort.Tensor('float32', new Float32Array([s]), [1]), total_step: tot});
    x = new Float32Array(r.denoised_latent.data);
  }
  const w = (await sess.voc.run({latent: new ort.Tensor('float32', x, [1, D, L])})).wav_tts.data;
  return w.slice(0, Math.min(wl, w.length));
}
async function synth(j) {
  const SR = cfg.ae.sample_rate; const parts = [];
  for (const c of chunks(j.text, j.lang)) parts.push(await infer(c, j.lang, j.voice, j.steps, j.speed));
  const gap = Math.floor(0.15 * SR);
  const n = parts.reduce((a, p) => a + p.length, 0) + gap * (parts.length - 1);
  const out = new Float32Array(n); let o = 0;
  parts.forEach((p, i) => { out.set(p, o); o += p.length + (i < parts.length - 1 ? gap : 0); });
  return out;
}
async function pump() {
  if (busy) return; busy = true;
  try {
    while (queue.length) {
      const j = queue.shift();
      try {
        await load();
        const t0 = performance.now();
        const pcm = await synth(j);
        post({type: 'audio', id: j.id, pcm, sr: cfg.ae.sample_rate, ms: Math.round(performance.now() - t0)}, [pcm.buffer]);
      } catch (e) { post({type: 'error', id: j.id, message: String(e && e.message || e)}); }
    }
  } finally { busy = false; }
}
self.onmessage = e => {
  const m = e.data || {};
  if (m.type === 'load') load().catch(() => {});
  else if (m.type === 'synth') { queue.push(m); pump(); }
  else if (m.type === 'clear') { while (queue.length) post({type: 'dropped', id: queue.shift().id}); }
};
