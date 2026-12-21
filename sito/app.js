/* Orbis Mobile: assistente personale per telefono (web app installabile).
   Tutti i dati restano sul telefono; solo le richieste all'IA escono verso il servizio scelto. */
(() => {
'use strict';

/* ======================= utilità ======================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.prototype.slice.call(r.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const daYmd = s => { const p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const aggiungiGiorni = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const GIORNI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const GIORNI_LUNGHI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const fmtData = d => GIORNI_LUNGHI[d.getDay()] + ' ' + d.getDate() + ' ' + MESI[d.getMonth()];
const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const mescola = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
const attendi = ms => new Promise(r => setTimeout(r, ms));
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const tocco = () => window.matchMedia('(pointer: coarse)').matches;

const mem = {};
const Arch = {
  leggi(k, def) {
    try { const v = localStorage.getItem('orbis.' + k); return v == null ? def : JSON.parse(v); }
    catch (e) { return k in mem ? mem[k] : def; }
  },
  scrivi(k, v) { mem[k] = v; try { localStorage.setItem('orbis.' + k, JSON.stringify(v)); } catch (e) { /* memoria piena o bloccata */ } },
  cancella() { try { Object.keys(localStorage).filter(k => k.indexOf('orbis.') === 0 && k !== 'orbis.dev').forEach(k => localStorage.removeItem(k)); } catch (e) { /* niente */ } }
};

const S = {
  cfg: Object.assign({ provider: 'groq', key: '', model: '', nome: '', tinta: '#ffffff', parla: true, velocita: 1, voce: '' }, Arch.leggi('cfg', {})),
  chat: Arch.leggi('chat', []),
  eventi: Arch.leggi('eventi', []),
  appunti: Arch.leggi('appunti', []),
  studio: Arch.leggi('studio', []),
  avvisati: Arch.leggi('avvisati', {})
};
const salva = k => Arch.scrivi(k, S[k]);

let toastT = null;
function toast(msg, ms) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 2800);
}

/* ======================= mascotte ======================= */
const Mascotte = (() => {
  let base = 'idle', temp = null, tt = null, acc = 0, ultimo = null;
  const ATTIVI = ['ascolta', 'pensa', 'parla'];
  function stato() { return ATTIVI.indexOf(base) >= 0 ? base : (temp || base); }
  function applica() {
    const s = stato();
    const svg = $('#masc'), box = $('#mascotte-box');
    if (svg) svg.dataset.stato = s;
    if (box) box.dataset.stato = s;
    sguardo(s === 'pensa' ? -5 : 0, s === 'pensa' ? -6 : 0);
  }
  function sguardo(dx, dy) {
    $$('#masc .segui').forEach(e => { e.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; });
  }
  function cuori(n) {
    const box = $('#mascotte-box'); if (!box) return;
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        const c = document.createElement('span');
        c.className = 'cuore'; c.textContent = '♥';
        c.style.left = (22 + Math.random() * 56) + '%'; c.style.top = (6 + Math.random() * 22) + '%';
        box.appendChild(c); setTimeout(() => c.remove(), 1600);
      }, i * 180);
    }
  }
  return {
    base(s) { base = s; applica(); },
    reagisci(s, ms) { temp = s; clearTimeout(tt); applica(); tt = setTimeout(() => { temp = null; applica(); }, ms || 3000); },
    stato,
    cuori,
    accarezza() { this.reagisci('coccole', 2200); cuori(3); },
    segui(x, y) {
      if (stato() === 'pensa') return;
      const box = $('#mascotte-box'); if (!box) return;
      const r = box.getBoundingClientRect(); if (!r.width) return;
      const dx = Math.max(-1, Math.min(1, (x - (r.left + r.width / 2)) / (window.innerWidth / 2)));
      const dy = Math.max(-1, Math.min(1, (y - (r.top + r.height / 2)) / (window.innerHeight / 2)));
      sguardo(Math.round(dx * 5), Math.round(dy * 4));
    },
    muovi(x, y) {
      if (ultimo) acc += Math.hypot(x - ultimo[0], y - ultimo[1]);
      ultimo = [x, y];
      if (acc > 320) { acc = 0; this.accarezza(); }
    },
    fuori() { ultimo = null; }
  };
})();

function reazioneDa(t) {
  const b = t.toLowerCase();
  if (/mi dispiace|purtroppo|non riesco|non ho trovato|errore|non posso/.test(b)) return 'triste';
  if (/attenzione|urgente|pericol|scadenza/.test(b)) return 'sorpreso';
  if (/\b(ciao|buongiorno|buonasera|salve|ehi)\b/.test(b)) return 'saluta';
  if (t.indexOf('!') >= 0 || /aggiunt|fatto|ecco|perfetto|certo/.test(b)) return 'felice';
  return null;
}

/* ======================= viste e navigazione ======================= */
const VISTE = ['chat', 'agenda', 'appunti', 'studio', 'impostazioni'];
let vistaCorr = 'chat';
function mostraVista(n) {
  vistaCorr = n;
  VISTE.forEach(v => { $('#v-' + v).hidden = v !== n; });
  $$('#schede button').forEach(b => b.classList.toggle('attiva', b.dataset.vista === n));
  ({ chat: renderChat, agenda: renderAgenda, appunti: renderAppunti, studio: renderStudio, impostazioni: renderImpostazioni })[n]();
}

let sheetAperto = false;
function apriFoglio(html, classe) {
  const f = $('#foglio');
  f.className = 'foglio ' + (classe || '');
  $('#foglio-corpo').innerHTML = html;
  f.hidden = false; sheetAperto = true;
  requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add('su')));
  $('#foglio-corpo').scrollTop = 0;
  return $('#foglio-corpo');
}
function chiudiFoglio() {
  const f = $('#foglio');
  f.hidden = true; f.classList.remove('su'); sheetAperto = false;
  $('#foglio-corpo').innerHTML = '';
  document.body.classList.remove('tastiera');
}

/* ======================= intelligenza artificiale ======================= */
class ErroreIA extends Error { constructor(msg, codice) { super(msg); this.codice = codice; } }

async function http(url, opts) {
  try { return await fetch(url, opts); }
  catch (e) { throw new ErroreIA('Non riesco a collegarmi a internet (o il servizio è bloccato dalla rete).', 0); }
}
async function dettaglioErrore(r) {
  let m = '';
  try { const j = await r.json(); m = (j.error && j.error.message) || j.message || ''; } catch (e) { /* risposta non JSON */ }
  let t;
  if (r.status === 401 || r.status === 403 || /api key/i.test(m)) t = 'La chiave non è valida o non ha il permesso. Controllala in Impostazioni.';
  else if (r.status === 429) t = 'Ho raggiunto il limite gratuito del momento. Riprova tra un minuto (o domani, se è il limite giornaliero).';
  else if (r.status === 404 || (r.status === 400 && /model/i.test(m))) t = 'Il modello scelto non è disponibile.';
  else if (r.status >= 500) t = 'Il servizio dell’IA non risponde. Riprova tra poco.';
  else t = 'Errore dell’IA (' + r.status + '). ' + m.slice(0, 140);
  return new ErroreIA(t, r.status);
}

async function elencoModelli() {
  if (S.cfg.provider === 'gemini') {
    const r = await http('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': S.cfg.key } });
    if (!r.ok) throw await dettaglioErrore(r);
    const j = await r.json();
    return (j.models || []).filter(m => (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0).map(m => String(m.name).replace(/^models\//, ''));
  }
  const r = await http('https://api.groq.com/openai/v1/models', { headers: { Authorization: 'Bearer ' + S.cfg.key } });
  if (!r.ok) throw await dettaglioErrore(r);
  const j = await r.json();
  return (j.data || []).map(m => m.id);
}
function migliore(provider, lista) {
  if (provider === 'groq') {
    const pref = ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'llama-3.1-8b-instant', 'openai/gpt-oss-20b'];
    for (let i = 0; i < pref.length; i++) if (lista.indexOf(pref[i]) >= 0) return pref[i];
    const ok = lista.filter(m => !/whisper|guard|tts|playai|distil|embed|vision|safeguard|orpheus|compound|prompt/i.test(m));
    return ok[0] || lista[0] || '';
  }
  const ver = n => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [0, 0])[1]) || 0;
  const cattivi = /image|tts|audio|live|thinking|embedding|aqa|robotics|computer|preview|exp|latest|custom|research|native|dialog/i;
  const flash = lista.filter(n => /^gemini-\d/.test(n) && /flash/.test(n) && !cattivi.test(n));
  const dec = (a, b) => ver(b) - ver(a);
  const lite = flash.filter(n => /lite/.test(n)).sort(dec); // i "lite" hanno più richieste gratuite al giorno
  const pieni = flash.filter(n => !/lite/.test(n)).sort(dec);
  return lite[0] || pieni[0] || lista.filter(n => /^gemini-\d/.test(n) && /flash/.test(n))[0] || '';
}
async function scegliModello() {
  const lista = await elencoModelli();
  const m = migliore(S.cfg.provider, lista);
  if (!m) throw new ErroreIA('Non trovo un modello utilizzabile con questa chiave.', 404);
  S.cfg.model = m; salva('cfg');
  return m;
}

