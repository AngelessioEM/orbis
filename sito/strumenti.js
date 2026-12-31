/* Orbis Mobile: strumenti del Menu (calcolo, tempo, testo, casa, IA...).
   Ogni strumento disegna dentro "box" e, se usa sensori o timer, restituisce una funzione che li spegne. */
window.OrbisStrumenti = ctx => {
'use strict';
const { $, $$, esc, pad, ymd, daYmd, aggiungiGiorni, fmtData, nuovoId, Arch, S, salva, toast, copia, suono, tieniSveglio, ios } = ctx;

/* ---------- numeri ---------- */
const num = v => { const t = String(v == null ? '' : v).trim().replace(/\s/g, ''); if (!t) return NaN; return Number(t.indexOf(',') >= 0 ? t.replace(/\./g, '').replace(',', '.') : t); };
const fmt = (x, d) => { if (!isFinite(x)) return '—'; const a = Math.abs(x); if (a && (a >= 1e15 || a < 1e-6)) return x.toExponential(6).replace('.', ','); return x.toLocaleString('it-IT', { maximumFractionDigits: d == null ? 8 : d }); };
const euro = x => x.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

/* calcolatrice: legge l'espressione da sola, senza eval */
function calcola(txt, gradi) {
  const s = String(txt).replace(/\s/g, '').replace(/\./g, '').replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'p');
  let i = 0;
  const err = () => { throw new Error('sintassi'); };
  const R = gradi === false ? 1 : Math.PI / 180;
  const pulito = x => (Math.abs(x) < 1e-15 ? 0 : x);
  const F = { sin: x => pulito(Math.sin(x * R)), cos: x => pulito(Math.cos(x * R)), tan: x => (Math.abs(Math.cos(x * R)) < 1e-15 ? NaN : pulito(Math.tan(x * R))), ln: Math.log, log: Math.log10, '√': Math.sqrt };
  function somma() { let a = prod(); while (s[i] === '+' || s[i] === '-') { const o = s[i++], t = i; const b = prod(); let v = b; if (s[i - 1] === '%' && percento === t) v = a * b; a = o === '+' ? a + v : a - v; } return a; }
  let percento = -1;
  function prod() {
    const t0 = i; let a = unario(), fattori = 1;
    for (;;) {
      if (s[i] === '*') { i++; a *= unario(); fattori++; } else if (s[i] === '/') { i++; a /= unario(); fattori++; }
      else if (i < s.length && /[(p√a-z]/.test(s[i])) { a *= unario(); fattori++; } else break;
    }
    percento = fattori === 1 && s[i - 1] === '%' ? t0 : -1; // 200+10% = 220
    return a;
  }
  function unario() { if (s[i] === '-') { i++; return -unario(); } if (s[i] === '+') { i++; return unario(); } return pot(); }
  function pot() { const a = post(); if (s[i] === '^') { i++; return Math.pow(a, unario()); } return a; }
  function post() { let a = primo(); for (;;) { if (s[i] === '%') { i++; a /= 100; } else if (s[i] === '!') { i++; if (a < 0 || a > 170 || a % 1) return NaN; let f = 1; for (let k = 2; k <= a; k++) f *= k; a = f; } else return a; } }
  function primo() {
    if (s[i] === '(') { i++; const v = somma(); if (s[i] === ')') i++; else if (i < s.length) err(); return v; }
    if (s[i] === 'p') { i++; return Math.PI; }
    const f = s.slice(i).match(/^(sin|cos|tan|log|ln|√)/); if (f) { i += f[0].length; return F[f[0]](s[i] === '(' ? primo() : post()); }
    if (s[i] === 'e') { i++; return Math.E; }
    const n = s.slice(i).match(/^\d*\.?\d+|^\d+\.?/); if (!n) err();
    i += n[0].length; return Number(n[0]);
  }
  if (!s) return NaN;
  const v = somma(); if (i < s.length) err();
  return Number(v.toPrecision(13));
}

function aRomano(n) { n = Math.floor(n); if (!(n >= 1 && n <= 3999)) return ''; const T = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let r = ''; T.forEach(([v, s]) => { while (n >= v) { r += s; n -= v; } }); return r; }
function daRomano(t) { t = String(t).toUpperCase().trim(); const V = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }; let n = 0; for (let i = 0; i < t.length; i++) { const a = V[t[i]], b = V[t[i + 1]] || 0; if (!a) return NaN; n += a < b ? -a : a; } return aRomano(n) === t ? n : NaN; }
function inParole(x) {
  const U = ['', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'];
  const D = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];
  const sotto100 = n => { if (n < 20) return U[n]; const u = n % 10, d = D[Math.floor(n / 10)]; return (u === 1 || u === 8 ? d.slice(0, -1) : d) + U[u]; };
  const sotto1000 = n => { const c = Math.floor(n / 100), r = n % 100; if (!c) return sotto100(r); const b = (c > 1 ? U[c] : '') + 'cento'; return (r === 8 || (r >= 80 && r < 90) ? b.slice(0, -1) : b) + sotto100(r); };
  const acc = t => (/.tre$/.test(t) ? t.slice(0, -1) + 'é' : t);
  if (x === 0) return 'zero';
  if (x < 0) return 'meno ' + inParole(-x);
  const p = [], mld = Math.floor(x / 1e9), mln = Math.floor(x % 1e9 / 1e6), mila = Math.floor(x % 1e6 / 1000), r = x % 1000;
  if (mld) p.push(mld === 1 ? 'un miliardo' : acc(sotto1000(mld)).replace(/uno$/, 'uno') + ' miliardi');
  if (mln) p.push(mln === 1 ? 'un milione' : acc(sotto1000(mln)) + ' milioni');
  const coda = (mila ? (mila === 1 ? 'mille' : sotto1000(mila) + 'mila') : '') + sotto1000(r);
  if (coda) p.push(acc(coda));
  return p.join(' ');
}
const MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', '/': '-..-.', '@': '.--.-.', '-': '-....-', ':': '---...', "'": '.----.' };
const aMorse = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’]/g, "'").toUpperCase().trim().split(/\s+/).map(p => p.split('').map(c => MORSE[c] || '').filter(Boolean).join(' ')).filter(Boolean).join(' / ');
const daMorse = t => { const I = {}; Object.keys(MORSE).forEach(k => { I[MORSE[k]] = k; }); return t.replace(/[•·]/g, '.').replace(/[–—−_]/g, '-').trim().split(/\s*\/\s*/).map(p => p.trim().split(/\s+/).map(c => I[c] || (c ? '?' : '')).join('')).join(' '); };

const UNITA = {
  Lunghezza: { mm: ['Millimetri', 0.001], cm: ['Centimetri', 0.01], m: ['Metri', 1], km: ['Chilometri', 1000], in: ['Pollici', 0.0254], ft: ['Piedi', 0.3048], yd: ['Iarde', 0.9144], mi: ['Miglia', 1609.344], nmi: ['Miglia nautiche', 1852] },
  Peso: { mg: ['Milligrammi', 1e-6], g: ['Grammi', 0.001], hg: ['Etti', 0.1], kg: ['Chilogrammi', 1], q: ['Quintali', 100], t: ['Tonnellate', 1000], oz: ['Once', 0.028349523125], lb: ['Libbre', 0.45359237] },
  Volume: { ml: ['Millilitri', 0.001], cl: ['Centilitri', 0.01], l: ['Litri', 1], m3: ['Metri cubi', 1000], tsp: ['Cucchiaini (5 ml)', 0.005], tbsp: ['Cucchiai (15 ml)', 0.015], cup: ['Tazze USA', 0.2365882365], gal: ['Galloni USA', 3.785411784] },
  Temperatura: { c: ['Celsius'], f: ['Fahrenheit'], k: ['Kelvin'] },
  Area: { cm2: ['Centimetri quadrati', 1e-4], m2: ['Metri quadrati', 1], ha: ['Ettari', 1e4], km2: ['Chilometri quadrati', 1e6], ft2: ['Piedi quadrati', 0.09290304], ac: ['Acri', 4046.8564224] },
  Velocità: { kmh: ['km/h', 1 / 3.6], ms: ['m/s', 1], mph: ['Miglia/h', 0.44704], kn: ['Nodi', 1852 / 3600] },
  Tempo: { s: ['Secondi', 1], min: ['Minuti', 60], h: ['Ore', 3600], g: ['Giorni', 86400], sett: ['Settimane', 604800], anno: ['Anni (365 giorni)', 31536000] },
  Dati: { b: ['Byte', 1], kb: ['Kilobyte', 1e3], mb: ['Megabyte', 1e6], gb: ['Gigabyte', 1e9], tb: ['Terabyte', 1e12], mib: ['Mebibyte (MiB)', 1048576], gib: ['Gibibyte (GiB)', 1073741824] },
  Energia: { j: ['Joule', 1], kj: ['Kilojoule', 1000], cal: ['Calorie', 4.184], kcal: ['Kilocalorie', 4184], wh: ['Wattora', 3600], kwh: ['Kilowattora', 3.6e6] },
  Pressione: { pa: ['Pascal', 1], hpa: ['Ettopascal', 100], bar: ['Bar', 1e5], atm: ['Atmosfere', 101325], psi: ['PSI', 6894.757293168], mmhg: ['mmHg', 133.322387415] }
};
function converti(cat, x, da, a) {
  if (cat === 'Temperatura') { const c = da === 'c' ? x : da === 'f' ? (x - 32) * 5 / 9 : x - 273.15; return Number((a === 'c' ? c : a === 'f' ? c * 9 / 5 + 32 : c + 273.15).toPrecision(12)); }
  return Number((x * UNITA[cat][da][1] / UNITA[cat][a][1]).toPrecision(12));
}