async function chiama(provider, key, model, msgs, system, max, temp) {
  if (provider === 'gemini') {
    const r = await http('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: msgs.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { temperature: temp, maxOutputTokens: max }
      })
    });
    if (!r.ok) throw await dettaglioErrore(r);
    const j = await r.json();
    const parti = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
    return parti.filter(p => !p.thought).map(p => p.text || '').join('').trim();
  }
  const r = await http('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ model, temperature: temp, max_tokens: max, messages: [{ role: 'system', content: system }].concat(msgs) })
  });
  if (!r.ok) throw await dettaglioErrore(r);
  const j = await r.json();
  return ((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').trim();
}

async function chiediIA(msgs, system, opz) {
  opz = opz || {};
  // unisce messaggi consecutivi dello stesso ruolo: alcuni servizi non li accettano
  const pulito = [];
  msgs.forEach(m => {
    if (pulito.length && pulito[pulito.length - 1].role === m.role) pulito[pulito.length - 1].content += '\n' + m.content;
    else pulito.push({ role: m.role, content: m.content });
  });
  if (modoAccount) return await chiediServer(pulito, system, opz);
  if (!S.cfg.key) throw new ErroreIA('Manca la chiave dell’IA: inseriscila in Impostazioni.', 401);
  if (!S.cfg.model) await scegliModello();
  const prova = () => chiama(S.cfg.provider, S.cfg.key, S.cfg.model, pulito, system, opz.max || 1200, opz.temp == null ? 0.6 : opz.temp);
  try { return await prova(); }
  catch (e) {
    if (e.codice === 404 || (e.codice === 400 && /modello/i.test(e.message))) { // modello ritirato: ne cerco uno valido
      const vecchio = S.cfg.model;
      const nuovo = await scegliModello();
      if (nuovo && nuovo !== vecchio) return await prova();
    }
    throw e;
  }
}
async function chiediJSON(prompt, system, max, scopo) {
  const t = await chiediIA([{ role: 'user', content: prompt }], system, { max: max || 3000, temp: 0.4, scopo: scopo || 'chat' });
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new ErroreIA('L’IA non ha risposto in modo utilizzabile: riprova.', 0);
  try { return JSON.parse(t.slice(a, b + 1)); }
  catch (e) { throw new ErroreIA('L’IA ha risposto in modo incompleto: riprova.', 0); }
}


/* ======================= account (accesso con email e password) ======================= */
const SERVER = String((window.ORBIS_CONFIG && window.ORBIS_CONFIG.SERVER_URL) || '').trim();
const modoAccount = !!SERVER;
let bloccata = false, modoAcc = 'accedi', AUTH = Arch.leggi('auth', null);
const pronta = () => (modoAccount ? !!(AUTH && AUTH.token) : !!S.cfg.key);
const auth = () => AUTH;
function salvaAuth(o) { AUTH = o; Arch.scrivi('auth', o); }
function haFunzione(n) { return !modoAccount || !!(AUTH && (AUTH.funzioni || []).indexOf(n) >= 0); }
function bytesB64u(b) { let t = ''; for (let i = 0; i < b.length; i++) t += String.fromCharCode(b[i]); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function idTelefono() {
  let d = Arch.leggi('dev', '');
  if (!d) {
    const b = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    d = Array.prototype.map.call(b, x => pad(x.toString(16))).join(''); Arch.scrivi('dev', d);
  }
  return d;
}
async function derivata(password, salt) {
  if (!(window.crypto && crypto.subtle)) throw new ErroreIA('Questo browser non può proteggere la password (serve una pagina https).', 0);
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bit = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 150000 }, k, 256);
  return bytesB64u(new Uint8Array(bit));
}
async function server(az, dati) {
  let r;
  try { r = await fetch(SERVER, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ az }, dati)) }); }
  catch (e) { throw new ErroreIA('Non riesco a collegarmi a internet.', 0); }
  let j;
  try { j = await r.json(); } catch (e) { throw new ErroreIA('Il server non ha risposto bene: riprova tra poco.', 0); }
  if (!j || !j.ok) {
    const err = new ErroreIA((j && j.msg) || 'Qualcosa è andato storto.', (j && j.codice) || 'server');
    err.dalServer = true;
    if (err.codice === 'sessione' || err.codice === 'revocato') chiudiSessione(err.message);
    throw err;
  }
  return j;
}
async function chiediServer(msgs, system, opz) {
  if (!AUTH || !AUTH.token) throw new ErroreIA('Accedi per usare l’IA.', 'sessione');
  const r = await server('ia', { token: AUTH.token, scopo: opz.scopo || 'chat', messaggi: msgs, system, max: opz.max || 1200, temp: opz.temp == null ? 0.6 : opz.temp });
  if (AUTH) salvaAuth(Object.assign({}, AUTH, { usati: r.usati, limite: r.limite }));
  return r.testo;
}
function scadenzaToken(t) {
  try { return JSON.parse(unb64u(String(t).split('.')[0])).x || 0; } catch (e) { return 0; }
}
function chiudiSessione(msg) {
  if (AUTH) salvaAuth({ email: AUTH.email }); // tengo solo l'email per ricompilarla
  mostraAccesso(msg);
}
function mostraAccesso(msg) {
  bloccata = true; fermaVoce();
  const a = $('#accesso'); a.hidden = false;
  if (AUTH && AUTH.email && !$('#acc-email').value) $('#acc-email').value = AUTH.email;
  $('#acc-errore').textContent = msg || '';
  impostaModoAcc(modoAcc);
}
function nascondiAccesso() {
  bloccata = false; $('#accesso').hidden = true;
  ['acc-pw', 'acc-pw2', 'acc-codice'].forEach(i => { $('#' + i).value = ''; });
}
function impostaModoAcc(m) {
  modoAcc = m;
  $$('#accesso .segmenti button').forEach(b => b.classList.toggle('attiva', b.dataset.m === m));
  $('#acc-c-codice').hidden = m !== 'registra'; $('#acc-c-pw2').hidden = m !== 'registra';
  $('#acc-invia').textContent = m === 'registra' ? 'Crea il mio account' : 'Accedi';
  $('#acc-pw').setAttribute('autocomplete', m === 'registra' ? 'new-password' : 'current-password');
  $('#acc-sotto').textContent = m === 'registra' ? 'Hai ricevuto un codice? Scegli la tua password e crea l’account.' : 'Accedi con la tua email e la tua password.';
}
async function inviaAccesso(ev) {
  ev.preventDefault();
  const email = $('#acc-email').value.trim().toLowerCase(), pw = $('#acc-pw').value, err = $('#acc-errore'), btn = $('#acc-invia');
  err.textContent = '';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'Scrivi un’email valida.'; return; }
  if (!pw) { err.textContent = 'Scrivi la password.'; return; }
  if (modoAcc === 'registra') {
    if (!$('#acc-codice').value.trim()) { err.textContent = 'Scrivi il codice che ti hanno dato.'; return; }
    if (pw.length < 8) { err.textContent = 'La password deve avere almeno 8 caratteri.'; return; }
    if (pw !== $('#acc-pw2').value) { err.textContent = 'Le due password non coincidono.'; return; }
  }
  btn.disabled = true; btn.textContent = 'Un attimo…';
  try {
    const pre = await server('prelogin', { email });
    const der = await derivata(pw, pre.salt);
    const r = modoAcc === 'registra'
      ? await server('registra', { email, codice: $('#acc-codice').value, derivata: der, dev: idTelefono() })
      : await server('accedi', { email, derivata: der, dev: idTelefono() });
    salvaAuth({ email: r.email, piano: r.piano, token: r.token, usati: r.usati, limite: r.limite, funzioni: r.funzioni });
    nascondiAccesso(); mostraVista('chat'); Mascotte.reagisci('saluta', 3500);
  } catch (e) { err.textContent = e.message; }
  btn.disabled = false; impostaModoAcc(modoAcc);
}
async function verificaSessione() {
  if (!AUTH || !AUTH.token) return;
  try {
    const r = await server('sessione', { token: AUTH.token });
    if (AUTH) salvaAuth(Object.assign({}, AUTH, { piano: r.piano, usati: r.usati, limite: r.limite, funzioni: r.funzioni }));
    if (vistaCorr === 'impostazioni' && !sheetAperto) renderImpostazioni();
  } catch (e) { /* offline: si continua finché il token locale è valido */ }
}
function iniziaAccount() {
  if (!AUTH || !AUTH.token || scadenzaToken(AUTH.token) < Date.now()) { if (AUTH && AUTH.token) salvaAuth({ email: AUTH.email }); mostraAccesso(''); return; }
  verificaSessione();
}


/* ======================= aggiornamenti ======================= */
const VERSIONE = 4;
let ultimoControllo = 0, nuovaVersione = 0;
async function cercaAggiornamento(forza) {
  if (location.protocol === 'file:') return 0;
  if (!forza && Date.now() - ultimoControllo < 10 * 60 * 1000) return nuovaVersione;
  ultimoControllo = Date.now();
  try {
    const r = await fetch('versione.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return nuovaVersione;
    const j = await r.json();
    if (j && Number(j.versione) > VERSIONE) { nuovaVersione = Number(j.versione); mostraAggiornamento(j.note); }
    else nuovaVersione = 0;
  } catch (e) { /* offline: niente avviso */ }
  return nuovaVersione;
}
function mostraAggiornamento(note) {
  const b = $('#aggiorna'); if (!b) return;
  $('#aggiorna-testo').textContent = 'C’è una nuova versione di Orbis' + (note ? ': ' + String(note).slice(0, 80) : '.');
  b.hidden = false;
}
async function applicaAggiornamento() {
  // i dati (localStorage) non vengono toccati: si svuota solo la copia dei file dell'app
  try { if (window.caches) { const k = await caches.keys(); await Promise.all(k.map(x => caches.delete(x))); } } catch (e) { /* niente */ }
  try { if (navigator.serviceWorker) { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(r => r.unregister())); } } catch (e) { /* niente */ }
  location.reload();
}

/* ======================= voce ======================= */
const haVoce = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
function sbloccaVoce() {
  try { if (haVoce) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (e) { /* niente */ }
}
function vociItaliane() {
  try { return speechSynthesis.getVoices().filter(v => /^it/i.test(v.lang)); } catch (e) { return []; }
}
function scegliVoce() {
  const v = vociItaliane();
  if (!v.length) return null;
  return v.filter(x => x.name === S.cfg.voce)[0] || v.filter(x => /premium|enhanced|natural|google/i.test(x.name))[0] || v[0];
}
const pulisciPerVoce = t => t.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/[*_#`>~|]/g, '')
  .replace(/\p{Extended_Pictographic}/gu, '').replace(/\s+/g, ' ').trim();
function pezzi(t) {
  const frasi = t.match(/[^.!?…]+[.!?…]*\s*/g) || [t];
  const out = []; let cur = '';
  frasi.forEach(f => { if (cur && (cur + f).length > 170) { out.push(cur); cur = f; } else cur += f; });
  if (cur.trim()) out.push(cur);
  return out;
}
function parla(testo, alFinale) {
  const chiudi = () => { Mascotte.base('idle'); if (alFinale) alFinale(); };
  if (!S.cfg.parla || !haVoce) { chiudi(); return; }
  const t = pulisciPerVoce(testo);
  if (!t) { chiudi(); return; }
  try {
    speechSynthesis.cancel();
    const ps = pezzi(t), voce = scegliVoce();
    let fatto = false;
    const fine = () => { if (!fatto) { fatto = true; chiudi(); } };
    ps.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = 'it-IT'; u.rate = S.cfg.velocita || 1; if (voce) u.voice = voce;
      if (i === 0) u.onstart = () => Mascotte.base('parla');
      if (i === ps.length - 1) { u.onend = fine; }
      u.onerror = fine;
      speechSynthesis.speak(u);
    });
    setTimeout(() => { if (!fatto && !speechSynthesis.speaking) fine(); }, 2500); // se la voce non parte
  } catch (e) { chiudi(); }
}
function fermaVoce() { try { if (haVoce) speechSynthesis.cancel(); } catch (e) { /* niente */ } Mascotte.base('idle'); }

let rec = null, ascoltando = false;
function microfono() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('Il dettato vocale non è disponibile qui: usa il microfono della tastiera.', 4200); return; }
  if (ascoltando && rec) { rec.stop(); return; }
  fermaVoce(); sbloccaVoce();
  rec = new SR(); rec.lang = 'it-IT'; rec.interimResults = true; rec.continuous = false;
  let finale = '';
  const campo = $('#campo'), btn = $('#btn-mic');
  rec.onstart = () => { ascoltando = true; btn.classList.add('attivo'); Mascotte.base('ascolta'); };
  rec.onresult = ev => {
    let tmp = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (r.isFinal) finale += r[0].transcript; else tmp += r[0].transcript;
    }
    campo.value = (finale + tmp).trim(); cresci();
  };
  rec.onerror = ev => {
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') toast('Il microfono è bloccato: consentilo nelle impostazioni del telefono per questa app.', 5000);
    else if (ev.error === 'no-speech') toast('Non ho sentito niente: riprova.');
    else if (ev.error !== 'aborted') toast('Il dettato vocale non ha funzionato: usa il microfono della tastiera.', 4200);
  };
  rec.onend = () => {
    ascoltando = false; btn.classList.remove('attivo'); Mascotte.base('idle');
    if (finale.trim()) inviaMessaggio(campo.value);
  };
  try { rec.start(); } catch (e) { toast('Non riesco ad avviare il microfono.'); }
}

/* ======================= chat ======================= */
let occupato = false;
function md(t) {
  let h = esc(t);
  h = h.replace(/```([\s\S]*?)```/g, (m, c) => '<pre>' + c.trim() + '</pre>');
  h = h.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  h = h.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  h = h.replace(/(^|\n)\s*[-*•]\s+/g, '$1• ');
  h = h.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  return h.replace(/\n/g, '<br>');
}
function cresci() {
  const c = $('#campo'); c.style.height = 'auto'; c.style.height = Math.min(c.scrollHeight, 120) + 'px';
}
function giuChat() { const m = $('#messaggi'); m.scrollTop = m.scrollHeight; }

function riepilogoOggi() {
  const ora = new Date(), oggi = ymd(ora), hm = pad(ora.getHours()) + ':' + pad(ora.getMinutes());
  const ev = eventiDelGiorno(oggi);
  const futuri = ev.filter(e => !e.ora || e.ora >= hm), passati = ev.length - futuri.length;
  const carte = S.studio.reduce((n, d) => n + daRipassare(d).length, 0);
  const giorni = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  let h = '<div class="oggi"><div class="oggi-t">Oggi · ' + giorni[ora.getDay()] + ' ' + ora.getDate() + '</div>';
  if (ev.length) {
    h += futuri.slice(0, 4).map(e => '<button class="oggi-r" data-az="vista" data-vista="agenda"><b>' + (e.ora ? esc(e.ora) : 'Tutto il giorno') + '</b> ' + esc(e.titolo) + '</button>').join('');
    if (futuri.length > 4) h += '<div class="oggi-s">e altri ' + (futuri.length - 4) + ' impegni</div>';
    if (!futuri.length) h += '<div class="oggi-s">Per oggi hai finito: ' + passati + (passati === 1 ? ' impegno già fatto.' : ' impegni già fatti.') + '</div>';
  } else {
    const p = elencoProssimi(ymd(aggiungiGiorni(ora, 1)), 14, 1)[0];
    h += '<div class="oggi-s">Niente in agenda oggi.' + (p ? ' Il prossimo: <b>' + esc(p.titolo) + '</b> (' + esc(p.data.slice(8) + '/' + p.data.slice(5, 7)) + (p.ora ? ' alle ' + esc(p.ora) : '') + ').' : '') + '</div>';
  }
  if (carte) h += '<button class="oggi-r" data-az="vista" data-vista="studio"><b>' + carte + '</b> ' + (carte === 1 ? 'carta' : 'carte') + ' da ripassare</button>';
  h += '<div class="oggi-az"><button data-az="nuovo-evento-chat">+ Impegno</button><button data-az="nuovo-appunto-chat">+ Appunto</button></div></div>';
  return h;
}
function renderChat() {
  const m = $('#messaggi');
  let h = riepilogoOggi();
  if (!S.chat.length) {
    const nome = S.cfg.nome ? ', ' + esc(S.cfg.nome) : '';
    h += '<div class="benvenuto"><h3>Ciao' + nome + '!</h3><p>Sono Orbis. Puoi scrivermi o parlarmi: segno impegni in agenda, salvo appunti, ti aiuto a studiare e rispondo alle tue domande.</p>';
    if (!pronta()) {
      h += '<p><b>Prima di chiacchierare serve una chiave gratuita dell’IA.</b> Se ti hanno dato un codice di configurazione, incollalo qui sotto; altrimenti vai in Impostazioni.</p>' +
        '<div class="campo"><input id="cod-iniziale" placeholder="Incolla qui il codice ORBIS1.…" autocapitalize="off" autocorrect="off"></div>' +
        '<div class="azioni"><button class="btn pri" data-az="applica-codice-iniziale">Usa il codice</button><button class="btn" data-az="vista" data-vista="impostazioni">Inserisco la chiave</button></div>';
    }
    h += '</div>';
  }
  S.chat.forEach((x, mi) => {
    h += '<div class="msg ' + x.r + '"><div class="fumetto">' + md(x.t) + '</div>';
    (x.az || []).forEach((a, ai) => {
      if (a.file) { h += '<button class="chip file" data-az="scarica-file" data-m="' + mi + '" data-k="' + ai + '">⬇ ' + esc(a.t) + '</button>'; return; }
      h += '<button class="chip ' + (a.ok ? '' : 'no') + '" data-az="vai" data-vista="' + esc(a.vai || 'chat') + '">' + (a.ok ? '✓ ' : '') + esc(a.t) + '</button>';
    });
    h += '</div>';
  });
  m.innerHTML = h;
  const sugg = $('#suggerimenti');
  const lista = [['Cosa ho oggi?', 'Cosa ho in agenda oggi e nei prossimi giorni?', 1], ['Ricordami…', 'Ricordami domani alle 18 di ', 0],
    ['Segna un appunto', 'Salva un appunto: ', 0], ['Aiutami a studiare', 'Aiutami a studiare: ', 0], ['Crea un file', 'Crea una presentazione PowerPoint su: ', 0], ['Raccontami una curiosità', 'Raccontami una curiosità interessante', 1]];
  sugg.innerHTML = S.chat.length > 8 ? '' : lista.map(x => '<button data-az="sugg" data-t="' + esc(x[1]) + '" data-invia="' + x[2] + '">' + esc(x[0]) + '</button>').join('');
  if (S.chat.length) giuChat(); else m.scrollTop = 0;
}

function sistemaPrompt() {
  const ora = new Date();
  const prossimi = elencoProssimi(ymd(ora), 7, 12).map(x => '- ' + x.data + ' ' + (x.ora || 'tutto il giorno') + ': ' + x.titolo).join('\n') || '(nessun impegno)';
  return 'Sei Orbis, un’assistente personale gentile, concreta e un po’ spiritosa. Parli in italiano' +
    (S.cfg.nome ? ' e ti rivolgi a ' + S.cfg.nome + ' dando del tu' : '') + '. Rispondi in modo breve (di solito da 1 a 4 frasi), chiaro e senza elenchi lunghi né formattazione pesante: le tue risposte vengono anche lette ad alta voce, quindi niente tabelle.\n' +
    'Oggi è ' + fmtData(ora) + ' ' + ora.getFullYear() + ' (' + ymd(ora) + '), sono le ' + pad(ora.getHours()) + ':' + pad(ora.getMinutes()) + '.\n' +
    'Impegni dei prossimi 7 giorni:\n' + prossimi + '\n\n' +
    'Puoi agire sull’app. Quando l’utente chiede di ricordare, programmare o segnare un impegno, aggiungi alla fine della risposta una riga per ogni azione, esattamente in questo formato:\n' +
    '@@{"azione":"agenda","titolo":"Dentista","data":"2026-12-24","ora":"18:00","avviso":30,"ripeti":"no"}@@\n' +
    '(ora vuota "" se dura tutto il giorno; avviso = minuti prima, -1 per nessuno; ripeti = no, giorno, settimana o mese.)\n' +
    'Per salvare un appunto: @@{"azione":"appunto","titolo":"Idee regalo","testo":"..."}@@\n' +
    'Se l’utente chiede di creare un documento Word, un foglio Excel o una presentazione PowerPoint, scrivi una breve risposta e poi UNA riga (tutta su una sola riga, con i ritorni a capo scritti come \\n dentro le stringhe JSON):\n' +
    '@@{"azione":"file","tipo":"word","titolo":"Titolo","contenuto":"# Titolo sezione\\nTesto...\\n- elenco\\n## Sottotitolo\\nTesto"}@@\n' +
    '@@{"azione":"file","tipo":"excel","titolo":"Spese","righe":[["Voce","Importo"],["Affitto",500],["Totale","=SUM(B2:B2)"]]}@@ (la prima riga è l’intestazione; i numeri senza virgolette; formule con =)\n' +
    '@@{"azione":"file","tipo":"ppt","titolo":"Titolo","slide":[{"titolo":"Slide 1","punti":["punto uno","punto due"]}]}@@ (da 4 a 10 slide, al massimo 6 punti brevi per slide)\n' +
    'Il contenuto dei file deve essere completo e ben scritto, non un segnaposto. Non ripetere il contenuto del file nella risposta a parole: di’ solo che è pronto. L’utente lo scarica con un tocco.\n' +
    'Calcola tu le date relative (domani, venerdì…) a partire da oggi. Se manca un dato indispensabile (data o ora), chiedilo senza scrivere l’azione. ' +
    'Scrivi le righe @@ solo se stai davvero eseguendo l’azione, e conferma a parole ciò che hai fatto. Non inventare impegni che non sono nell’elenco. Se non sai una cosa, dillo.';
}

function estraiAzioni(t) {
  const azioni = [];
  const pulito = t.replace(/@@\s*(\{[\s\S]*?\})\s*@@/g, (m, j) => { try { azioni.push(JSON.parse(j)); } catch (e) { try { azioni.push(JSON.parse(j.replace(/\r?\n/g, '\\n'))); } catch (e2) { /* riga non valida */ } } return ''; }).trim();
  return { testo: pulito, azioni };
}
function eseguiAzione(a) {
  if (!a || typeof a !== 'object') return null;
  if (a.azione === 'agenda') {
    const titolo = String(a.titolo || '').trim().slice(0, 120), data = String(a.data || '');
    if (!titolo || !/^\d{4}-\d{2}-\d{2}$/.test(data) || ymd(daYmd(data)) !== data) return { ok: false, t: 'Non ho capito la data: dimmela di nuovo.', vai: 'chat' };
    const ora = /^\d{2}:\d{2}$/.test(a.ora || '') ? a.ora : '';
    const avviso = typeof a.avviso === 'number' && a.avviso >= -1 && a.avviso <= 10080 ? Math.round(a.avviso) : (ora ? 15 : -1);
    const ripeti = ['giorno', 'settimana', 'mese'].indexOf(a.ripeti) >= 0 ? a.ripeti : 'no';
    S.eventi.push({ id: nuovoId(), titolo, data, ora, durata: 60, avviso, ripeti, note: '' }); salva('eventi');
    return { ok: true, t: 'In agenda: ' + titolo + ' · ' + fmtData(daYmd(data)) + (ora ? ' ore ' + ora : ''), vai: 'agenda' };
  }
  if (a.azione === 'file') {
    let f = null; try { f = window.OrbisFile && window.OrbisFile.crea(a); } catch (e) { f = null; }
    if (!f) return { ok: false, t: 'Non sono riuscita a creare il file: riprova.', vai: 'chat' };
    return { ok: true, t: 'Scarica: ' + f.nome, file: { tipo: a.tipo, titolo: a.titolo, contenuto: a.contenuto, testo: a.testo, righe: a.righe, tabella: a.tabella, slide: a.slide } };
  }
  if (a.azione === 'appunto') {
    const titolo = String(a.titolo || 'Appunto').trim().slice(0, 100), testo = String(a.testo || '').trim().slice(0, 8000);
    if (!testo && !a.titolo) return null;
    S.appunti.unshift({ id: nuovoId(), titolo, testo, ts: Date.now() }); salva('appunti');
    return { ok: true, t: 'Appunto salvato: ' + titolo, vai: 'appunti' };
  }
  return null;
}