/* ---------- mattoncini ---------- */
const campo = (et, html) => '<div class="campo"><label>' + et + '</label>' + html + '</div>';
const inp = (id, et, attr) => campo(et, '<input id="' + id + '" ' + (attr || '') + ' autocomplete="off">');
const inn = (id, et, val, ph) => inp(id, et, 'inputmode="decimal" value="' + esc(val == null ? '' : val) + '" placeholder="' + (ph || '') + '"');
const sel = (id, et, l, v) => campo(et, '<select id="' + id + '">' + l.map(x => '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(v) ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select>');
const ris = id => '<div class="ris" id="' + id + '">—</div>';
const btn = (id, t, c) => '<button type="button" class="btn ' + (c || '') + '" id="' + id + '">' + t + '</button>';
const card = (h, t) => '<div class="card">' + (t ? '<h3>' + t + '</h3>' : '') + h + '</div>';
const vivo = (box, f) => { box.addEventListener('input', f); box.addEventListener('change', f); f(); };
const tap = (box, id, f) => { $('#' + id, box).onclick = f; };
const mostra = (box, id, t) => { $('#' + id, box).innerHTML = t; };
const copiaBtn = async t => toast((await copia(t)) ? 'Copiato.' : 'Non riesco a copiare.');

let ac = null;
function bip(freq, dur, quando, vol) {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const t = quando || ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = freq; g.gain.setValueAtTime(vol || 0.25, t); g.gain.setTargetAtTime(0, t + dur, 0.006); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.05); return o; } catch (e) { return null; }
}
async function permessoSensori() {
  try { const D = window.DeviceOrientationEvent; if (D && D.requestPermission) return (await D.requestPermission()) === 'granted'; return !!D; } catch (e) { return false; }
}
const hms = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600); return (h ? h + ':' + pad(Math.floor(s % 3600 / 60)) : pad(Math.floor(s / 60))) + ':' + pad(s % 60); };
const casuale = n => { const lim = Math.floor(4294967296 / n) * n, b = new Uint32Array(1); do { crypto.getRandomValues(b); } while (b[0] >= lim); return b[0] % n; };

/* ---------- strumenti ---------- */
const T = {};