async function inviaMessaggio(testo) {
  testo = (testo || '').trim();
  if (!testo || occupato) return;
  sbloccaVoce(); fermaVoce();
  const campo = $('#campo'); campo.value = ''; cresci();
  S.chat.push({ r: 'u', t: testo, ts: Date.now() });
  if (!pronta()) {
    S.chat.push({ r: 'e', t: 'Per rispondere mi serve la chiave gratuita dell’IA: la inserisci in Impostazioni (o incolli il codice che ti hanno dato).', ts: Date.now() });
    salva('chat'); renderChat(); return;
  }
  salva('chat'); renderChat();
  occupato = true; Mascotte.base('pensa');
  const m = $('#messaggi');
  m.insertAdjacentHTML('beforeend', '<div class="digita"><i></i><i></i><i></i></div>'); giuChat();
  try {
    const storia = S.chat.filter(x => x.r !== 'e').slice(-14).map(x => ({ role: x.r === 'u' ? 'user' : 'assistant', content: x.t }));
    const vuoleFile = /\b(word|excel|powerpoint|power point|ppt|pptx|docx|xlsx|presentazione|slide|documento|foglio di calcolo|tabella)\b/i.test(testo);
    const grezzo = await chiediIA(storia, sistemaPrompt(), vuoleFile ? { max: 4000, temp: 0.5 } : undefined);
    const ex = estraiAzioni(grezzo);
    const esiti = ex.azioni.map(eseguiAzione).filter(Boolean);
    const risposta = ex.testo || (esiti.length ? 'Fatto.' : 'Non so cosa rispondere: riprova.');
    S.chat.push({ r: 'a', t: risposta, az: esiti, ts: Date.now() });
    if (S.chat.length > 80) S.chat = S.chat.slice(-80);
    salva('chat');
    Mascotte.base('idle');
    const reaz = reazioneDa(risposta);
    renderChat();
    parla(risposta, () => { if (reaz) Mascotte.reagisci(reaz, 2600); });
  } catch (e) {
    Mascotte.base('idle'); Mascotte.reagisci('triste', 3000);
    S.chat.push({ r: 'e', t: e.message || 'Qualcosa è andato storto.', ts: Date.now() });
    salva('chat'); renderChat();
  } finally { occupato = false; }
}

/* ======================= agenda ======================= */
let agGiorno = ymd(new Date());
function ricorre(ev, ds) {
  if (ev.data === ds) return true;
  if (ds < ev.data) return false;
  const a = daYmd(ev.data), b = daYmd(ds);
  if (ev.ripeti === 'giorno') return true;
  if (ev.ripeti === 'settimana') return Math.round((b - a) / 864e5) % 7 === 0;
  if (ev.ripeti === 'mese') return a.getDate() === b.getDate();
  return false;
}
function eventiDelGiorno(ds) {
  return S.eventi.filter(e => ricorre(e, ds)).sort((x, y) => (x.ora || '').localeCompare(y.ora || ''));
}
function elencoProssimi(da, giorni, max) {
  const out = [], d0 = daYmd(da);
  for (let i = 0; i < giorni && out.length < max; i++) {
    const ds = ymd(aggiungiGiorni(d0, i));
    eventiDelGiorno(ds).forEach(e => { if (out.length < max) out.push({ id: e.id, data: ds, ora: e.ora, titolo: e.titolo }); });
  }
  return out;
}
function renderAgenda() {
  const v = $('#v-agenda');
  const oggi = ymd(new Date()), sel = daYmd(agGiorno);
  const lun = aggiungiGiorni(sel, -((sel.getDay() + 6) % 7));
  let sett = '';
  for (let i = 0; i < 7; i++) {
    const d = aggiungiGiorni(lun, i), ds = ymd(d);
    sett += '<button class="giorno' + (ds === oggi ? ' oggi' : '') + (ds === agGiorno ? ' sel' : '') + (eventiDelGiorno(ds).length ? ' ha' : '') +
      '" data-az="giorno" data-d="' + ds + '"><small>' + GIORNI[d.getDay()] + '</small><b>' + d.getDate() + '</b><span class="punto"></span></button>';
  }
  const lista = eventiDelGiorno(agGiorno);
  const riga = (e, conData) => '<button class="evento" data-az="evento" data-id="' + esc(e.id) + '"><div class="ora">' + (e.ora ? esc(e.ora) : 'Giorno') +
    '</div><div class="corpo"><div class="tit">' + esc(e.titolo) + '</div><div class="sub">' + (conData ? esc(conData) + ' · ' : '') +
    (e.ripeti && e.ripeti !== 'no' ? 'Si ripete ' + ({ giorno: 'ogni giorno', settimana: 'ogni settimana', mese: 'ogni mese' })[e.ripeti] : (e.avviso >= 0 ? 'Avviso attivo' : 'Senza avviso')) + '</div></div></button>';
  let h = '<div class="testata"><h1 class="titolo-vista">Agenda</h1><div style="display:flex;gap:8px"><button class="btn piccolo" data-az="oggi">Oggi</button><button class="btn piccolo" data-az="esporta-cal">Al calendario</button></div></div><div class="scorri">';
  h += '<div class="nav-sett"><button class="btn-icona" data-az="sett" data-n="-7" aria-label="Settimana precedente"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>' +
    '<div class="mese">' + MESI[sel.getMonth()] + ' ' + sel.getFullYear() + '</div>' +
    '<button class="btn-icona" data-az="sett" data-n="7" aria-label="Settimana successiva"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>';
  h += '<div class="settimana">' + sett + '</div>';
  h += '<div class="etichetta">' + esc(fmtData(sel)) + (agGiorno === oggi ? ' · oggi' : '') + '</div>';
  h += lista.length ? lista.map(e => riga(e)).join('') : '<div class="vuoto">Niente in programma.<br>Tocca + per aggiungere un impegno, oppure chiedilo a Orbis in chat.</div>';
  const prox = elencoProssimi(oggi, 14, 8).filter(x => x.data !== agGiorno);
  if (prox.length) {
    h += '<div class="etichetta">Prossimi impegni</div>';
    h += prox.map(x => { const e = S.eventi.filter(z => z.id === x.id)[0]; return riga(e, fmtData(daYmd(x.data))); }).join('');
  }
  h += '</div><button class="fab" data-az="nuovo-evento" aria-label="Nuovo impegno"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>';
  v.innerHTML = h;
}

const AVVISI = [[-1, 'Nessuno'], [0, 'All’ora dell’evento'], [5, '5 minuti prima'], [10, '10 minuti prima'], [15, '15 minuti prima'], [30, '30 minuti prima'],
  [60, '1 ora prima'], [120, '2 ore prima'], [1440, '1 giorno prima']];
function foglioEvento(id) {
  const e = id ? S.eventi.filter(x => x.id === id)[0] : null;
  const ev = e || { titolo: '', data: agGiorno, ora: '09:00', durata: 60, avviso: 15, ripeti: 'no', note: '' };
  const tutto = e ? !e.ora : false;
  const opz = (lista, val) => lista.map(x => '<option value="' + x[0] + '"' + (String(x[0]) === String(val) ? ' selected' : '') + '>' + x[1] + '</option>').join('');
  const durate = [[15, '15 minuti'], [30, '30 minuti'], [45, '45 minuti'], [60, '1 ora'], [90, '1 ora e mezza'], [120, '2 ore'], [180, '3 ore'], [240, '4 ore'], [480, '8 ore']];
  const c = apriFoglio('<h2>' + (e ? 'Modifica impegno' : 'Nuovo impegno') + '</h2>' +
    '<div class="campo"><label>Titolo</label><input id="ev-tit" value="' + esc(ev.titolo) + '" placeholder="Per esempio: Dentista" maxlength="120"></div>' +
    '<div class="due"><div class="campo"><label>Data</label><input id="ev-data" type="date" value="' + esc(ev.data) + '"></div>' +
    '<div class="campo"><label>Ora</label><input id="ev-ora" type="time" value="' + esc(ev.ora || '09:00') + '"' + (tutto ? ' disabled' : '') + '></div></div>' +
    '<div class="riga"><input id="ev-tutto" type="checkbox"' + (tutto ? ' checked' : '') + ' class="fisso"><label for="ev-tutto">Tutto il giorno</label></div>' +
    '<div class="due"><div class="campo"><label>Durata</label><select id="ev-durata">' + opz(durate, ev.durata || 60) + '</select></div>' +
    '<div class="campo"><label>Avviso</label><select id="ev-avviso">' + opz(AVVISI, ev.avviso == null ? 15 : ev.avviso) + '</select></div></div>' +
    '<div class="campo"><label>Ripeti</label><select id="ev-ripeti">' + opz([['no', 'Mai'], ['giorno', 'Ogni giorno'], ['settimana', 'Ogni settimana'], ['mese', 'Ogni mese']], ev.ripeti || 'no') + '</select></div>' +
    '<div class="campo"><label>Note</label><textarea id="ev-note" rows="2">' + esc(ev.note || '') + '</textarea></div>' +
    '<p class="piccolo-testo">Gli avvisi suonano mentre Orbis è aperta. Per essere avvisata anche ad app chiusa, aggiungi l’impegno al Calendario del telefono.</p>' +
    '<div class="azioni"><button class="btn pri" id="ev-salva">Salva</button><button class="btn" id="ev-cal">Aggiungi al Calendario del telefono</button>' +
    (e ? '<button class="btn pericolo" id="ev-del">Elimina</button>' : '') + '<button class="btn" data-az="chiudi-foglio">Annulla</button></div>');
  $('#ev-tutto', c).onchange = () => { $('#ev-ora', c).disabled = $('#ev-tutto', c).checked; };
  const leggi = () => {
    const titolo = $('#ev-tit', c).value.trim(), data = $('#ev-data', c).value;
    if (!titolo) { toast('Scrivi un titolo.'); return null; }
    if (!data) { toast('Scegli la data.'); return null; }
    const all = $('#ev-tutto', c).checked;
    return { id: e ? e.id : nuovoId(), titolo, data, ora: all ? '' : ($('#ev-ora', c).value || '09:00'), durata: parseInt($('#ev-durata', c).value, 10) || 60,
      avviso: parseInt($('#ev-avviso', c).value, 10), ripeti: $('#ev-ripeti', c).value, note: $('#ev-note', c).value.trim() };
  };
  const registra = nuovo => {
    if (e) S.eventi[S.eventi.indexOf(e)] = nuovo; else S.eventi.push(nuovo);
    salva('eventi'); agGiorno = nuovo.data;
  };
  $('#ev-salva', c).onclick = () => { const n = leggi(); if (!n) return; registra(n); chiudiFoglio(); renderAgenda(); toast('Impegno salvato.'); };
  $('#ev-cal', c).onclick = () => { const n = leggi(); if (!n) return; registra(n); consegnaFile('Impegno Orbis.ics', 'text/calendar', creaIcs([n])); renderAgenda(); };
  if (e) $('#ev-del', c).onclick = () => {
    if (!confirm('Eliminare questo impegno?')) return;
    S.eventi.splice(S.eventi.indexOf(e), 1); salva('eventi'); chiudiFoglio(); renderAgenda();
  };
}