T.calcolatrice = box => {
  const K = ['C', '⌫', '(', ')', 'sin', '7', '8', '9', '÷', 'cos', '4', '5', '6', '×', 'tan', '1', '2', '3', '−', '√', '0', ',', '%', '+', '^', 'π', 'ln', 'log', '!', '='];
  box.innerHTML = '<div class="calc-d"><div id="ca-e"></div><div id="ca-r"></div></div><div class="segmenti sm"><button id="ca-g" class="attiva">Gradi</button><button id="ca-rad">Radianti</button></div><div class="calc-k">' + K.map(k => '<button type="button" data-k="' + k + '" class="' + (/[÷×−+=]/.test(k) ? 'op' : /[0-9,]/.test(k) ? '' : 'fn') + '">' + k + '</button>').join('') + '</div><div id="ca-s"></div>';
  let e = '', fatto = false, gradi = true; const st = [];
  const prova = () => { try { const v = calcola(e, gradi); return isNaN(v) ? null : v; } catch (x) { return null; } };
  const dis = () => { $('#ca-e', box).textContent = e || '0'; const v = prova(); $('#ca-r', box).textContent = v == null || fatto ? '' : '= ' + fmt(v); };
  const modo = g => { gradi = g; $('#ca-g', box).classList.toggle('attiva', g); $('#ca-rad', box).classList.toggle('attiva', !g); dis(); };
  tap(box, 'ca-g', () => modo(true)); tap(box, 'ca-rad', () => modo(false));
  $('.calc-k', box).onclick = ev => {
    const k = ev.target.dataset.k; if (!k) return;
    if (k === 'C') { e = ''; fatto = false; } else if (k === '⌫') { e = e.replace(/(sin\(|cos\(|tan\(|log\(|ln\(|√\(|.)$/, ''); fatto = false; }
    else if (k === '=') { const v = prova(); if (v == null) { toast('Espressione non valida.'); return; } const r = isFinite(v) ? fmt(v, 10) : '—'; st.unshift(e + ' = ' + r); $('#ca-s', box).innerHTML = st.slice(0, 5).map(x => '<div class="sub">' + esc(x) + '</div>').join(''); e = isFinite(v) && Math.abs(v) < 1e15 && (!v || Math.abs(v) >= 1e-6) ? r.replace(/\./g, '').replace('-', '−') : ''; fatto = true; dis(); return; }
    else { if (fatto && /[0-9,πsctl√(]/.test(k[0])) e = ''; fatto = false; e += /^(sin|cos|tan|ln|log|√)$/.test(k) ? k + '(' : k; }
    dis();
  };
  dis();
};
T.convertitore = box => {
  const cat = Arch.leggi('st-conv', 'Lunghezza');
  const dis = c => {
    const u = Object.keys(UNITA[c]).map(k => [k, UNITA[c][k][0]]), pre = { Lunghezza: ['km', 'mi'], Peso: ['kg', 'lb'], Volume: ['l', 'gal'], Area: ['m2', 'ft2'] }[c] || [u[0][0], u[1][0]];
    box.innerHTML = card(sel('cv-c', 'Categoria', Object.keys(UNITA).map(k => [k, k]), c) + inn('cv-x', 'Valore', '1') + '<div class="due">' + sel('cv-a', 'Da', u, pre[0]) + sel('cv-b', 'A', u, pre[1]) + '</div>' + ris('cv-r') + btn('cv-s', '⇄ Scambia', 'largo')) + '<div class="card" id="cv-t"></div>';
    $('#cv-c', box).onchange = ev => { Arch.scrivi('st-conv', ev.target.value); dis(ev.target.value); };
    const agg = () => { const x = num($('#cv-x', box).value), a = $('#cv-a', box).value, b = $('#cv-b', box).value; mostra(box, 'cv-r', isNaN(x) ? '—' : fmt(x) + ' ' + UNITA[c][a][0].toLowerCase() + ' = <b>' + fmt(converti(c, x, a, b)) + '</b> ' + UNITA[c][b][0].toLowerCase()); mostra(box, 'cv-t', isNaN(x) ? '' : u.filter(k => k[0] !== a).map(k => '<div class="riga-kv"><span>' + k[1] + '</span><b>' + fmt(converti(c, x, a, k[0]), 6) + '</b></div>').join('')); };
    ['cv-x', 'cv-a', 'cv-b'].forEach(i => { $('#' + i, box).oninput = agg; });
    tap(box, 'cv-s', () => { const a = $('#cv-a', box), b = $('#cv-b', box), t = a.value; a.value = b.value; b.value = t; agg(); }); agg();
  };
  dis(UNITA[cat] ? cat : 'Lunghezza');
};
T.percentuali = box => {
  box.innerHTML = card('<div class="due">' + inn('pc-a', 'Quanto è il … %', '20') + inn('pc-b', 'di', '150') + '</div>' + ris('pc-1')) + card('<div class="due">' + inn('pc-c', 'Il numero', '30') + inn('pc-d', 'su un totale di', '120') + '</div>' + ris('pc-2')) +
    card('<div class="due">' + inn('pc-e', 'Prezzo', '80') + inn('pc-f', 'Sconto %', '25') + '</div>' + ris('pc-3'), 'Sconto') + card('<div class="due">' + inn('pc-g', 'Da', '50') + inn('pc-h', 'a', '65') + '</div>' + ris('pc-4'), 'Variazione');
  const v = i => num($('#' + i, box).value);
  vivo(box, () => { mostra(box, 'pc-1', '<b>' + fmt(v('pc-a') * v('pc-b') / 100, 4) + '</b>'); mostra(box, 'pc-2', 'è il <b>' + fmt(v('pc-c') / v('pc-d') * 100, 2) + '%</b>'); const s = v('pc-e') * v('pc-f') / 100; mostra(box, 'pc-3', isNaN(s) ? '—' : 'Paghi <b>' + euro(v('pc-e') - s) + '</b> (risparmi ' + euro(s) + ')'); const d = (v('pc-h') - v('pc-g')) / v('pc-g') * 100; mostra(box, 'pc-4', '<b>' + (d > 0 ? '+' : '') + fmt(d, 2) + '%</b>'); });
};
T.dividi = box => {
  box.innerHTML = card(inn('dv-t', 'Totale (€)', '', '48,50') + '<div class="due">' + inn('dv-p', 'Persone', '4') + inn('dv-m', 'Mancia %', '0') + '</div>' + ris('dv-r'));
  vivo(box, () => { const t = num($('#dv-t', box).value), p = Math.floor(num($('#dv-p', box).value)), m = num($('#dv-m', box).value) || 0; if (isNaN(t) || !(p > 0)) { mostra(box, 'dv-r', '—'); return; } const cent = Math.round(t * (100 + m)), b = Math.floor(cent / p), r = cent - b * p; mostra(box, 'dv-r', r ? '<b>' + r + '</b> ' + (r === 1 ? 'paga' : 'pagano') + ' ' + euro((b + 1) / 100) + ', gli altri <b>' + euro(b / 100) + '</b>' : 'A testa <b>' + euro(b / 100) + '</b>'); });
};
T.iva = box => {
  box.innerHTML = card(inn('iv-x', 'Importo (€)', '100') + sel('iv-a', 'Aliquota', [[22, '22%'], [10, '10%'], [5, '5%'], [4, '4%']], 22) + '<div id="iv-r"></div>');
  vivo(box, () => { const x = num($('#iv-x', box).value), a = Number($('#iv-a', box).value); if (isNaN(x)) { mostra(box, 'iv-r', ''); return; } const n = x / (1 + a / 100); mostra(box, 'iv-r', '<div class="etichetta">Se è senza IVA</div><div class="riga-kv"><span>IVA</span><b>' + euro(x * a / 100) + '</b></div><div class="riga-kv"><span>Totale</span><b>' + euro(x * (1 + a / 100)) + '</b></div><div class="etichetta">Se è già con IVA</div><div class="riga-kv"><span>Imponibile</span><b>' + euro(n) + '</b></div><div class="riga-kv"><span>IVA</span><b>' + euro(x - n) + '</b></div>'); });
};
T.proporzioni = box => {
  box.innerHTML = card('<p>a sta a b come c sta a x</p><div class="due">' + inn('pr-a', 'a', '3') + inn('pr-b', 'b', '12') + '</div>' + inn('pr-c', 'c', '5') + ris('pr-r'));
  vivo(box, () => { const [a, b, c] = ['pr-a', 'pr-b', 'pr-c'].map(i => num($('#' + i, box).value)); mostra(box, 'pr-r', 'x = <b>' + fmt(b * c / a, 6) + '</b>'); });
};
T.equazioni = box => {
  box.innerHTML = card('<p>a·x² + b·x + c = 0 (con a = 0 diventa di primo grado)</p>' + inn('eq-a', 'a', '1') + inn('eq-b', 'b', '-5') + inn('eq-c', 'c', '6') + ris('eq-r'));
  vivo(box, () => {
    const [a, b, c] = ['eq-a', 'eq-b', 'eq-c'].map(i => num($('#' + i, box).value)); let r;
    if ([a, b, c].some(isNaN)) r = '—';
    else if (!a) r = !b ? (c ? 'Impossibile' : 'Sempre vera') : 'x = <b>' + fmt(-c / b || 0, 6) + '</b>';
    else { const d = b * b - 4 * a * c, q = Math.sqrt(Math.abs(d)); r = 'Δ = ' + fmt(d, 6) + '<br>' + (d > 0 ? 'x₁ = <b>' + fmt((-b - q) / (2 * a) || 0, 6) + '</b><br>x₂ = <b>' + fmt((-b + q) / (2 * a) || 0, 6) + '</b>' : d === 0 ? 'x = <b>' + fmt(-b / (2 * a) || 0, 6) + '</b> (doppia)' : 'Nessuna soluzione reale.<br>Complesse: ' + fmt(-b / (2 * a) || 0, 4) + ' ± ' + fmt(q / Math.abs(2 * a), 4) + 'i') + '<br>Vertice: (' + fmt(-b / (2 * a) || 0, 4) + '; ' + fmt(-d / (4 * a) || 0, 4) + ')'; }
    mostra(box, 'eq-r', r);
  });
};
T.medie = box => {
  box.innerHTML = card(campo('Numeri (separati da spazio o a capo)', '<textarea id="me-t" rows="4" inputmode="text">7 8,5 6 9</textarea>') + '<div id="me-r"></div>');
  vivo(box, () => {
    const l = $('#me-t', box).value.split(/[\s;]+/).map(num).filter(x => !isNaN(x)), n = l.length; if (!n) { mostra(box, 'me-r', '—'); return; }
    const s = l.reduce((a, b) => a + b, 0), m = s / n, o = l.slice().sort((a, b) => a - b), med = n % 2 ? o[(n - 1) / 2] : (o[n / 2 - 1] + o[n / 2]) / 2, q = l.reduce((a, b) => a + (b - m) * (b - m), 0);
    mostra(box, 'me-r', [['Quanti', n], ['Somma', s], ['Media', m], ['Mediana', med], ['Minimo', o[0]], ['Massimo', o[n - 1]], ['Deviazione standard (popolazione)', Math.sqrt(q / n)]].concat(n > 1 ? [['Deviazione standard (campione)', Math.sqrt(q / (n - 1))]] : []).map(x => '<div class="riga-kv"><span>' + x[0] + '</span><b>' + fmt(x[1], 4) + '</b></div>').join(''));
  });
};
T.date = box => {
  const o = ymd(new Date());
  box.innerHTML = card('<div class="due">' + inp('dt-a', 'Dal', 'type="date" value="' + o + '"') + inp('dt-b', 'al', 'type="date" value="' + ymd(aggiungiGiorni(new Date(), 30)) + '"') + '</div>' + ris('dt-1'), 'Quanto manca') + card('<div class="due">' + inp('dt-c', 'Data', 'type="date" value="' + o + '"') + inp('dt-n', 'Giorni da aggiungere', 'type="number" value="90"') + '</div>' + ris('dt-2'), 'Aggiungi giorni') + card(inp('dt-e', 'Data di nascita', 'type="date" max="' + o + '"') + ris('dt-3'), 'Età');
  const g = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
  vivo(box, () => {
    const v = i => $('#' + i, box).value, a = v('dt-a'), b = v('dt-b');
    if (a && b) { const n = g(daYmd(a), daYmd(b)), m = Math.abs(n); let lav = 0; for (let i = 0, d = daYmd(n >= 0 ? a : b); i < Math.min(m, 20000); i++, d = aggiungiGiorni(d, 1)) if (d.getDay() % 6) lav++; mostra(box, 'dt-1', '<b>' + m + '</b> giorni · ' + Math.floor(m / 7) + ' settimane e ' + m % 7 + ' giorni<br>di cui ' + lav + ' dal lunedì al venerdì'); }
    if (v('dt-c')) { const d = aggiungiGiorni(daYmd(v('dt-c')), parseInt(v('dt-n'), 10) || 0); mostra(box, 'dt-2', '<b>' + fmtData(d) + ' ' + d.getFullYear() + '</b>'); }
    if (v('dt-e')) { const n = daYmd(v('dt-e')), t = new Date(); let an = t.getFullYear() - n.getFullYear(); let p = new Date(t.getFullYear(), n.getMonth(), n.getDate()); if (g(p, t) < 0) an--; else if (g(p, t) > 0) p = new Date(t.getFullYear() + 1, n.getMonth(), n.getDate()); mostra(box, 'dt-3', an < 0 ? '—' : '<b>' + an + '</b> anni · ' + fmt(g(n, t)) + ' giorni<br>' + (g(t, p) ? 'Compleanno tra ' + g(t, p) + ' giorni' : 'Buon compleanno! 🎂')); }
  });
};
T.romani = box => { box.innerHTML = card(inp('ro-a', 'Numero o numero romano', 'value="2026" autocapitalize="characters"') + ris('ro-r')); vivo(box, () => { const t = $('#ro-a', box).value.trim(), n = /^\d+$/.test(t); const r = n ? aRomano(Number(t)) : daRomano(t); mostra(box, 'ro-r', !t ? '—' : r ? '<b>' + r + '</b>' : n ? 'Da 1 a 3999' : 'Non è un numero romano valido'); }); };
T.parole = box => { box.innerHTML = card(inp('pa-a', 'Numero', 'inputmode="numeric" value="1983"') + ris('pa-r') + btn('pa-c', 'Copia', 'largo')); vivo(box, () => { const x = num($('#pa-a', box).value); mostra(box, 'pa-r', Number.isInteger(x) && Math.abs(x) < 1e12 ? '<b>' + inParole(x) + '</b>' : 'Scrivi un numero intero sotto i mille miliardi'); }); tap(box, 'pa-c', () => copiaBtn($('#pa-r', box).textContent)); };
T.basi = box => {
  box.innerHTML = card(inp('ba-x', 'Numero', 'value="255" autocapitalize="characters"') + sel('ba-b', 'È scritto in base', [[10, 'Decimale (10)'], [2, 'Binario (2)'], [8, 'Ottale (8)'], [16, 'Esadecimale (16)']], 10) + '<div id="ba-r"></div>');
  vivo(box, () => { const b = Number($('#ba-b', box).value), t = $('#ba-x', box).value.trim().toLowerCase(), ok = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/, 16: /^[0-9a-f]+$/ }[b].test(t); if (!ok) { mostra(box, 'ba-r', '<p>Cifre non valide per questa base.</p>'); return; } const n = BigInt(({ 2: '0b', 8: '0o', 10: '', 16: '0x' })[b] + t); mostra(box, 'ba-r', [['Decimale', 10], ['Binario', 2], ['Ottale', 8], ['Esadecimale', 16]].map(x => '<div class="riga-kv"><span>' + x[0] + '</span><b>' + n.toString(x[1]).toUpperCase() + '</b></div>').join('')); });
};

/* tempo */
T.cronometro = box => {
  let c = Arch.leggi('st-crono', null) || { base: 0, da: 0, giri: [] };
  box.innerHTML = '<div class="grande" id="cr-t"></div><div class="azioni">' + btn('cr-a', '', 'pri') + btn('cr-b', '') + '</div><div id="cr-g"></div>';
  const ms = () => c.base + (c.da ? Date.now() - c.da : 0), sv = () => Arch.scrivi('st-crono', c), f = m => hms(m) + '<small>,' + pad(Math.floor(m % 1000 / 10)) + '</small>';
  const t = () => mostra(box, 'cr-t', f(ms()));
  const dis = () => { $('#cr-a', box).textContent = c.da ? 'Ferma' : ms() ? 'Riprendi' : 'Avvia'; $('#cr-b', box).textContent = c.da ? 'Giro' : 'Azzera'; mostra(box, 'cr-g', c.giri.map((g, i) => [i + 1, g, g - (c.giri[i - 1] || 0)]).reverse().map(x => '<div class="riga-kv"><span>Giro ' + x[0] + '</span><span>' + f(x[2]) + '</span><b>' + f(x[1]) + '</b></div>').join('')); t(); };
  tap(box, 'cr-a', () => { if (c.da) { c.base = ms(); c.da = 0; } else c.da = Date.now(); sv(); dis(); });
  tap(box, 'cr-b', () => { if (c.da) c.giri.push(ms()); else c = { base: 0, da: 0, giri: [] }; sv(); dis(); });
  dis(); const iv = setInterval(() => { if (c.da) t(); }, 41); return () => clearInterval(iv);
};
T.conto = box => {
  const dis = () => {
    const c = Arch.leggi('conto', null);
    if (!c) {
      box.innerHTML = card('<div class="preset">' + [1, 3, 5, 10].map(m => '<button class="btn" data-m="' + m + '">' + m + ' min</button>').join('') + '</div><div class="tre">' + inn('co-h', 'Ore', '0') + inn('co-m', 'Minuti', '5') + inn('co-s', 'Secondi', '0') + '</div>' + inp('co-n', 'Per cosa? (facoltativo)', 'maxlength="40" placeholder="Per esempio: pasta"') + btn('co-v', 'Avvia', 'pri largo'));
      const via = s => { if (!(s > 0 && s <= 86400)) { toast('Scegli da 1 secondo a 24 ore.'); return; } Arch.scrivi('conto', { fine: Date.now() + s * 1000, tot: s * 1000, nome: $('#co-n', box).value.trim() }); ctx.avvisi(); dis(); };
      $$('[data-m]', box).forEach(b => { b.onclick = () => via(b.dataset.m * 60); });
      tap(box, 'co-v', () => via((num($('#co-h', box).value) || 0) * 3600 + (num($('#co-m', box).value) || 0) * 60 + (num($('#co-s', box).value) || 0)));
      return;
    }
    box.innerHTML = card((c.nome ? '<h3>' + esc(c.nome) + '</h3>' : '') + '<div class="grande" id="co-t"></div><div class="azioni">' + (c.fine && c.fine <= Date.now() ? '' : btn('co-p', c.fine ? 'Pausa' : 'Riprendi', 'pri')) + btn('co-x', c.fine && c.fine <= Date.now() ? 'Chiudi' : 'Annulla') + '</div><p>Puoi cambiare schermata: il conto va avanti.</p>');
    if ($('#co-p', box)) tap(box, 'co-p', () => { if (c.fine) { c.rimasto = Math.max(0, c.fine - Date.now()); c.fine = 0; } else { c.fine = Date.now() + c.rimasto; } Arch.scrivi('conto', c); ctx.avvisi(); dis(); });
    tap(box, 'co-x', () => { Arch.scrivi('conto', null); ctx.avvisi(); dis(); }); t();
  };
  let era = null;
  const t = () => { const c = Arch.leggi('conto', null), e = $('#co-t', box); if (!c || !e) { era = null; return; } const r = c.fine ? c.fine - Date.now() : c.rimasto; e.textContent = r <= 0 ? 'Finito!' : hms(r + 999); if (r <= 0 && era > 0) { era = r; dis(); return; } era = r; };
  dis(); const iv = setInterval(t, 250); return () => clearInterval(iv);
};
T.fusi = box => {
  const Z = [['Europe/Rome', 'Roma'], ['Europe/London', 'Londra'], ['America/New_York', 'New York'], ['America/Los_Angeles', 'Los Angeles'], ['America/Sao_Paulo', 'San Paolo'], ['Africa/Cairo', 'Il Cairo'], ['Asia/Dubai', 'Dubai'], ['Asia/Kolkata', 'Nuova Delhi'], ['Asia/Shanghai', 'Pechino'], ['Asia/Ho_Chi_Minh', 'Hanoi'], ['Asia/Tokyo', 'Tokyo'], ['Asia/Seoul', 'Seul'], ['Australia/Sydney', 'Sydney'], ['Pacific/Auckland', 'Auckland'], ['UTC', 'UTC']];
  const ora = new Date();
  box.innerHTML = card('<div class="due">' + inp('fu-d', 'Data', 'type="date" value="' + ymd(ora) + '"') + inp('fu-o', 'Ora (qui)', 'type="time" value="' + pad(ora.getHours()) + ':' + pad(ora.getMinutes()) + '"') + '</div>') + '<div class="card" id="fu-r"></div>';
  vivo(box, () => { const d = daYmd($('#fu-d', box).value || ymd(ora)), o = ($('#fu-o', box).value || '00:00').split(':'); d.setHours(o[0], o[1]); mostra(box, 'fu-r', Z.map(z => { const l = d.toLocaleDateString('it-IT', { timeZone: z[0], weekday: 'short', day: 'numeric', month: 'short' }); return '<div class="riga-kv"><span>' + z[1] + '<small> ' + l + '</small></span><b>' + d.toLocaleTimeString('it-IT', { timeZone: z[0], hour: '2-digit', minute: '2-digit' }) + '</b></div>'; }).join('')); });
};
/* portafoglio: [{ id: 'contanti', pezzi: { centesimi: quanti } }, { id, nome, cent }...]. Tutto in centesimi, cosi' i totali sono esatti */
const MONETE = [1, 2, 5, 10, 20, 50, 100, 200], BANCONOTE = [500, 1000, 2000, 5000, 10000, 20000, 50000];
const taglio = c => (c < 100 ? c + ' cent' : c / 100 + ' €');
const aCent = v => { const t = String(v == null ? '' : v).replace(/[€\s]/g, '').replace(/−/g, '-'), n = /^-?\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, '')) : t ? num(t) : NaN; return isFinite(n) && Math.abs(n) < 1e9 ? Math.round(n * 100) : NaN; };
const scrittoEuro = c => (c / 100).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
T.portafoglio = box => {
  const contanti = () => { let c = S.portafoglio.find(x => x.id === 'contanti'); if (!c) { c = { id: 'contanti', pezzi: {} }; S.portafoglio.unshift(c); } if (!c.pezzi) c.pezzi = {}; return c; };
  const carte = () => S.portafoglio.filter(x => x.id !== 'contanti'), quanti = c => contanti().pezzi[c] || 0;
  const passo = c => '<div class="pf-r"><span class="pf-t ' + (c < 500 ? 'pf-m' : 'pf-b') + ' pf-' + c + '">' + taglio(c) + '</span><span class="pf-s" data-s="' + c + '"></span><div class="pf-p"><button type="button" data-c="' + c + '" data-v="-1" aria-label="Togli ' + taglio(c) + '">−</button><input data-q="' + c + '" inputmode="numeric" maxlength="5" autocomplete="off" aria-label="Quanti pezzi da ' + taglio(c) + '"><button type="button" data-c="' + c + '" data-v="1" aria-label="Aggiungi ' + taglio(c) + '">+</button></div></div>';
  const kv = (n, id) => '<div class="riga-kv"><span>' + n + '</span><b id="' + id + '"></b></div>';
  box.innerHTML = card('<p>Totale di tutto</p><div class="grande" id="pf-tot"></div>' + kv('Contanti', 'pf-con') + kv('Carte', 'pf-car')) +
    card('<div class="etichetta">Monete</div>' + MONETE.map(passo).join('') + '<div class="etichetta">Banconote</div>' + BANCONOTE.map(passo).join('') + kv('Totale contanti', 'pf-con2') + btn('pf-z', 'Azzera i contanti', 'largo'), 'Contanti') +
    card('<div id="pf-carte"></div>' + kv('Totale carte', 'pf-car2') + '<div class="due">' + inp('pf-n', 'Nuova carta', 'maxlength="30" placeholder="Nome della carta"') + inn('pf-i', 'Quanto c’è (€)', '', '0,00') + '</div>' + btn('pf-a', 'Aggiungi carta', 'pri largo') + '<p>Basta un nome per riconoscerla: non scrivere il numero della carta.</p>', 'Carte');
  const conta = () => {
    let con = 0; MONETE.concat(BANCONOTE).forEach(c => { const n = quanti(c); con += n * c; $('[data-s="' + c + '"]', box).textContent = n ? euro(n * c / 100) : ''; $('[data-c="' + c + '"][data-v="-1"]', box).disabled = !n; });
    const car = carte().reduce((a, x) => a + (x.cent || 0), 0);
    [['pf-tot', con + car], ['pf-con', con], ['pf-con2', con], ['pf-car', car], ['pf-car2', car]].forEach(x => { $('#' + x[0], box).textContent = euro(x[1] / 100); });
  };
  const metti = (c, n) => { n = Math.min(99999, Math.max(0, n)); const p = contanti().pezzi; if (n) p[c] = n; else delete p[c]; salva('portafoglio'); conta(); };
  const campi = () => $$('[data-q]', box).forEach(i => { i.value = quanti(i.dataset.q); });
  $$('[data-c]', box).forEach(b => { b.onclick = () => { const c = b.dataset.c; metti(c, quanti(c) + Number(b.dataset.v)); $('[data-q="' + c + '"]', box).value = quanti(c); }; });
  $$('[data-q]', box).forEach(i => {
    i.onfocus = () => i.select(); i.onblur = () => { i.value = quanti(i.dataset.q); };
    i.oninput = () => { i.value = i.value.replace(/\D/g, ''); metti(i.dataset.q, Number(i.value) || 0); };
  });
  tap(box, 'pf-z', () => { if (!confirm('Azzerare tutti i contanti? Le carte restano.')) return; contanti().pezzi = {}; salva('portafoglio'); campi(); conta(); });
  const disCarte = () => {
    const l = carte();
    $('#pf-carte', box).innerHTML = l.length ? l.map(x => '<div class="pf-c"><input data-n="' + esc(x.id) + '" value="' + esc(x.nome) + '" maxlength="30" autocomplete="off" aria-label="Nome della carta"><input data-i="' + esc(x.id) + '" value="' + scrittoEuro(x.cent || 0) + '" inputmode="decimal" autocomplete="off" aria-label="Quanto c’è su ' + esc(x.nome) + '"><button class="btn piccolo fisso" data-x="' + esc(x.id) + '" aria-label="Elimina ' + esc(x.nome) + '">✕</button></div>').join('') : '<div class="vuoto">Nessuna carta. Aggiungine quante ne vuoi qui sotto.</div>';
    const di = id => S.portafoglio.find(x => x.id === id);
    $$('[data-n]', box).forEach(i => { i.onchange = () => { const x = di(i.dataset.n); x.nome = i.value.trim() || x.nome; i.value = x.nome; salva('portafoglio'); }; });
    $$('[data-i]', box).forEach(i => {
      const x = di(i.dataset.i); i.onfocus = () => i.select();
      i.oninput = () => { const c = i.value.trim() ? aCent(i.value) : 0; if (isNaN(c)) return; x.cent = c; salva('portafoglio'); conta(); };
      i.onchange = () => { if (i.value.trim() && isNaN(aCent(i.value))) toast('Importo non valido: resta ' + euro((x.cent || 0) / 100) + '.'); i.value = scrittoEuro(x.cent || 0); };
    });
    $$('[data-x]', box).forEach(b => { b.onclick = () => { const x = di(b.dataset.x); if (!confirm('Eliminare “' + x.nome + '” dal portafoglio?')) return; S.portafoglio = S.portafoglio.filter(y => y !== x); salva('portafoglio'); disCarte(); conta(); }; });
  };
  tap(box, 'pf-a', () => {
    const n = $('#pf-n', box), i = $('#pf-i', box), c = i.value.trim() ? aCent(i.value) : 0;
    if (!n.value.trim()) { toast('Dai un nome alla carta.'); return; } if (isNaN(c)) { toast('Scrivi un importo valido.'); return; }
    contanti(); S.portafoglio.push({ id: nuovoId(), nome: n.value.trim(), cent: c }); salva('portafoglio'); n.value = ''; i.value = ''; disCarte(); conta(); toast('Carta aggiunta.');
  });
  campi(); disCarte(); conta();
};
T.giorni = box => {
  const dis = () => {
    const l = S.giorni.map(g => [g, Math.round((daYmd(g.data) - daYmd(ymd(new Date()))) / 864e5)]).sort((a, b) => (a[1] < 0) - (b[1] < 0) || Math.abs(a[1]) - Math.abs(b[1]));
    box.innerHTML = l.map(([g, n]) => '<div class="card giorno-c"><div><b>' + esc(g.nome) + '</b><div class="sub">' + fmtData(daYmd(g.data)) + ' ' + daYmd(g.data).getFullYear() + '</div></div><div class="gn">' + (n ? Math.abs(n) : 'Oggi') + (n ? '<small>' + (n > 0 ? (n === 1 ? 'giorno manca' : 'giorni mancano') : 'giorni fa') + '</small>' : '') + '</div><button class="btn piccolo pericolo fisso" data-x="' + g.id + '" aria-label="Elimina">✕</button></div>').join('') + card(inp('gi-n', 'Cosa', 'maxlength="50" placeholder="Per esempio: Vacanze"') + inp('gi-d', 'Data', 'type="date"') + btn('gi-a', 'Aggiungi', 'pri largo'), l.length ? 'Aggiungi un’altra data' : 'Conta i giorni a una data, o da una data');
    $$('[data-x]', box).forEach(b => { b.onclick = () => { S.giorni = S.giorni.filter(g => g.id !== b.dataset.x); salva('giorni'); dis(); }; });
    tap(box, 'gi-a', () => { const nome = $('#gi-n', box).value.trim(), data = $('#gi-d', box).value; if (!nome || !data) { toast('Scrivi un nome e scegli la data.'); return; } S.giorni.push({ id: nuovoId(), nome, data }); salva('giorni'); dis(); });
  }; dis();
};
T.metronomo = box => {
  box.innerHTML = card('<div class="grande" id="mt-b"></div><input id="mt-r" type="range" min="30" max="240" value="' + Arch.leggi('st-bpm', 90) + '">' + sel('mt-t', 'Battiti per misura', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [6, '6']], 4) + btn('mt-v', 'Avvia', 'pri largo'));
  let iv = 0, pross = 0, n = 0; const bpm = () => Number($('#mt-r', box).value);
  const agg = () => { mostra(box, 'mt-b', bpm() + '<small> bpm</small>'); Arch.scrivi('st-bpm', bpm()); }; $('#mt-r', box).oninput = agg; agg();
  const ferma = () => { clearInterval(iv); iv = 0; $('#mt-v', box).textContent = 'Avvia'; };
  tap(box, 'mt-v', () => { if (iv) { ferma(); return; } n = 0; bip(1, 0.001, 0, 0.0001); if (!ac) { toast('Audio non disponibile.'); return; } pross = ac.currentTime + 0.1; $('#mt-v', box).textContent = 'Ferma'; iv = setInterval(() => { while (pross < ac.currentTime + 0.15) { const m = Number($('#mt-t', box).value); bip(n % m === 0 ? 1400 : 900, 0.03, pross); n++; pross += 60 / bpm(); } }, 40); });
  return ferma;
};

/* telefono */
T.righello = box => {
  let k = Arch.leggi('st-mm', 6.3);
  box.innerHTML = '<div class="regolo-c"><canvas id="ri-c"></canvas></div>' + card('<p>Per una misura precisa appoggia una moneta da 1 € sul cerchio e sposta il cursore finché coincidono.</p><div class="tessera-r" id="ri-t">1 €</div><input id="ri-k" type="range" min="4" max="9" step="0.01" value="' + k + '">', 'Taratura');
  const dis = () => {
    const c = $('#ri-c', box), w = c.parentElement.clientWidth || 340, r = window.devicePixelRatio || 1; c.width = w * r; c.height = 110 * r; c.style.width = w + 'px'; c.style.height = '110px';
    const g = c.getContext('2d'); g.scale(r, r); g.strokeStyle = g.fillStyle = '#f4eeff'; g.font = '13px sans-serif'; g.textAlign = 'center';
    for (let m = 0; m * k + 8 < w; m++) { const x = 8 + m * k, h = m % 10 ? (m % 5 ? 16 : 26) : 40; g.lineWidth = m % 10 ? 1 : 1.6; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); if (m % 10 === 0) g.fillText(m / 10 + (m ? '' : ' cm'), x + (m ? 0 : 12), 58); }
    const t = $('#ri-t', box); t.style.width = t.style.height = 23.25 * k + 'px';
  };
  $('#ri-k', box).oninput = e => { k = Number(e.target.value); Arch.scrivi('st-mm', k); dis(); }; dis();
};
T.contatore = box => { let n = Arch.leggi('st-cont', 0); box.innerHTML = '<button class="conta" id="ct-p"></button><div class="azioni">' + btn('ct-m', '− 1') + btn('ct-z', 'Azzera') + '</div>'; const d = () => { $('#ct-p', box).textContent = n; Arch.scrivi('st-cont', n); }; tap(box, 'ct-p', () => { n++; try { navigator.vibrate && navigator.vibrate(15); } catch (e) { /* niente */ } d(); }); tap(box, 'ct-m', () => { n--; d(); }); tap(box, 'ct-z', () => { n = 0; d(); }); d(); };
T.punti = box => {
  let p = Arch.leggi('st-punti', null) || [{ n: 'Noi', p: 0 }, { n: 'Loro', p: 0 }];
  const dis = () => { Arch.scrivi('st-punti', p); box.innerHTML = '<div class="punti-g">' + p.map((x, i) => '<div class="card"><input value="' + esc(x.n) + '" data-n="' + i + '" maxlength="16" aria-label="Nome squadra"><div class="grande" data-p="' + i + '">' + x.p + '</div><div class="azioni"><button class="btn" data-g="' + i + '" data-v="-1">−</button><button class="btn pri" data-g="' + i + '" data-v="1">+</button></div></div>').join('') + '</div><div class="azioni">' + btn('pu-a', '+ Squadra') + (p.length > 2 ? btn('pu-t', 'Togli l’ultima') : '') + btn('pu-z', 'Azzera') + '</div>'; $$('[data-g]', box).forEach(b => { b.onclick = () => { p[b.dataset.g].p += Number(b.dataset.v); dis(); }; }); $$('[data-n]', box).forEach(b => { b.onchange = () => { p[b.dataset.n].n = b.value; dis(); }; }); tap(box, 'pu-a', () => { if (p.length < 8) p.push({ n: 'Squadra ' + (p.length + 1), p: 0 }); dis(); }); if (p.length > 2) tap(box, 'pu-t', () => { p.pop(); dis(); }); tap(box, 'pu-z', () => { p.forEach(x => { x.p = 0; }); dis(); }); }; dis();
};
T.bussola = box => {
  box.innerHTML = '<div class="bussola"><div class="b-ago">▼</div><svg viewBox="0 0 200 200" id="bu-r"><circle cx="100" cy="100" r="94"/>' + Array.from({ length: 72 }, (_, i) => '<path d="M100 8v' + (i % 18 ? (i % 6 ? 5 : 9) : 13) + '" transform="rotate(' + i * 5 + ' 100 100)"/>').join('') + [['N', 0], ['E', 90], ['S', 180], ['O', 270]].map(x => '<text x="100" y="38" transform="rotate(' + x[1] + ' 100 100)" class="' + (x[0] === 'N' ? 'nord' : '') + '">' + x[0] + '</text>').join('') + '</svg></div><div class="grande" id="bu-g">—</div><p class="centro" id="bu-t">Tieni il telefono in piano, lontano da calamite e metallo.</p>' + (ios ? btn('bu-a', 'Attiva la bussola', 'pri largo') : '');
  let visto = false; const R = ['Nord', 'Nord-est', 'Est', 'Sud-est', 'Sud', 'Sud-ovest', 'Ovest', 'Nord-ovest'];
  const f = e => { let h = e.webkitCompassHeading; if (h == null) { if (e.alpha == null || (!e.absolute && e.type !== 'deviceorientationabsolute')) return; h = 360 - e.alpha; } h = (h + ((screen.orientation && screen.orientation.angle) || 0) + 360) % 360; visto = true; $('#bu-r', box).style.transform = 'rotate(' + -h + 'deg)'; $('#bu-g', box).textContent = Math.round(h) % 360 + '° ' + R[Math.round(h / 45) % 8]; };
  const ev = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', via = () => window.addEventListener(ev, f);
  if (ios) tap(box, 'bu-a', async () => { if (await permessoSensori()) { via(); $('#bu-a', box).hidden = true; } else toast('Permesso negato.'); }); else via();
  const t = setTimeout(() => { if (!visto && !ios) $('#bu-t', box).textContent = 'Questo telefono non comunica la bussola al browser.'; }, 2500);
  return () => { clearTimeout(t); window.removeEventListener(ev, f); };
};
T.livella = box => {
  box.innerHTML = '<div class="livella"><i></i><b id="li-b"></b></div><div class="grande" id="li-g">—</div><p class="centro" id="li-t">Appoggia il telefono sulla superficie.</p>' + (ios ? btn('li-a', 'Attiva la livella', 'pri largo') : '');
  let visto = false; const f = e => { if (e.beta == null) return; visto = true; const x = Math.max(-45, Math.min(45, e.gamma)), y = Math.max(-45, Math.min(45, e.beta)), g = Math.max(Math.abs(e.gamma), Math.abs(e.beta)), b = $('#li-b', box); b.style.transform = 'translate(' + -x * 2.2 + 'px,' + -y * 2.2 + 'px)'; b.classList.toggle('ok', g < 1); $('#li-g', box).textContent = g < 1 ? 'In piano' : fmt(g, 1) + '°'; };
  const via = () => window.addEventListener('deviceorientation', f);
  if (ios) tap(box, 'li-a', async () => { if (await permessoSensori()) { via(); $('#li-a', box).hidden = true; } else toast('Permesso negato.'); }); else via();
  const t = setTimeout(() => { if (!visto && !ios) $('#li-t', box).textContent = 'Questo telefono non comunica l’inclinazione al browser.'; }, 2500);
  return () => { clearTimeout(t); window.removeEventListener('deviceorientation', f); };
};
T.torcia = box => {
  box.innerHTML = '<button class="conta" id="to-b">🔦</button><p class="centro" id="to-t">Tocca per accendere</p>' + btn('to-s', 'Usa lo schermo bianco', 'largo'); let st = null;
  const spegni = () => { if (st) st.getTracks().forEach(t => t.stop()); st = null; const b = $('#to-b', box); if (b) { b.classList.remove('on'); $('#to-t', box).textContent = 'Tocca per accendere'; } };
  tap(box, 'to-b', async () => { if (st) { spegni(); return; } try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); await st.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: true }] }); const s = st.getVideoTracks()[0].getSettings(); if (s.torch === false || !('torch' in (st.getVideoTracks()[0].getCapabilities ? st.getVideoTracks()[0].getCapabilities() : {}))) throw new Error('no'); $('#to-b', box).classList.add('on'); $('#to-t', box).textContent = 'Accesa: tocca per spegnere'; } catch (e) { spegni(); toast('Torcia non disponibile da qui: usa lo schermo bianco.', 4000); } });
  tap(box, 'to-s', () => { const d = document.createElement('div'); d.className = 'bianco'; d.textContent = 'Tocca per spegnere'; tieniSveglio(true); d.onclick = () => { d.remove(); tieniSveglio(false); }; document.body.appendChild(d); });
  return () => { spegni(); $$('.bianco').forEach(d => d.click()); };
};
T.dadi = box => {
  box.innerHTML = card(sel('da-t', 'Dado', [4, 6, 8, 10, 12, 20, 100].map(n => [n, 'da ' + n + ' facce']), 6) + sel('da-n', 'Quanti', [1, 2, 3, 4, 5, 6].map(n => [n, n]), 1) + '<div class="grande" id="da-r">–</div>' + btn('da-l', 'Lancia', 'pri largo')) + card('<div class="grande" id="mo-r">–</div>' + btn('mo-l', 'Testa o croce', 'largo')) + card(campo('Scegli a caso tra (uno per riga)', '<textarea id="es-t" rows="3" placeholder="Pizza&#10;Sushi&#10;Pasta"></textarea>') + '<div class="grande" id="es-r">–</div>' + btn('es-l', 'Estrai', 'largo'));
  tap(box, 'da-l', () => { const l = Array.from({ length: Number($('#da-n', box).value) }, () => 1 + casuale(Number($('#da-t', box).value))); mostra(box, 'da-r', l.join(' · ') + (l.length > 1 ? '<small> = ' + l.reduce((a, b) => a + b) + '</small>' : '')); });
  tap(box, 'mo-l', () => mostra(box, 'mo-r', casuale(2) ? 'Testa' : 'Croce')); tap(box, 'es-l', () => { const l = $('#es-t', box).value.split('\n').map(x => x.trim()).filter(Boolean); if (l.length < 2) { toast('Scrivi almeno due opzioni.'); return; } $('#es-r', box).textContent = l[casuale(l.length)]; });
};