/* calendario del telefono: file .ics con avvisi */
const escIcs = t => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function piegaIcs(l) {
  const enc = new TextEncoder(); const out = []; let cur = '', n = 0;
  for (const ch of l) {
    const b = enc.encode(ch).length;
    if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; }
    cur += ch; n += b;
  }
  out.push(cur); return out.join('\r\n ');
}
function creaIcs(lista) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Orbis Mobile//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  const adesso = new Date();
  const stamp = adesso.getUTCFullYear() + pad(adesso.getUTCMonth() + 1) + pad(adesso.getUTCDate()) + 'T' + pad(adesso.getUTCHours()) + pad(adesso.getUTCMinutes()) + pad(adesso.getUTCSeconds()) + 'Z';
  const loc = d => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00';
  lista.forEach(e => {
    L.push('BEGIN:VEVENT', 'UID:' + e.id + '@orbis-mobile', 'DTSTAMP:' + stamp);
    if (e.ora) {
      const p = e.ora.split(':').map(Number), d = daYmd(e.data); d.setHours(p[0], p[1], 0, 0);
      L.push('DTSTART:' + loc(d), 'DTEND:' + loc(new Date(d.getTime() + (e.durata || 60) * 60000)));
    } else {
      L.push('DTSTART;VALUE=DATE:' + e.data.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + ymd(aggiungiGiorni(daYmd(e.data), 1)).replace(/-/g, ''));
    }
    L.push('SUMMARY:' + escIcs(e.titolo));
    if (e.note) L.push('DESCRIPTION:' + escIcs(e.note));
    const r = { giorno: 'DAILY', settimana: 'WEEKLY', mese: 'MONTHLY' }[e.ripeti];
    if (r) L.push('RRULE:FREQ=' + r);
    if (e.avviso != null && e.avviso >= 0) {
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + escIcs(e.titolo), e.ora ? 'TRIGGER:-PT' + e.avviso + 'M' : 'TRIGGER;RELATED=START:PT9H', 'END:VALARM');
    }
    L.push('END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.map(piegaIcs).join('\r\n') + '\r\n';
}
async function consegnaFile(nome, mime, testo, msg) {
  const blob = new Blob([testo], { type: typeof testo === 'string' ? mime + ';charset=utf-8' : mime });
  try {
    const file = new File([blob], nome, { type: mime });
    if (ios && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: nome }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
  } catch (e) { /* File non disponibile: uso il download */ }
  const url = URL.createObjectURL(blob);
  if (ios) { if (!window.open(url, '_blank')) location.href = url; }
  else { const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); }
  setTimeout(() => URL.revokeObjectURL(url), 90000);
  toast(msg || (ios ? 'Se non si apre il Calendario, usa Condividi → Aggiungi al Calendario.' : 'File scaricato: aprilo per aggiungerlo al Calendario.'), 4500);
}

/* avvisi mentre l'app è aperta */
let swReg = null;
function avvisa(titolo, corpo) {
  const a = $('#avviso');
  a.innerHTML = '<div><div>' + esc(titolo) + '</div><div class="piccolo-testo" style="color:#e9defc">' + esc(corpo) + '</div></div><button data-az="chiudi-avviso">OK</button>';
  a.hidden = false; clearTimeout(a._t); a._t = setTimeout(() => { a.hidden = true; }, 15000);
  try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) { /* niente */ }
  try { if ('Notification' in window && Notification.permission === 'granted' && swReg && swReg.showNotification) swReg.showNotification(titolo, { body: corpo, icon: 'icons/icon-192.png', tag: titolo + corpo }); } catch (e) { /* niente */ }
  Mascotte.reagisci('sorpreso', 2800);
}
function controllaAvvisi() {
  if (bloccata) return;
  const ora = new Date();
  for (let off = 0; off <= 1; off++) {
    const d = aggiungiGiorni(ora, off), ds = ymd(d);
    eventiDelGiorno(ds).forEach(e => {
      if (e.avviso == null || e.avviso < 0) return;
      const p = e.ora ? e.ora.split(':').map(Number) : [9, 0];
      const inizio = new Date(d.getFullYear(), d.getMonth(), d.getDate(), p[0], p[1]);
      const quando = new Date(inizio.getTime() - (e.ora ? e.avviso : 0) * 60000);
      const chiave = e.id + '@' + ds;
      const fineFinestra = e.ora ? new Date(inizio.getTime() + 60 * 60000) : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59);
      if (ora >= quando && ora <= fineFinestra && !S.avvisati[chiave]) {
        S.avvisati[chiave] = Date.now(); salva('avvisati');
        const min = Math.round((inizio - ora) / 60000);
        avvisa(e.titolo, e.ora ? (min > 1 ? 'Tra ' + min + ' minuti (ore ' + e.ora + ')' : 'Ora! (ore ' + e.ora + ')') : 'Oggi');
      }
    });
  }
  const limite = Date.now() - 3 * 864e5; let sporco = false;
  Object.keys(S.avvisati).forEach(k => { if (S.avvisati[k] < limite) { delete S.avvisati[k]; sporco = true; } });
  if (sporco) salva('avvisati');
}

/* ======================= appunti ======================= */
let cercaAppunti = '';
function renderAppunti() {
  const v = $('#v-appunti');
  const q = cercaAppunti.toLowerCase();
  const lista = S.appunti.filter(a => !q || (a.titolo + ' ' + a.testo).toLowerCase().indexOf(q) >= 0).sort((a, b) => b.ts - a.ts);
  let h = '<div class="testata"><h1 class="titolo-vista">Appunti</h1></div><div class="scorri">' +
    '<div class="campo"><input id="cerca-app" type="search" placeholder="Cerca negli appunti" value="' + esc(cercaAppunti) + '"></div>';
  h += lista.length ? lista.map(a => '<button class="voce" data-az="appunto" data-id="' + esc(a.id) + '"><div class="tit">' + esc(a.titolo || 'Senza titolo') +
    '</div><div class="sub">' + esc((a.testo || '').replace(/\s+/g, ' ').slice(0, 110)) + '</div></button>').join('')
    : '<div class="vuoto">' + (q ? 'Nessun appunto trovato.' : 'Nessun appunto ancora.<br>Tocca + per scriverne uno, o dì a Orbis: «salva un appunto…».') + '</div>';
  h += '</div><button class="fab" data-az="nuovo-appunto" aria-label="Nuovo appunto"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>';
  v.innerHTML = h;
  const c = $('#cerca-app', v);
  c.oninput = () => { cercaAppunti = c.value; const pos = c.selectionStart; renderAppunti(); const n = $('#cerca-app'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* niente */ } };
}
function foglioAppunto(id) {
  const a = id ? S.appunti.filter(x => x.id === id)[0] : null;
  const c = apriFoglio('<h2>' + (a ? 'Appunto' : 'Nuovo appunto') + '</h2>' +
    '<div class="campo"><input id="ap-tit" value="' + esc(a ? a.titolo : '') + '" placeholder="Titolo" maxlength="100"></div>' +
    '<div class="campo"><textarea id="ap-testo" rows="10" placeholder="Scrivi qui…">' + esc(a ? a.testo : '') + '</textarea></div>' +
    '<div class="azioni"><button class="btn pri" id="ap-salva">Salva</button><button class="btn" id="ap-riass">Riassumi con l’IA' + (haFunzione('riassunto') ? '' : ' (Plus)') + '</button>' +
    '<button class="btn" id="ap-studio">Crea mazzo di studio</button><button class="btn" id="ap-cond">Condividi</button>' +
    (a ? '<button class="btn pericolo" id="ap-del">Elimina</button>' : '') + '<button class="btn" data-az="chiudi-foglio">Chiudi</button></div>');
  const leggi = () => ({ titolo: $('#ap-tit', c).value.trim() || 'Senza titolo', testo: $('#ap-testo', c).value });
  const registra = () => {
    const d = leggi();
    if (a) { a.titolo = d.titolo; a.testo = d.testo; a.ts = Date.now(); } else if (d.testo.trim() || $('#ap-tit', c).value.trim()) { S.appunti.unshift({ id: nuovoId(), titolo: d.titolo, testo: d.testo, ts: Date.now() }); }
    salva('appunti');
  };
  $('#ap-salva', c).onclick = () => { registra(); chiudiFoglio(); renderAppunti(); toast('Appunto salvato.'); };
  $('#ap-riass', c).onclick = async () => {
    const t = $('#ap-testo', c).value.trim();
    if (!haFunzione('riassunto')) { toast('I riassunti con l’IA sono inclusi nel piano Plus.', 4000); return; }
    if (t.length < 80) { toast('L’appunto è troppo corto per riassumerlo.'); return; }
    const b = $('#ap-riass', c); b.disabled = true; b.textContent = 'Riassumo…';
    try {
      const r = await chiediIA([{ role: 'user', content: 'Riassumi in italiano, in modo chiaro e breve (massimo 6 righe), questo testo:\n\n' + t.slice(0, 12000) }], 'Sei un assistente che riassume testi. Rispondi solo con il riassunto.', { max: 700, temp: 0.3, scopo: 'riassunto' });
      const campo = $('#ap-testo', c); campo.value += '\n\n— Riassunto —\n' + r;
    } catch (e) { toast(e.message, 4500); }
    b.disabled = false; b.textContent = 'Riassumi con l’IA';
  };
  $('#ap-studio', c).onclick = () => { const t = $('#ap-testo', c).value; if (t.trim().length < 80) { toast('Serve un appunto più lungo per creare un mazzo.'); return; } foglioNuovoMazzo(t, $('#ap-tit', c).value.trim()); };
  $('#ap-cond', c).onclick = async () => {
    const d = leggi();
    try { if (navigator.share) await navigator.share({ title: d.titolo, text: d.testo }); else { await copia(d.titolo + '\n\n' + d.testo); toast('Copiato negli appunti del telefono.'); } } catch (e) { /* annullato */ }
  };
  if (a) $('#ap-del', c).onclick = () => { if (!confirm('Eliminare questo appunto?')) return; S.appunti.splice(S.appunti.indexOf(a), 1); salva('appunti'); chiudiFoglio(); renderAppunti(); };
}
async function copia(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch (e) {
    const x = document.createElement('textarea'); x.value = t; x.style.position = 'fixed'; x.style.opacity = '0'; document.body.appendChild(x); x.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { /* niente */ } x.remove(); return ok;
  }
}

/* ======================= studio ======================= */
const INTERVALLI = [1, 3, 7, 14];
function daRipassare(d) { const oggi = ymd(new Date()); return d.carte.filter(c => !c.prossima || c.prossima <= oggi); }
function renderStudio() {
  const v = $('#v-studio');
  let h = '<div class="testata"><h1 class="titolo-vista">Studio</h1></div><div class="scorri">' +
    '<button class="btn pri largo" data-az="nuovo-mazzo">Nuovo mazzo di studio</button>';
  if (!S.studio.length) h += '<div class="vuoto">Incolla i tuoi appunti o un capitolo e Orbis crea carte di ripasso e un quiz.<br>Il ripasso è a scatole: le carte che sai tornano dopo 1, 3, 7 e 14 giorni.</div>';
  S.studio.forEach(d => {
    const n = daRipassare(d).length;
    h += '<button class="voce" data-az="mazzo" data-id="' + esc(d.id) + '"><div class="tit">' + esc(d.nome) +
      (n ? '<span class="badge">' + n + ' da ripassare</span>' : '<span class="badge neutro">in pari</span>') + '</div><div class="sub">' + d.carte.length + ' carte · ' + d.quiz.length + ' domande</div></button>';
  });
  h += '</div>';
  v.innerHTML = h;
}
function foglioNuovoMazzo(testoIniziale, nomeIniziale) {
  const c = apriFoglio('<h2>Nuovo mazzo</h2>' +
    '<div class="campo"><label>Nome</label><input id="mz-nome" value="' + esc(nomeIniziale || '') + '" placeholder="Per esempio: Storia, capitolo 3" maxlength="80"></div>' +
    '<div class="campo"><label>Appunti o testo da studiare</label><textarea id="mz-testo" rows="9" placeholder="Incolla qui gli appunti: Orbis crea 12 carte di ripasso e 8 domande di quiz.">' + esc(testoIniziale || '') + '</textarea></div>' +
    '<div class="azioni"><button class="btn pri" id="mz-ia">Crea con l’IA' + (haFunzione('studio_ia') ? '' : ' (Plus)') + '</button><button class="btn" id="mz-vuoto">Crea vuoto</button><button class="btn" data-az="chiudi-foglio">Annulla</button></div>' +
    '<p class="piccolo-testo" id="mz-stato"></p>');
  $('#mz-vuoto', c).onclick = () => {
    const nome = $('#mz-nome', c).value.trim(); if (!nome) { toast('Dai un nome al mazzo.'); return; }
    const d = { id: nuovoId(), nome, riassunto: '', carte: [], quiz: [] }; S.studio.unshift(d); salva('studio'); renderStudio(); foglioMazzo(d.id);
  };
  $('#mz-ia', c).onclick = async () => {
    const testo = $('#mz-testo', c).value.trim();
    if (!haFunzione('studio_ia')) { toast('Creare i mazzi con l’IA è incluso nel piano Plus. Puoi crearne uno vuoto e aggiungere le carte a mano.', 5000); return; }
    if (testo.length < 80) { toast('Serve un testo un po’ più lungo.'); return; }
    const b = $('#mz-ia', c), st = $('#mz-stato', c); b.disabled = true; st.textContent = 'Sto preparando carte e quiz… può volerci mezzo minuto.';
    try {
      const j = await chiediJSON('Dal testo seguente crea materiale di studio in italiano. Rispondi SOLO con questo JSON: ' +
        '{"titolo":"titolo breve","riassunto":"riassunto di 4-6 righe","carte":[{"d":"domanda o concetto","r":"risposta breve"}],"quiz":[{"d":"domanda","opz":["A","B","C","D"],"g":0}]}. ' +
        'Crea 12 carte e 8 domande di quiz, ognuna con 4 opzioni plausibili; "g" è l’indice (0-3) dell’opzione corretta. Usa solo informazioni presenti nel testo.\n\nTESTO:\n' + testo.slice(0, 12000),
        'Sei un tutor che prepara materiale di studio. Rispondi esclusivamente con JSON valido, senza testo prima o dopo.', 3500, 'studio_ia');
      const carte = (Array.isArray(j.carte) ? j.carte : []).filter(x => x && x.d && x.r).slice(0, 30).map(x => ({ d: String(x.d).slice(0, 300), r: String(x.r).slice(0, 500), scatola: 0, prossima: '' }));
      const quiz = (Array.isArray(j.quiz) ? j.quiz : []).filter(x => x && x.d && Array.isArray(x.opz) && x.opz.length >= 2 && Number.isInteger(x.g) && x.g >= 0 && x.g < x.opz.length)
        .slice(0, 20).map(x => ({ d: String(x.d).slice(0, 300), opz: x.opz.map(o => String(o).slice(0, 200)), g: x.g }));
      if (!carte.length && !quiz.length) throw new ErroreIA('Non sono riuscita a ricavare carte dal testo: riprova.', 0);
      const nome = $('#mz-nome', c).value.trim() || String(j.titolo || 'Nuovo mazzo').slice(0, 80);
      const d = { id: nuovoId(), nome, riassunto: String(j.riassunto || '').slice(0, 1500), carte, quiz };
      S.studio.unshift(d); salva('studio'); renderStudio(); foglioMazzo(d.id);
    } catch (e) { st.textContent = e.message; b.disabled = false; }
  };
}
function foglioMazzo(id) {
  const d = S.studio.filter(x => x.id === id)[0]; if (!d) return;
  const n = daRipassare(d).length;
  const c = apriFoglio('<h2>' + esc(d.nome) + '</h2>' + (d.riassunto ? '<div class="card"><p style="color:var(--testo)">' + esc(d.riassunto) + '</p></div>' : '') +
    '<div class="azioni"><button class="btn pri" id="mz-ripasso"' + (n ? '' : ' disabled') + '>Ripassa (' + n + ')</button><button class="btn pri" id="mz-quiz"' + (d.quiz.length ? '' : ' disabled') + '>Quiz (' + Math.min(8, d.quiz.length) + ')</button></div>' +
    '<div class="etichetta">Aggiungi una carta</div><div class="campo"><input id="cr-d" placeholder="Domanda o concetto"></div><div class="campo"><input id="cr-r" placeholder="Risposta"></div>' +
    '<button class="btn largo" id="cr-aggiungi">Aggiungi carta</button>' +
    '<div class="etichetta">Carte (' + d.carte.length + ')</div>' +
    (d.carte.length ? d.carte.map((x, i) => '<div class="voce" style="display:flex;gap:8px;align-items:flex-start"><div style="flex:1;min-width:0"><div class="tit">' + esc(x.d) + '</div><div class="sub">' + esc(x.r) + '</div></div>' +
      '<button class="btn piccolo pericolo" data-i="' + i + '" data-cancella>×</button></div>').join('') : '<div class="vuoto">Nessuna carta.</div>') +
    '<div class="azioni"><button class="btn pericolo" id="mz-del">Elimina il mazzo</button><button class="btn" data-az="chiudi-foglio">Chiudi</button></div>');
  if (n) $('#mz-ripasso', c).onclick = () => avviaRipasso(d.id);
  if (d.quiz.length) $('#mz-quiz', c).onclick = () => avviaQuiz(d.id);
  $('#cr-aggiungi', c).onclick = () => {
    const q = $('#cr-d', c).value.trim(), r = $('#cr-r', c).value.trim();
    if (!q || !r) { toast('Servono domanda e risposta.'); return; }
    d.carte.push({ d: q, r, scatola: 0, prossima: '' }); salva('studio'); foglioMazzo(d.id); renderStudio();
  };
  $$('[data-cancella]', c).forEach(b => { b.onclick = () => { d.carte.splice(parseInt(b.dataset.i, 10), 1); salva('studio'); foglioMazzo(d.id); renderStudio(); }; });
  $('#mz-del', c).onclick = () => { if (!confirm('Eliminare il mazzo «' + d.nome + '»?')) return; S.studio.splice(S.studio.indexOf(d), 1); salva('studio'); chiudiFoglio(); renderStudio(); };
}
function avviaRipasso(id) {
  const d = S.studio.filter(x => x.id === id)[0]; if (!d) return;
  const coda = mescola(daRipassare(d));
  if (!coda.length) { toast('Niente da ripassare oggi: bravo!'); return; }
  const totale = coda.length, visti = new Set(); let fatte = 0, ok = 0, retro = false;
  const c = apriFoglio('', 'pieno');
  const disegna = () => {
    if (!coda.length) {
      c.innerHTML = '<h2>Ripasso finito</h2><div class="punteggio">' + ok + '/' + totale + '</div><p style="text-align:center;color:var(--tenue)">le avevi chiare al primo colpo.<br>Le altre torneranno presto.</p>' +
        '<div class="azioni"><button class="btn pri" id="r-fine">Chiudi</button></div>';
      $('#r-fine', c).onclick = () => { chiudiFoglio(); renderStudio(); };
      return;
    }
    const k = coda[0];
    c.innerHTML = '<div class="progresso"><i style="width:' + Math.round(fatte / totale * 100) + '%"></i></div>' +
      '<div class="carta' + (retro ? ' retro' : '') + '" id="r-carta">' + esc(retro ? k.r : k.d) + '</div>' +
      (retro ? '<div class="azioni"><button class="btn pericolo" data-v="no">Non la so</button><button class="btn" data-v="quasi">Quasi</button><button class="btn pri" data-v="si">La so</button></div>'
        : '<button class="btn pri largo" id="r-mostra">Mostra la risposta</button>') +
      '<div class="azioni"><button class="btn piccolo" id="r-esci">Esci</button></div>';
    $('#r-esci', c).onclick = () => { salva('studio'); chiudiFoglio(); renderStudio(); };
    if (!retro) $('#r-mostra', c).onclick = () => { retro = true; disegna(); };
    $$('[data-v]', c).forEach(b => {
      b.onclick = () => {
        const v = b.dataset.v;
        if (v === 'si') { k.scatola = Math.min(4, (k.scatola || 0) + 1); if (!visti.has(k)) ok++; coda.shift(); fatte++; }
        else if (v === 'quasi') { k.scatola = Math.max(1, k.scatola || 1); visti.add(k); coda.shift(); fatte++; }
        else { k.scatola = 1; visti.add(k); coda.shift(); coda.push(k); }
        k.prossima = ymd(aggiungiGiorni(new Date(), INTERVALLI[k.scatola - 1]));
        salva('studio'); retro = false; disegna();
      };
    });
  };
  disegna();
}
function avviaQuiz(id) {
  const d = S.studio.filter(x => x.id === id)[0]; if (!d) return;
  const domande = mescola(d.quiz).slice(0, 8).map(q => {
    const opz = mescola(q.opz.map((t, i) => ({ t, giusta: i === q.g })));
    return { d: q.d, opz, giusta: q.opz[q.g] };
  });
  let i = 0, punti = 0; const sbagliate = [];
  const c = apriFoglio('', 'pieno');
  const disegna = () => {
    if (i >= domande.length) {
      let nuove = 0;
      sbagliate.forEach(q => { if (!d.carte.some(x => x.d === q.d)) { d.carte.push({ d: q.d, r: q.giusta, scatola: 0, prossima: '' }); nuove++; } });
      salva('studio');
      c.innerHTML = '<h2>Quiz finito</h2><div class="punteggio">' + punti + '/' + domande.length + '</div>' +
        '<p style="text-align:center;color:var(--tenue)">' + (nuove ? nuove + (nuove === 1 ? ' domanda sbagliata è diventata una carta' : ' domande sbagliate sono diventate carte') + ' da ripassare.' : 'Nessun errore: bravissima!') + '</p>' +
        '<div class="azioni"><button class="btn pri" id="q-fine">Chiudi</button></div>';
      $('#q-fine', c).onclick = () => { chiudiFoglio(); renderStudio(); };
      Mascotte.reagisci(punti >= domande.length / 2 ? 'felice' : 'triste', 3000);
      return;
    }
    const q = domande[i];
    c.innerHTML = '<div class="progresso"><i style="width:' + Math.round(i / domande.length * 100) + '%"></i></div><p class="piccolo-testo">Domanda ' + (i + 1) + ' di ' + domande.length + '</p>' +
      '<div style="font-size:19px;font-weight:600;margin:8px 0 10px;overflow-wrap:anywhere">' + esc(q.d) + '</div>' +
      q.opz.map((o, k) => '<button class="opzione" data-k="' + k + '">' + esc(o.t) + '</button>').join('') +
      '<div class="azioni"><button class="btn piccolo" id="q-esci">Esci</button></div>';
    $('#q-esci', c).onclick = () => { chiudiFoglio(); renderStudio(); };
    $$('.opzione', c).forEach(b => {
      b.onclick = () => {
        const sc = q.opz[parseInt(b.dataset.k, 10)];
        $$('.opzione', c).forEach(x => { x.disabled = true; if (q.opz[parseInt(x.dataset.k, 10)].giusta) x.classList.add('giusta'); });
        if (sc.giusta) punti++; else { b.classList.add('sbagliata'); sbagliate.push(q); }
        c.insertAdjacentHTML('beforeend', '<button class="btn pri largo" id="q-avanti" style="margin-top:8px">' + (i + 1 < domande.length ? 'Avanti' : 'Vedi il risultato') + '</button>');
        $('#q-avanti', c).onclick = () => { i++; disegna(); };
      };
    });
  };
  disegna();
}