/* testo */
T.qr = box => {
  box.innerHTML = card(sel('qr-m', 'Che cosa', [['t', 'Testo o link'], ['w', 'Rete Wi-Fi']], 't') + '<div id="qr-c"></div><canvas id="qr-q" class="qr"></canvas><div class="azioni">' + btn('qr-s', 'Salva immagine', 'pri largo') + '</div>');
  const campi = () => { mostra(box, 'qr-c', $('#qr-m', box).value === 't' ? campo('Testo o link', '<textarea id="qr-t" rows="2" placeholder="https://…"></textarea>') : inp('qr-n', 'Nome della rete') + inp('qr-p', 'Password')); agg(); };
  const agg = () => { const w = $('#qr-m', box).value === 'w', e = t => t.replace(/([\\;,:"])/g, '\\$1'), n = w && $('#qr-n', box).value, t = w ? (n ? 'WIFI:T:' + ($('#qr-p', box).value ? 'WPA' : 'nopass') + ';S:' + e(n) + ';P:' + e($('#qr-p', box).value) + ';;' : '') : $('#qr-t', box).value.trim(), c = $('#qr-q', box); c.hidden = !t; if (!t) return; try { const q = window.qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(t)), 'Byte'); q.make(); const k = q.getModuleCount(), s = Math.max(4, Math.floor(640 / (k + 8))); c.width = c.height = (k + 8) * s; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.width); g.fillStyle = '#000'; for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * s, (y + 4) * s, s, s); } catch (x) { c.hidden = true; toast('Testo troppo lungo per un codice QR.'); } };
  $('#qr-m', box).onchange = campi; box.oninput = e => { if (e.target.id !== 'qr-m') agg(); }; campi();
  tap(box, 'qr-s', () => { const c = $('#qr-q', box); if (c.hidden) { toast('Scrivi prima il testo.'); return; } c.toBlob(async b => ctx.consegnaFile('Codice QR.png', 'image/png', new Uint8Array(await b.arrayBuffer()), 'Immagine salvata in Download.')); });
};
T.password = box => {
  box.innerHTML = card('<div class="ris mono" id="pw-r"></div>' + campo('Lunghezza: <b id="pw-n"></b>', '<input id="pw-l" type="range" min="8" max="40" value="16">') + [['pw-a', 'Maiuscole'], ['pw-c', 'Numeri'], ['pw-s', 'Simboli']].map(x => '<div class="riga"><input id="' + x[0] + '" type="checkbox" class="fisso" checked><label for="' + x[0] + '">' + x[1] + '</label></div>').join('') + '<div class="azioni">' + btn('pw-g', 'Nuova') + btn('pw-k', 'Copia', 'pri') + '</div><p>Creata sul telefono: Orbis non la salva.</p>');
  let v = ''; const g = () => { const L = Number($('#pw-l', box).value), G = ['abcdefghijkmnopqrstuvwxyz']; if ($('#pw-a', box).checked) G.push('ABCDEFGHJKLMNPQRSTUVWXYZ'); if ($('#pw-c', box).checked) G.push('23456789'); if ($('#pw-s', box).checked) G.push('!@#$%&*+-_=?'); const o = G.map(x => x[casuale(x.length)]), t = G.join(''); while (o.length < L) o.push(t[casuale(t.length)]); for (let i = o.length - 1; i > 0; i--) { const j = casuale(i + 1); [o[i], o[j]] = [o[j], o[i]]; } v = o.join(''); $('#pw-r', box).textContent = v; $('#pw-n', box).textContent = L; };
  vivo(box, g); tap(box, 'pw-g', g); tap(box, 'pw-k', () => copiaBtn(v));
};
T.testo = box => {
  box.innerHTML = card(campo('Testo', '<textarea id="te-t" rows="7" placeholder="Incolla qui il testo"></textarea>') + '<div id="te-r"></div><div class="azioni">' + btn('te-1', 'MAIUSCOLO') + btn('te-2', 'minuscolo') + btn('te-3', 'Iniziali') + btn('te-4', 'Togli spazi doppi') + btn('te-c', 'Copia', 'pri') + '</div>');
  const a = $('#te-t', box), agg = () => { const t = a.value, p = (t.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length; mostra(box, 'te-r', [['Parole', p], ['Caratteri', Array.from(t).length], ['Senza spazi', Array.from(t.replace(/\s/g, '')).length], ['Frasi', (t.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) || []).filter(x => x.trim()).length], ['Tempo di lettura', p ? '~ ' + Math.max(1, Math.round(p / 200)) + ' min' : 0]].map(x => '<div class="riga-kv"><span>' + x[0] + '</span><b>' + x[1] + '</b></div>').join('')); };
  a.oninput = agg; agg(); const m = f => () => { a.value = f(a.value); agg(); };
  tap(box, 'te-1', m(t => t.toLocaleUpperCase('it'))); tap(box, 'te-2', m(t => t.toLocaleLowerCase('it'))); tap(box, 'te-3', m(t => t.toLocaleLowerCase('it').replace(/(^|[\s"«(])(\p{L})/gu, (x, s, l) => s + l.toLocaleUpperCase('it')))); tap(box, 'te-4', m(t => t.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim())); tap(box, 'te-c', () => copiaBtn(a.value));
};
T.morse = box => {
  box.innerHTML = card(campo('Testo o codice Morse', '<textarea id="mo-t" rows="3">SOS</textarea>') + '<div class="ris mono" id="mo-x"></div><div class="azioni">' + btn('mo-s', 'Ascolta', 'pri') + btn('mo-c', 'Copia') + '</div>'); let nodi = [], fine = 0;
  const M = () => { const t = $('#mo-t', box).value; return /^[\s.\-/•·–—−_]+$/.test(t) && /[.\-•·–—−_]/.test(t) ? [daMorse(t), t] : [aMorse(t), aMorse(t)]; }, stop = () => { nodi.forEach(o => { try { o.stop(); } catch (e) { /* già finito */ } }); nodi = []; clearTimeout(fine); const b = $('#mo-s', box); if (b) b.textContent = 'Ascolta'; };
  vivo(box, () => { $('#mo-x', box).textContent = M()[0] || '—'; }); tap(box, 'mo-c', () => copiaBtn(M()[0]));
  tap(box, 'mo-s', () => { if (nodi.length) { stop(); return; } bip(1, 0.001, 0, 0.0001); if (!ac) return; const u = 0.09; let t = ac.currentTime + 0.05; M()[1].split('').forEach(c => { if (c === '.' || c === '-') { const d = c === '.' ? u : 3 * u, o = bip(650, d, t); if (o) nodi.push(o); t += d + u; } else if (c === ' ') t += 2 * u; else if (c === '/') t += 2 * u; }); $('#mo-s', box).textContent = 'Ferma'; fine = setTimeout(stop, (t - ac.currentTime) * 1000 + 100); });
  return stop;
};
T.byte = box => { box.innerHTML = card(campo('Testo', '<textarea id="by-t" rows="2">Ciao</textarea>') + '<div id="by-r"></div>') + card(campo('Da binario a testo', '<textarea id="by-b" rows="2" inputmode="numeric" placeholder="01000011 01101001"></textarea>') + ris('by-x')); vivo(box, () => { const b = Array.from(new TextEncoder().encode($('#by-t', box).value)); mostra(box, 'by-r', [['Binario', b.map(x => x.toString(2).padStart(8, '0')).join(' ')], ['Esadecimale', b.map(x => x.toString(16).padStart(2, '0').toUpperCase()).join(' ')], ['Decimale', b.join(' ')], ['Byte', b.length]].map(x => '<div class="etichetta">' + x[0] + '</div><div class="mono">' + x[1] + '</div>').join('')); const t = $('#by-b', box).value.replace(/[^01]/g, ''); let r = '—'; if (t && t.length % 8 === 0) { try { r = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(t.match(/.{8}/g).map(x => parseInt(x, 2)))); } catch (e) { r = 'Non è un testo valido'; } } else if (t) r = 'Servono gruppi di 8 cifre'; $('#by-x', box).textContent = r; }); };

/* casa e soldi */
T.lista = box => {
  const dis = () => {
    const da = S.lista.filter(x => !x.ok), si = S.lista.filter(x => x.ok), r = x => '<div class="att' + (x.ok ? ' fatta' : '') + '"><button class="spunta' + (x.ok ? ' on' : '') + '" data-s="' + x.id + '" aria-label="Preso"></button><div class="att-testo"><span class="att-tit">' + esc(x.t) + '</span></div><button class="btn piccolo fisso" data-x="' + x.id + '" aria-label="Elimina">✕</button></div>';
    box.innerHTML = '<form class="riga" id="ls-f"><input id="ls-t" placeholder="Latte, pane, uova…" maxlength="200" autocomplete="off" enterkeyhint="done"><button class="btn pri fisso" type="submit">+</button></form><div class="card">' + (S.lista.length ? da.map(r).join('') + (si.length ? '<div class="etichetta">Già presi</div>' + si.map(r).join('') : '') : '<div class="vuoto">Lista vuota. Puoi scrivere più cose separate da virgola, o dirlo a Orbis in chat.</div>') + '</div>' + (S.lista.length ? '<div class="azioni">' + (si.length ? btn('ls-p', 'Togli i presi') : '') + btn('ls-c', 'Condividi') + '</div>' : '');
    $('#ls-f', box).onsubmit = e => { e.preventDefault(); aggiungiLista($('#ls-t', box).value.split(/[,;\n]/)); dis(); $('#ls-t', box).focus(); };
    $$('[data-s]', box).forEach(b => { b.onclick = () => { const x = S.lista.find(y => y.id === b.dataset.s); x.ok = !x.ok; salva('lista'); dis(); }; }); $$('[data-x]', box).forEach(b => { b.onclick = () => { S.lista = S.lista.filter(y => y.id !== b.dataset.x); salva('lista'); dis(); }; });
    if (si.length) tap(box, 'ls-p', () => { S.lista = da; salva('lista'); dis(); });
    if (S.lista.length) tap(box, 'ls-c', async () => { const t = 'Lista della spesa:\n' + (da.length ? da : S.lista).map(x => '- ' + x.t).join('\n'); try { if (navigator.share) await navigator.share({ text: t }); else copiaBtn(t); } catch (e) { /* annullato */ } });
  }; dis();
};
function aggiungiLista(l) { const n = l.map(x => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, 40); n.forEach(t => S.lista.push({ id: nuovoId(), t, ok: false })); if (n.length) salva('lista'); return n; }
const CAT = ['Cibo', 'Casa', 'Trasporti', 'Studio', 'Svago', 'Salute', 'Vestiti', 'Regali', 'Altro'], EMO = ['🍕', '🏠', '🚌', '📚', '🎬', '💊', '👕', '🎁', '📦'];
function aggiungiSpesa(imp, cat, nota, data) { if (!(imp > 0 && imp < 1e6)) return null; const s = { id: nuovoId(), imp: Math.round(imp * 100) / 100, cat: CAT.indexOf(cat) >= 0 ? cat : 'Altro', nota: String(nota || '').slice(0, 80), data: data || ymd(new Date()) }; S.spese.push(s); salva('spese'); return s; }
T.spese = box => {
  let mese = ymd(new Date()).slice(0, 7);
  const dis = () => {
    const l = S.spese.filter(s => s.data.slice(0, 7) === mese).sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id)), tot = l.reduce((a, s) => a + s.imp, 0), bud = S.cfg.budget || 0, d = daYmd(mese + '-01'), q = CAT.map((c, i) => [c, EMO[i], l.filter(s => s.cat === c).reduce((a, s) => a + s.imp, 0)]).filter(x => x[2]).sort((a, b) => b[2] - a[2]);
    box.innerHTML = '<div class="nav-sett"><button class="btn-icona" id="sp-i" aria-label="Mese precedente">‹</button><div class="mese">' + d.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }) + '</div><button class="btn-icona" id="sp-s" aria-label="Mese successivo">›</button></div>' +
      card('<div class="grande">' + euro(tot) + '</div>' + (bud ? '<div class="bat"><i class="' + (tot <= bud * 0.7 ? 'alta' : tot <= bud ? 'media' : 'bassa') + '" style="width:' + Math.min(100, tot / bud * 100) + '%"></i></div><p>' + (tot <= bud ? 'Restano ' + euro(bud - tot) : 'Superato di ' + euro(tot - bud)) + ' su ' + euro(bud) + '</p>' : '') + btn('sp-b', bud ? 'Cambia budget mensile' : 'Imposta un budget mensile', 'largo')) +
      card('<div class="due">' + inn('sp-x', 'Importo (€)', '', '12,50') + sel('sp-c', 'Categoria', CAT.map((c, i) => [c, EMO[i] + ' ' + c]), 'Cibo') + '</div><div class="due">' + inp('sp-n', 'Nota', 'maxlength="80"') + inp('sp-d', 'Data', 'type="date" value="' + (mese === ymd(new Date()).slice(0, 7) ? ymd(new Date()) : mese + '-01') + '"') + '</div>' + btn('sp-a', 'Aggiungi spesa', 'pri largo')) +
      (q.length ? card(q.map(x => '<div class="riga-kv"><span>' + x[1] + ' ' + x[0] + '</span><b>' + euro(x[2]) + '</b></div><div class="bar-c"><i style="width:' + x[2] / q[0][2] * 100 + '%"></i></div>').join(''), 'Per categoria') : '') +
      (l.length ? card(l.map(s => '<div class="riga-kv"><span>' + EMO[CAT.indexOf(s.cat)] + ' ' + esc(s.nota || s.cat) + '<small> ' + Number(s.data.slice(8)) + '/' + s.data.slice(5, 7) + '</small></span><b>' + euro(s.imp) + '</b><button class="btn piccolo fisso" data-x="' + s.id + '" aria-label="Elimina">✕</button></div>').join('') + btn('sp-e', 'Esporta in Excel', 'largo'), 'Movimenti') : '');
    const sposta = n => { const x = new Date(d.getFullYear(), d.getMonth() + n, 1); mese = ymd(x).slice(0, 7); dis(); }; tap(box, 'sp-i', () => sposta(-1)); tap(box, 'sp-s', () => sposta(1));
    tap(box, 'sp-b', () => { const v = prompt('Budget mensile in euro (vuoto per toglierlo):', bud || ''); if (v == null) return; S.cfg.budget = Math.max(0, num(v) || 0); salva('cfg'); dis(); });
    tap(box, 'sp-a', () => { const s = aggiungiSpesa(num($('#sp-x', box).value), $('#sp-c', box).value, $('#sp-n', box).value.trim(), $('#sp-d', box).value); if (!s) { toast('Scrivi un importo valido.'); return; } mese = s.data.slice(0, 7); dis(); toast('Spesa aggiunta.'); });
    $$('[data-x]', box).forEach(b => { b.onclick = () => { S.spese = S.spese.filter(s => s.id !== b.dataset.x); salva('spese'); dis(); }; });
    if (l.length) tap(box, 'sp-e', () => { const f = window.OrbisFile.crea({ tipo: 'excel', titolo: 'Spese ' + mese, righe: [['Data', 'Categoria', 'Nota', 'Importo']].concat(l.slice().reverse().map(s => [s.data, s.cat, s.nota, s.imp]), [['Totale', '', '', '=SUM(D2:D' + (l.length + 1) + ')']]) }); ctx.consegnaFile(f.nome, f.mime, f.dati, 'File scaricato: lo trovi in Download.'); });
  }; dis();
};
T.orario = box => {
  const G = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato']; let g = Math.min(5, (new Date().getDay() + 6) % 7); if (new Date().getDay() === 0) g = 0;
  const dis = () => {
    const l = S.orario.filter(x => x.g === g).sort((a, b) => a.da.localeCompare(b.da));
    box.innerHTML = '<div class="segmenti sm">' + G.map((x, i) => '<button data-g="' + i + '" class="' + (i === g ? 'attiva' : '') + '">' + x.slice(0, 3) + '</button>').join('') + '</div>' + (l.length ? l.map(x => '<div class="card giorno-c"><div><b>' + esc(x.m) + '</b><div class="sub">' + x.da + (x.a ? ' – ' + x.a : '') + (x.l ? ' · ' + esc(x.l) : '') + '</div></div><button class="btn piccolo fisso" data-x="' + x.id + '" aria-label="Elimina">✕</button></div>').join('') : '<div class="vuoto">Nessuna lezione di ' + G[g].toLowerCase() + '.</div>') + card(inp('or-m', 'Materia', 'maxlength="50"') + '<div class="due">' + inp('or-d', 'Dalle', 'type="time" value="09:00"') + inp('or-a', 'Alle', 'type="time" value="11:00"') + '</div>' + inp('or-l', 'Aula (facoltativa)', 'maxlength="40"') + btn('or-v', 'Aggiungi a ' + G[g].toLowerCase(), 'pri largo'));
    $$('[data-g]', box).forEach(b => { b.onclick = () => { g = Number(b.dataset.g); dis(); }; }); $$('[data-x]', box).forEach(b => { b.onclick = () => { S.orario = S.orario.filter(x => x.id !== b.dataset.x); salva('orario'); dis(); }; });
    tap(box, 'or-v', () => { const m = $('#or-m', box).value.trim(), da = $('#or-d', box).value, a = $('#or-a', box).value; if (!m || !da) { toast('Scrivi la materia e l’ora di inizio.'); return; } if (a && a <= da) { toast('L’ora di fine viene prima dell’inizio.'); return; } S.orario.push({ id: nuovoId(), g, m, da, a, l: $('#or-l', box).value.trim() }); salva('orario'); dis(); });
  }; dis();
};

/* aiuti con l'IA */
function conIA(o) {
  return box => {
    let vivoQui = true;
    box.innerHTML = card((o.opz ? sel('ia-o', o.optT, o.opz.map(x => [x, x]), o.opz[0]) : '') + campo(o.et, '<textarea id="ia-t" rows="' + (o.righe || 7) + '" placeholder="' + esc(o.ph) + '"></textarea>') + btn('ia-v', o.az, 'pri largo')) + '<div class="card" id="ia-c" hidden><div class="ia-r" id="ia-r"></div><div class="azioni">' + btn('ia-k', 'Copia') + btn('ia-n', 'Salva negli appunti') + '</div></div>'; let out = '';
    tap(box, 'ia-v', async () => { const t = $('#ia-t', box).value.trim(), b = $('#ia-v', box); if (t.length < 2) { toast('Scrivi prima il testo.'); return; } if (o.piano && !ctx.haFunzione(o.piano)) { toast('Questa funzione è inclusa nel piano Plus.', 4000); return; } b.disabled = true; b.textContent = 'Ci penso…'; try { const r = await ctx.chiediIA([{ role: 'user', content: t.slice(0, 18000) }], o.sys($('#ia-o', box) && $('#ia-o', box).value) + ' Rispondi solo con il risultato, senza premesse. Il messaggio dell’utente è il testo su cui lavorare.', { max: o.max || 1800, temp: o.temp == null ? 0.3 : o.temp, scopo: o.piano || 'chat' }); if (!vivoQui) return; out = r; $('#ia-r', box).innerHTML = ctx.md(r); $('#ia-c', box).hidden = false; } catch (e) { toast(e.message, 5000); } if (vivoQui) { b.disabled = false; b.textContent = o.az; } });
    tap(box, 'ia-k', () => copiaBtn(out)); tap(box, 'ia-n', () => { S.appunti.push({ id: nuovoId(), titolo: o.nome + ': ' + $('#ia-t', box).value.trim().replace(/\s+/g, ' ').slice(0, 40), testo: out, ts: Date.now() }); salva('appunti'); toast('Salvato negli appunti.'); });
    return () => { vivoQui = false; };
  };
}
T.riassumi = conIA({ nome: 'Riassunto', piano: 'riassunto', et: 'Testo da riassumere', ph: 'Incolla un capitolo, un articolo, una mail…', az: 'Riassumi', optT: 'Come', opz: ['In breve', 'Per punti', 'Dettagliato, per studiare'], sys: o => 'Riassumi il testo in italiano. Stile: ' + o + '. Non aggiungere informazioni che non ci sono.' });
T.traduci = conIA({ nome: 'Traduzione', et: 'Testo', ph: 'Scrivi o incolla il testo in qualsiasi lingua', az: 'Traduci', righe: 5, optT: 'Verso', opz: ['Inglese', 'Italiano', 'Spagnolo', 'Francese', 'Tedesco', 'Portoghese', 'Cinese', 'Giapponese', 'Coreano', 'Vietnamita', 'Arabo', 'Latino'], sys: o => 'Sei un traduttore. Traduci in ' + o + ' in modo naturale. Se la scrittura non è latina aggiungi sotto la pronuncia.' });
T.correggi = conIA({ nome: 'Testo corretto', et: 'Testo da sistemare', ph: 'Incolla il testo', az: 'Correggi', optT: 'Come', opz: ['Solo errori', 'Più scorrevole', 'Più formale', 'Più breve'], sys: o => 'Correggi il testo nella sua lingua. Intervento richiesto: ' + o + '. Mantieni il significato.' });
T.spiega = conIA({ nome: 'Spiegazione', et: 'Che cosa vuoi capire?', ph: 'Per esempio: la fotosintesi, le derivate…', az: 'Spiegamelo', righe: 3, temp: 0.5, optT: 'Livello', opz: ['Semplice semplice', 'Scuole superiori', 'Università'], sys: o => 'Spiega l’argomento in italiano, livello: ' + o + '. Usa un esempio concreto e chiudi con una domanda per verificare se è chiaro. Se non sei sicura di un dato, dillo.' });
T.mail = conIA({ nome: 'Messaggio', et: 'Che cosa vuoi dire?', ph: 'Per esempio: chiedere al prof di spostare il ricevimento', az: 'Scrivi il messaggio', righe: 4, temp: 0.6, optT: 'Tono', opz: ['Email formale', 'Email cordiale', 'Messaggio WhatsApp'], sys: o => 'Scrivi in italiano un testo pronto da inviare. Formato: ' + o + '. Non inventare dati: dove mancano lascia uno spazio tra parentesi quadre.' });
T.ricetta = conIA({ nome: 'Ricetta', et: 'Che cosa hai in casa?', ph: 'uova, zucchine, riso…', az: 'Proponi una ricetta', righe: 3, temp: 0.7, optT: 'Tempo', opz: ['15 minuti', '30 minuti', 'Senza fretta'], sys: o => 'Proponi in italiano una ricetta con gli ingredienti indicati (più sale, olio e spezie comuni). Tempo: ' + o + '. Dai dosi per 2 persone e passi numerati. Rispetta allergie o divieti scritti dall’utente e indica le cotture sicure.' });

/* ---------- elenco per il Menu ---------- */
const I = {
  attivita: '<path d="M4 6l2 2 3-3M4 13l2 2 3-3M12 7h8M12 14h8M12 20h8M4 20h3"/>', obiettivi: '<path d="M19 14.500A8 8 0 1 1 9.500 5a6.500 6.500 0 0 0 9.500 9.500z"/><path d="M14.500 6.500l1.800 1.800L20 4.500"/>', abitudini: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 4 4 1-2 1-5 0-8z"/>', appunti: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5"/>', agenda: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>', giorni: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M11 13l2-1v6"/>',
  lista: '<path d="M4 5h2l2 10h9l2-7H7"/><circle cx="9" cy="19" r="1.5"/><circle cx="16" cy="19" r="1.5"/>', portafoglio: '<rect x="3" y="10" width="18" height="10" rx="2"/><circle cx="12" cy="15" r="2"/><path d="M5.500 7h13M8 4h8"/>', spese: '<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7l11-3v3"/><circle cx="16" cy="13.500" r="1"/>', studio: '<path d="M3 8l9-4 9 4-9 4zM7 10.500V15c0 1.500 2.500 3 5 3s5-1.500 5-3v-4.500"/>', esami: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 20h8"/>', orario: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16M9 9v11M14 9v11M4 14h16"/>', file: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M12 11v6M9 14h6"/>',
  calcolatrice: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>', convertitore: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>', percentuali: '<path d="M6 18L18 6"/><circle cx="7.500" cy="7.500" r="2.500"/><circle cx="16.500" cy="16.500" r="2.500"/>', dividi: '<circle cx="8" cy="8" r="3"/><circle cx="16.500" cy="9" r="2.500"/><path d="M3 19c0-3 2-5 5-5s5 2 5 5M14 14c3-1 6 1 6 4"/>', iva: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>', proporzioni: '<path d="M4 9h6M4 15h6M14 9h6M14 15h6"/>', equazioni: '<path d="M4 6l6 6M10 6l-6 6M14 9h6M14 14h6M5 18h5"/>', medie: '<path d="M4 20V11M10 20V5M16 20v-7M21 20H3"/>', date: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 15h6M12 12v6"/>', romani: '<path d="M5 6h14M5 18h14M8 6v12M12 6v12M16 6v12"/>', parole: '<path d="M4 18L8 6l4 12M5.500 14h5M15 9l2-2v11M15 18h4"/>', basi: '<path d="M6 5v5M5 5h1M5 10h2M18 14v5M17 14h1M17 19h2"/><rect x="14" y="5" width="4" height="5" rx="2"/><rect x="5" y="14" width="4" height="5" rx="2"/>',
  timer: '<circle cx="12" cy="13" r="7"/><path d="M12 9v4l3 2M9 3h6"/>', cronometro: '<circle cx="12" cy="13" r="7"/><path d="M12 13V9M10 3h4M18 6l1.500 1.500"/>', conto: '<path d="M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9"/>', fusi: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>', metronomo: '<path d="M9 4h6l3 16H6zM12 16l6-10M8 16h8"/>',
  righello: '<path d="M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2"/>', contatore: '<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M10.500 9.500L12.500 8v8"/>', punti: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M12 6v12M7.500 9.500v5M16 10.500h1.500v4"/>', bussola: '<circle cx="12" cy="12" r="8.500"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/>', livella: '<rect x="2" y="8" width="20" height="8" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M8 8v8M16 8v8"/>', torcia: '<path d="M8 3h8v4l-2 3v11h-4V10L8 7zM8 7h8M12 13v2"/>', dadi: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01"/>',
  qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v6h-6v-2"/>', password: '<circle cx="8" cy="14" r="4"/><path d="M11 11l8-8M16 6l3 3"/>', testo: '<path d="M4 6h16M4 11h16M4 16h9M16 19l2 2 3-4"/>', morse: '<path d="M4 8h5M12 8h.01M15 8h5M4 13h.01M8 13h5M17 13h3M4 18h6M14 18h.01"/>', byte: '<path d="M6 5v5M11 5v5M6 14v5M18 14v5"/><circle cx="17" cy="7.500" r="2"/><circle cx="12" cy="16.500" r="2"/>',
  vedi: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>', riassumi: '<path d="M5 5h14M5 10h14M5 15h7M16 13v7M13 17l3 3 3-3"/>', traduci: '<path d="M4 6h9M8.500 4v2M6 6c1 4 4 6 6 7M11 6c-1 4-4 6-7 7M13 20l4-10 4 10M14.500 17h5"/>', correggi: '<path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/>', spiega: '<path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 3H9c0-1 0-2-1-3z"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', ricetta: '<path d="M4 11h16v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM8 8c0-2 2-2 2-4M13 8c0-2 2-2 2-4"/>', backup: '<path d="M12 4v10M8 10l4 4 4-4M4 16v4h16v-4"/>', notifiche: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>'
};
/* [id, nome, parole per la ricerca, vista esistente (se non e' uno strumento)] */
const CATEGORIE = [
  ['Organizza', [['agenda', 'Agenda', 'calendario impegni', 'agenda'], ['attivita', 'Attività', 'cose da fare todo', 'attivita'], ['abitudini', 'Abitudini', 'serie streak', 'abitudini'], ['obiettivi', 'Obiettivi', 'giornalieri settimanali mensili checklist routine', 'obiettivi'], ['appunti', 'Appunti', 'note', 'appunti'], ['giorni', 'Conta giorni', 'countdown quanto manca'], ['lista', 'Lista spesa', 'supermercato'], ['spese', 'Spese', 'soldi budget'], ['portafoglio', 'Portafoglio', 'soldi contanti carta monete banconote totale euro'], ['notifiche', 'Notifiche', 'avvisi promemoria', '!notifiche']]],
  ['Studio', [['studio', 'Mazzi e quiz', 'carte ripasso flashcard', 'studio'], ['timer', 'Timer studio', 'pomodoro concentrazione', 'studio'], ['esami', 'Esami e voti', 'media libretto', 'esami'], ['orario', 'Orario lezioni', 'scuola università'], ['file', 'Crea file', 'word excel powerpoint', '!file']]],
  ['Aiuti con l’IA', [['chat', 'Chat', 'orbis', 'chat'], ['vedi', 'Fammi vedere', 'fotocamera webcam schermo screenshot foto', '!vedi'], ['riassumi', 'Riassumi', 'sintesi'], ['spiega', 'Spiegami', 'capire'], ['traduci', 'Traduci', 'inglese lingue'], ['correggi', 'Correggi', 'grammatica errori'], ['mail', 'Scrivi mail', 'messaggio email'], ['ricetta', 'Ricetta', 'cucina cosa mangio']]],
  ['Calcolo', [['calcolatrice', 'Calcolatrice', 'scientifica'], ['convertitore', 'Convertitore', 'unità misura'], ['percentuali', 'Percentuali', 'sconto'], ['dividi', 'Dividi il conto', 'amici mancia'], ['iva', 'IVA', 'scorporo'], ['proporzioni', 'Proporzioni', ''], ['equazioni', 'Equazioni', 'secondo grado'], ['medie', 'Statistica', 'media mediana'], ['date', 'Date ed età', 'giorni tra'], ['romani', 'Numeri romani', ''], ['parole', 'Numeri in lettere', 'assegno'], ['basi', 'Basi numeriche', 'binario esadecimale']]],
  ['Tempo', [['cronometro', 'Cronometro', 'giri'], ['conto', 'Conto alla rovescia', 'timer cucina'], ['fusi', 'Fusi orari', 'ora nel mondo'], ['metronomo', 'Metronomo', 'musica bpm']]],
  ['Telefono', [['righello', 'Righello', 'misura'], ['bussola', 'Bussola', 'nord'], ['livella', 'Livella', 'bolla'], ['torcia', 'Torcia', 'luce'], ['contatore', 'Contatore', ''], ['punti', 'Segnapunti', 'partita'], ['dadi', 'Dadi e sorte', 'moneta casuale estrai']]],
  ['Testo e codici', [['qr', 'Crea QR', 'wifi link'], ['password', 'Password', 'sicura generatore'], ['testo', 'Conta parole', 'caratteri maiuscole'], ['morse', 'Codice Morse', ''], ['byte', 'Testo in byte', 'binario']]]
];
const TUTTI = []; CATEGORIE.forEach(c => c[1].forEach(x => TUTTI.push({ id: x[0], nome: x[1], chiavi: x[2], vista: x[3] || '', cat: c[0] })));
return { CATEGORIE, TUTTI, T, icona: id => '<svg viewBox="0 0 24 24">' + (I[id] || I.chat) + '</svg>', trova: id => TUTTI.find(x => x.id === id), aggiungiLista, aggiungiSpesa, CAT,
  prove: { calcola, aRomano, daRomano, inParole, aMorse, daMorse, converti, num, fmt, casuale } };
};