/* ======================= impostazioni ======================= */
let installEvt = null, statoChiave = '';
const b64u = s => btoa(Array.prototype.map.call(new TextEncoder().encode(s), b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); return new TextDecoder().decode(Uint8Array.from(b, ch => ch.charCodeAt(0))); };
function creaCodice() { return 'ORBIS1.' + b64u(JSON.stringify({ p: S.cfg.provider, k: S.cfg.key, m: S.cfg.model, n: S.cfg.nome })); }
function leggiCodice(testo) {
  let t = String(testo || '').trim();
  const h = t.indexOf('#setup='); if (h >= 0) t = t.slice(h + 7);
  const m = t.match(/ORBIS1\.([A-Za-z0-9_-]+)/); if (!m) return null;
  try { const j = JSON.parse(unb64u(m[1])); if (j && j.k && (j.p === 'groq' || j.p === 'gemini')) return j; } catch (e) { /* codice rovinato */ }
  return null;
}
function applicaCodice(testo) {
  const j = leggiCodice(testo);
  if (!j) { toast('Il codice non è valido: copialo di nuovo per intero.', 4200); return false; }
  S.cfg.provider = j.p; S.cfg.key = j.k; S.cfg.model = j.m || ''; if (j.n && !S.cfg.nome) S.cfg.nome = j.n;
  salva('cfg'); toast('Configurazione applicata: ora puoi parlare con Orbis.', 4200); return true;
}
function applicaTinta() { document.documentElement.style.setProperty('--tinta', S.cfg.tinta || '#ffffff'); }

function renderImpostazioni() {
  const v = $('#v-impostazioni');
  const voci = vociItaliane();
  const gr = S.cfg.provider === 'groq';
  let h = '<div class="testata"><h1 class="titolo-vista">Impostazioni</h1></div><div class="scorri">';
  if (modoAccount) {
    const a = auth() || {};
    h += '<div class="card"><h3>Il tuo account</h3><p style="color:var(--testo)">' + esc(a.email || '') + ' <span class="badge">' + (a.piano === 'plus' ? 'Plus' : 'Base') + '</span></p>' +
      '<p>Messaggi di oggi: ' + (a.usati || 0) + ' su ' + (a.limite || '?') + '.</p>' +
      (a.piano === 'plus' ? '' : '<p>Il piano Plus aggiunge lo studio con IA, i riassunti e più messaggi al giorno.</p>') +
      '<button class="btn largo" data-az="esci">Esci da questo telefono</button></div>';
  } else {
    h += '<div class="card"><h3>Intelligenza artificiale</h3>' +
    '<div class="campo"><label>Servizio</label><select data-cfg="provider"><option value="groq"' + (gr ? ' selected' : '') + '>Groq (consigliato, gratuito)</option><option value="gemini"' + (gr ? '' : ' selected') + '>Google Gemini (gratuito)</option></select></div>' +
    '<div class="campo"><label>Chiave</label><div class="riga"><input data-cfg="key" id="in-chiave" type="password" value="' + esc(S.cfg.key) + '" placeholder="' + (gr ? 'gsk_…' : 'AIza…') + '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">' +
    '<button class="btn piccolo fisso" data-az="mostra-chiave">Mostra</button></div></div>' +
    '<div class="campo"><label>Modello (si sceglie da solo)</label><input data-cfg="model" value="' + esc(S.cfg.model) + '" placeholder="automatico" autocapitalize="off" autocorrect="off"></div>' +
    '<button class="btn largo" data-az="verifica-chiave">Verifica la chiave</button><p id="stato-chiave" class="' + (statoChiave.charAt(0) === '✓' ? 'stato-ok' : 'stato-err') + '">' + esc(statoChiave) + '</p>' +
    '<p>' + (gr ? 'Chiave gratuita senza carta: <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a> → accedi → «Create API Key». Groq non usa le tue conversazioni per addestrare i modelli.'
      : 'Chiave gratuita: <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>. Nel piano gratuito Google può usare i contenuti per migliorare i suoi prodotti: meglio Groq per cose personali.') + '</p></div>';
  }
  h += '<div class="card"><h3>Su di te</h3><div class="campo"><label>Come ti chiamo?</label><input data-cfg="nome" value="' + esc(S.cfg.nome) + '" placeholder="Il tuo nome" maxlength="40"></div></div>';
  h += '<div class="card"><h3>Voce</h3><div class="riga"><label for="in-parla">Leggi le risposte ad alta voce</label><input id="in-parla" type="checkbox" class="fisso" data-cfg="parla"' + (S.cfg.parla ? ' checked' : '') + '></div>' +
    (voci.length ? '<div class="campo"><label>Voce</label><select data-cfg="voce"><option value="">Automatica</option>' + voci.map(x => '<option value="' + esc(x.name) + '"' + (x.name === S.cfg.voce ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></div>' : '') +
    '<div class="campo"><label>Velocità</label><input data-cfg="velocita" type="range" min="0.7" max="1.4" step="0.05" value="' + (S.cfg.velocita || 1) + '"></div>' +
    '<button class="btn largo" data-az="prova-voce">Prova la voce</button>' +
    '<p>Per parlare a Orbis tocca il microfono nella chat. Se non funziona, usa il microfono della tastiera del telefono.</p></div>';
  h += '<div class="card"><h3>Mascotte</h3><div class="riga"><label>Colore</label><input data-cfg="tinta" type="color" value="' + esc(S.cfg.tinta || '#ffffff') + '" style="width:90px" class="fisso"><button class="btn piccolo fisso" data-az="tinta-bianca">Bianco</button></div>' +
    '<div class="azioni"><button class="btn piccolo" data-az="test-masc" data-s="saluta">Saluta</button><button class="btn piccolo" data-az="test-masc" data-s="felice">Felice</button><button class="btn piccolo" data-az="test-masc" data-s="triste">Triste</button><button class="btn piccolo" data-az="test-masc" data-s="sorpreso">Sorpresa</button><button class="btn piccolo" data-az="test-masc" data-s="coccole">Coccole</button></div>' +
    '<p>Nella chat tocca la mascotte, o passaci il dito sopra, per accarezzarla. Vedrai la prova nella scheda Chat.</p></div>';
  h += '<div class="card"><h3>Avvisi</h3><p>Orbis ti avvisa degli impegni mentre è aperta. Per gli avvisi ad app chiusa, aggiungi gli impegni al Calendario del telefono.</p>' +
    ('Notification' in window ? '<button class="btn largo" data-az="notifiche">Attiva le notifiche (' + (Notification.permission === 'granted' ? 'attive' : Notification.permission === 'denied' ? 'bloccate' : 'da attivare') + ')</button>' : '<p>Questo browser non supporta le notifiche.</p>') + '</div>';
  if (!modoAccount) {
    h += '<div class="card"><h3>Codice di configurazione</h3><p>Per usare Orbis su un altro telefono senza ricopiare la chiave: crea un codice e incollalo nell’altra app.</p>' +
    '<button class="btn largo" data-az="crea-codice">Crea il codice</button><div id="zona-codice"></div>' +
    '<div class="campo"><label>Hai ricevuto un codice?</label><input id="in-codice" placeholder="Incolla qui il codice ORBIS1.…" autocapitalize="off" autocorrect="off"></div><button class="btn largo" data-az="applica-codice">Applica il codice</button></div>';
  }
  h += '<div class="card"><h3>Versione</h3><p>Orbis versione ' + VERSIONE + '. I tuoi dati non vengono toccati dagli aggiornamenti.</p><button class="btn largo" data-az="cerca-agg">Cerca aggiornamenti</button></div>';
  h += '<div class="card"><h3>I tuoi dati</h3><p>Tutto resta su questo telefono. Fai ogni tanto un backup: se cancelli i dati del browser, li perdi.</p>' +
    '<div class="azioni"><button class="btn" data-az="esporta-backup">Esporta backup</button><button class="btn" data-az="importa-backup">Importa backup</button></div>' +
    '<input id="file-backup" type="file" accept=".json,application/json" hidden>' +
    '<div class="azioni"><button class="btn pericolo largo" data-az="cancella-tutto">Cancella tutti i dati</button></div></div>';
  h += '<div class="card"><h3>Installazione</h3>' + (standalone() ? '<p class="stato-ok">✓ Orbis è installata su questo telefono.</p>' :
    (installEvt ? '<button class="btn pri largo" data-az="installa">Installa Orbis</button>' :
      (ios ? '<p>Su iPhone: apri questa pagina in <b>Safari</b>, tocca <b>Condividi</b> (il quadrato con la freccia) → <b>Aggiungi alla schermata Home</b>.</p>' : '<p>Dal menu del browser (⋮) scegli <b>Installa app</b> o <b>Aggiungi a schermata Home</b>.</p>'))) +
    '<p class="piccolo-testo">Orbis Mobile · versione 1.0</p></div></div>';
  v.innerHTML = h;
}

/* ======================= azioni (click) ======================= */
const AZ = {
  vista: el => mostraVista(el.dataset.vista),
  'chiudi-foglio': () => chiudiFoglio(),
  'chiudi-avviso': () => { $('#avviso').hidden = true; },
  'nuova-chat': () => { if (!S.chat.length || confirm('Iniziare una nuova chat? Quella attuale verrà cancellata.')) { S.chat = []; salva('chat'); fermaVoce(); renderChat(); } },
  mic: () => microfono(),
  coccola: () => Mascotte.accarezza(),
  sugg: el => { const c = $('#campo'); if (el.dataset.invia === '1') inviaMessaggio(el.dataset.t); else { c.value = el.dataset.t; cresci(); c.focus(); } },
  vai: el => mostraVista(el.dataset.vista),
  'applica-codice-iniziale': () => { if (applicaCodice($('#cod-iniziale').value)) renderChat(); },
  giorno: el => { agGiorno = el.dataset.d; renderAgenda(); },
  sett: el => { agGiorno = ymd(aggiungiGiorni(daYmd(agGiorno), parseInt(el.dataset.n, 10))); renderAgenda(); },
  oggi: () => { agGiorno = ymd(new Date()); renderAgenda(); },
  'nuovo-evento': () => foglioEvento(null),
  evento: el => foglioEvento(el.dataset.id),
  'esporta-cal': () => { if (!S.eventi.length) { toast('Non hai ancora impegni da esportare.'); return; } consegnaFile('Agenda Orbis.ics', 'text/calendar', creaIcs(S.eventi)); },
  'nuovo-appunto': () => foglioAppunto(null),
  appunto: el => foglioAppunto(el.dataset.id),
  'nuovo-mazzo': () => foglioNuovoMazzo('', ''),
  mazzo: el => foglioMazzo(el.dataset.id),
  'mostra-chiave': el => { const i = $('#in-chiave'); const nascosta = i.type === 'password'; i.type = nascosta ? 'text' : 'password'; el.textContent = nascosta ? 'Nascondi' : 'Mostra'; },
  'verifica-chiave': async el => {
    const st = $('#stato-chiave');
    if (!S.cfg.key) { statoChiave = 'Inserisci prima la chiave.'; st.className = 'stato-err'; st.textContent = statoChiave; return; }
    el.disabled = true; st.className = ''; st.textContent = 'Controllo…';
    try { S.cfg.model = ''; const m = await scegliModello(); await chiediIA([{ role: 'user', content: 'Rispondi solo: ok' }], 'Rispondi brevissimo.', { max: 20 }); statoChiave = '✓ Tutto a posto. Modello: ' + m; }
    catch (e) { statoChiave = e.message; }
    if (vistaCorr === 'impostazioni') renderImpostazioni();
  },
  'prova-voce': () => { sbloccaVoce(); Mascotte.reagisci('saluta', 3500); parla('Ciao' + (S.cfg.nome ? ' ' + S.cfg.nome : '') + '! Questa è la mia voce. Ti piace?'); },
  'tinta-bianca': () => { S.cfg.tinta = '#ffffff'; salva('cfg'); applicaTinta(); renderImpostazioni(); },
  'test-masc': el => { mostraVista('chat'); setTimeout(() => Mascotte.reagisci(el.dataset.s, 4000), 150); },
  notifiche: async () => { try { await Notification.requestPermission(); } catch (e) { /* niente */ } renderImpostazioni(); },
  installa: async () => { if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (e) { /* niente */ } installEvt = null; renderImpostazioni(); } },
  'crea-codice': () => {
    if (!S.cfg.key) { toast('Inserisci prima la chiave.'); return; }
    const cod = creaCodice();
    $('#zona-codice').innerHTML = '<p class="piccolo-testo">Chi ha questo codice può usare la tua chiave: mandalo solo a chi ti fidi.</p><div class="codice">' + esc(cod) + '</div>' +
      '<div class="azioni"><button class="btn" data-az="copia-codice">Copia</button><button class="btn" data-az="condividi-codice">Condividi</button></div>';
  },
  'copia-codice': async () => { const t = $('#zona-codice .codice').textContent; toast((await copia(t)) ? 'Codice copiato.' : 'Non riesco a copiare: selezionalo a mano.'); },
  'condividi-codice': async () => { const t = $('#zona-codice .codice').textContent; try { if (navigator.share) await navigator.share({ text: t }); else toast((await copia(t)) ? 'Codice copiato.' : 'Selezionalo e copialo a mano.'); } catch (e) { /* annullato */ } },
  'applica-codice': () => { if (applicaCodice($('#in-codice').value)) renderImpostazioni(); },
  'esporta-backup': () => {
    const cfg = Object.assign({}, S.cfg); delete cfg.key;
    consegnaFile('Backup Orbis.json', 'application/json', JSON.stringify({ app: 'orbis-mobile', versione: 1, cfg, eventi: S.eventi, appunti: S.appunti, studio: S.studio }, null, 1));
  },
  'importa-backup': () => $('#file-backup').click(),
  'scarica-file': el => {
    const x = S.chat[parseInt(el.dataset.m, 10)], a = x && x.az && x.az[parseInt(el.dataset.k, 10)];
    const f = a && a.file && window.OrbisFile.crea(a.file);
    if (!f) { toast('Non riesco a ricreare il file.'); return; }
    consegnaFile(f.nome, f.mime, f.dati, ios ? 'Scegli “Salva su File” o apri con l’app.' : 'File scaricato: lo trovi in Download.');
  },
  'nuovo-evento-chat': () => { mostraVista('agenda'); foglioEvento(null); },
  'nuovo-appunto-chat': () => { mostraVista('appunti'); foglioAppunto(null); },
  'aggiorna-ora': () => { applicaAggiornamento(); },
  'cerca-agg': async el => {
    el.disabled = true; el.textContent = 'Controllo…';
    const v = await cercaAggiornamento(true);
    el.disabled = false; el.textContent = 'Cerca aggiornamenti';
    toast(v ? 'Trovata la versione ' + v + '. Tocca “Aggiorna” in alto.' : 'Hai già l’ultima versione.', 3500);
  },
  'acc-modo': el => { impostaModoAcc(el.dataset.m); $('#acc-errore').textContent = ''; },
  esci: async () => {
    if (!confirm('Uscire da questo telefono? Per rientrare serviranno email e password.')) return;
    if (AUTH && AUTH.token) { try { await server('esci', { token: AUTH.token }); } catch (e) { /* offline: il posto si libera da solo al prossimo accesso riuscito */ } }
    if (confirm('Vuoi anche cancellare da questo telefono agenda, appunti, studio e chat? (Se è il telefono di qualcun altro, conviene di sì.)')) { Arch.cancella(); S.eventi = []; S.appunti = []; S.studio = []; S.chat = []; S.cfg = Object.assign({}, S.cfg, { nome: '' }); }
    AUTH = null; Arch.scrivi('auth', null); mostraAccesso('Sei uscito. Accedi di nuovo quando vuoi.');
  },
  'cancella-tutto': () => {
    if (!confirm('Cancellare TUTTI i dati di Orbis da questo telefono (agenda, appunti, studio, chat e chiave)?')) return;
    if (!confirm('Sei sicura? Non si può annullare.')) return;
    Arch.cancella(); Arch.scrivi('auth', null); location.reload();
  }
};
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-az]'); if (!el) return;
  const f = AZ[el.dataset.az];
  if (f) { ev.preventDefault(); f(el, ev); }
});
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.id === 'file-backup' && el.files && el.files[0]) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(r.result);
        if (j.app !== 'orbis-mobile') throw new Error('x');
        if (!confirm('Importare il backup? I dati attuali di agenda, appunti e studio saranno sostituiti.')) return;
        if (Array.isArray(j.eventi)) S.eventi = j.eventi; if (Array.isArray(j.appunti)) S.appunti = j.appunti; if (Array.isArray(j.studio)) S.studio = j.studio;
        if (j.cfg) { const k = S.cfg.key; S.cfg = Object.assign(S.cfg, j.cfg, { key: k }); salva('cfg'); }
        ['eventi', 'appunti', 'studio'].forEach(salva); applicaTinta(); toast('Backup importato.'); renderImpostazioni();
      } catch (e) { toast('Questo file non è un backup di Orbis.', 4000); }
    };
    r.readAsText(el.files[0]); el.value = ''; return;
  }
  const k = el.dataset && el.dataset.cfg; if (!k) return;
  let val = el.type === 'checkbox' ? el.checked : el.value;
  if (k === 'velocita') val = parseFloat(val);
  if (k === 'key' || k === 'nome' || k === 'model') val = String(val).trim();
  S.cfg[k] = val;
  if (k === 'provider') { S.cfg.model = ''; statoChiave = ''; }
  salva('cfg');
  if (k === 'tinta') applicaTinta();
  if (k === 'provider') renderImpostazioni();
  if (k === 'key') { S.cfg.model = ''; salva('cfg'); }
});
document.addEventListener('input', ev => {
  const el = ev.target;
  if (el.dataset && el.dataset.cfg === 'tinta') { S.cfg.tinta = el.value; applicaTinta(); }
});

/* ======================= avvio ======================= */
function ajusta() {
  const vv = window.visualViewport;
  const h = (vv && vv.height) || window.innerHeight;
  document.documentElement.style.setProperty('--h', Math.round(h) + 'px');
  $('#app').style.transform = vv && vv.offsetTop ? 'translateY(' + Math.round(vv.offsetTop) + 'px)' : '';
}
function avvia() {
  ajusta();
  if (window.visualViewport) { visualViewport.addEventListener('resize', ajusta); visualViewport.addEventListener('scroll', ajusta); }
  window.addEventListener('resize', ajusta);
  applicaTinta();

  const campo = $('#campo');
  campo.addEventListener('input', cresci);
  campo.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.shiftKey && !tocco()) { ev.preventDefault(); inviaMessaggio(campo.value); } });
  $('#compositore').addEventListener('submit', ev => { ev.preventDefault(); inviaMessaggio(campo.value); });

  document.addEventListener('focusin', ev => {
    const t = ev.target;
    if (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && /^(text|search|password|email|url|)$/.test(t.type))) document.body.classList.add('tastiera');
  });
  document.addEventListener('focusout', () => setTimeout(() => {
    const a = document.activeElement;
    if (!a || !(a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|search|password|email|url|)$/.test(a.type)))) document.body.classList.remove('tastiera');
  }, 60));

  const box = $('#mascotte-box');
  box.addEventListener('pointermove', ev => Mascotte.muovi(ev.clientX, ev.clientY));
  box.addEventListener('pointerleave', () => Mascotte.fuori());
  document.addEventListener('pointermove', ev => Mascotte.segui(ev.clientX, ev.clientY), { passive: true });
  if (haVoce) { try { speechSynthesis.onvoiceschanged = () => { if (vistaCorr === 'impostazioni' && !sheetAperto) renderImpostazioni(); }; } catch (e) { /* niente */ } }

  window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); installEvt = ev; if (vistaCorr === 'impostazioni') renderImpostazioni(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) fermaVoce(); else { controllaAvvisi(); cercaAggiornamento(false); if (modoAccount && !bloccata) verificaSessione(); } });

  // codice di configurazione nel link (#setup=…)
  if (location.hash.indexOf('#setup=') === 0) {
    const j = leggiCodice(location.hash);
    history.replaceState(null, '', location.pathname + location.search);
    if (j && confirm('Applicare la configurazione ricevuta (chiave dell’IA)?')) applicaCodice('ORBIS1.' + b64u(JSON.stringify(j)));
  }

  $('#acc-form').addEventListener('submit', inviaAccesso);
  mostraVista('chat');
  if (modoAccount) iniziaAccount();
  setTimeout(() => cercaAggiornamento(false), 2500);
  setTimeout(() => Mascotte.reagisci('saluta', 3800), 700);
  setInterval(controllaAvvisi, 20000); controllaAvvisi();
  (function curiosa() {
    setTimeout(() => {
      if (!document.hidden && vistaCorr === 'chat' && !sheetAperto && !occupato && Mascotte.stato() === 'idle') Mascotte.reagisci(['felice', 'saluta', 'sorpreso'][Math.floor(Math.random() * 3)], 3200);
      curiosa();
    }, 28000 + Math.random() * 22000);
  })();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => { /* senza funzionamento offline */ });
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', avvia); else avvia();

// per le prove automatiche
window.__orbis = { S, creaIcs, estraiAzioni, eseguiAzione, migliore, leggiCodice, creaCodice, md, ricorre };
})();
