/* Orbis Mobile: obiettivi del giorno, della settimana e del mese, che si azzerano da soli.
   Ognuno ha i suoi: stanno solo sul telefono (S.obiettivi, S.obPiene). In questo file non c'e' nessuna lista.
   Un obiettivo: { id, nome, nota, tipo: g|s|m, n: quante volte, giorni: [0-6] (vuoto = tutti), data: solo quel giorno,
   peso: normale|base|bonus, dal: compare da, creato, tolto, log: { periodo: quante volte fatto, -1 = saltato } } */
window.OrbisObiettivi = ctx => {
'use strict';
const { $, $$, esc, ymd, daYmd, aggiungiGiorni, fmtData, nuovoId, S, salva, toast, apriFoglio, chiudiFoglio, foglioAperto, aggiornaVista, Mascotte } = ctx;
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const CAMBIO = 4; // il giorno cambia alle 4 di notte: chi fa tardi non perde le spunte
const giorno = t => ymd(new Date((t || Date.now()) - CAMBIO * 36e5));
const maiusc = t => t.charAt(0).toUpperCase() + t.slice(1);
const dist = (a, b) => Math.round((daYmd(a) - daYmd(b)) / 864e5);
const valida = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && ymd(daYmd(s)) === s;

/* ---------- periodi e conti ---------- */
/* periodo: { k: chiave, a: primo giorno, b: ultimo giorno }; "o" = quanti periodi indietro (numeri negativi) */
function periodo(tipo, o, rif) {
  const d = daYmd(rif || giorno());
  if (tipo === 'g') { const a = ymd(aggiungiGiorni(d, o)); return { k: 'g-' + a, a, b: a }; }
  if (tipo === 's') { const l = aggiungiGiorni(d, -((d.getDay() + 6) % 7) + 7 * o), a = ymd(l); return { k: 's-' + a, a, b: ymd(aggiungiGiorni(l, 6)) }; }
  const p = new Date(d.getFullYear(), d.getMonth() + o, 1), a = ymd(p);
  return { k: 'm-' + a.slice(0, 7), a, b: ymd(new Date(p.getFullYear(), p.getMonth() + 1, 0)) };
}
const fatti = (v, p) => (v.log && v.log[p.k]) || 0;
const piena = p => S.obPiene.indexOf(p.a) >= 0;
function voci(tipo, p) {
  return S.obiettivi.filter(v => v.tipo === tipo && v.creato <= p.b && (!v.dal || v.dal <= p.b) && (!v.tolto || v.tolto > p.b) &&
    (tipo !== 'g' || (v.data ? v.data === p.a : !v.giorni.length || v.giorni.indexOf(daYmd(p.a).getDay()) >= 0)));
}
/* ok = fatti, no = mancano, extra = facoltativi fatti lo stesso. Nello storico non conta come mancato cio' che e' stato creato a periodo iniziato */
function stato(tipo, p) {
  const r = { ok: [], no: [], extra: 0 }, pg = tipo === 'g' && piena(p), adesso = p.b >= giorno();
  voci(tipo, p).forEach(v => {
    const x = fatti(v, p); if (x < 0) return;
    const conta = v.peso !== 'bonus' && (!pg || v.peso === 'base');
    if (x >= v.n) { r.ok.push(v); if (!conta) r.extra++; } else if (conta && (adesso || v.creato < p.a)) r.no.push(v);
  });
  r.fatti = r.ok.length - r.extra; r.tot = r.fatti + r.no.length; r.luce = r.tot ? r.fatti / r.tot : r.ok.length ? 1 : 0;
  return r;
}
const nomi = (l, max) => l.slice(0, max).map(v => v.nome).join(', ') + (l.length > max ? ' e altri ' + (l.length - max) : '');
const attivi = () => S.obiettivi.filter(v => !v.tolto);

/* ---------- la Luna: si illumina con la giornata ---------- */
function fase(f, r) {
  if (f <= 0) return '';
  const x = Math.abs(1 - 2 * f) * r;
  return 'M0,' + -r + 'A' + r + ',' + r + ' 0 0 1 0,' + r + 'A' + x + ',' + r + ' 0 0 ' + (f < 0.5 ? 0 : 1) + ' 0,' + -r + 'Z';
}
const lunaMini = (f, cl) => '<svg class="ob-lunina ' + (cl || '') + '" viewBox="-11 -11 22 22" aria-hidden="true"><circle r="10" fill="#150a26" stroke="#6a55a0" stroke-width="1"/><path d="' + fase(f, 10) + '" fill="#f1eadb"/></svg>';
const CRATERI = [[-38, -34, 24], [30, -46, 14], [22, 16, 30], [-46, 34, 16], [-6, 62, 12], [62, -4, 11], [-4, -74, 8]];
const luna = f => '<svg class="ob-luna" viewBox="-104 -104 208 208" role="img" aria-label="Luna illuminata al ' + Math.round(f * 100) + '%"><defs><clipPath id="ob-fase"><path d="' + (fase(f, 96) || 'M0,0') + '"/></clipPath></defs>' +
  '<circle r="102" fill="#9b6bff" opacity=".22"/><circle r="96" fill="#241640"/>' + CRATERI.map(c => '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="#2f1f52"/>').join('') +
  '<g clip-path="url(#ob-fase)"><circle r="96" fill="#f1eadb"/>' + CRATERI.map(c => '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="#d3c9bb"/>').join('') + '</g></svg>';

/* ---------- schermata ---------- */
let scheda = 'fare', dove = { g: 0, s: 0, m: 0, c: 0 }, visto = giorno();
function riga(v, p) {
  const x = fatti(v, p), on = x >= v.n, facolt = v.peso === 'bonus' || (v.tipo === 'g' && piena(p) && v.peso !== 'base');
  const sub = [v.nota, facolt ? 'facoltativo' : ''].filter(Boolean).join(' · '), dati = '" data-id="' + esc(v.id) + '" data-k="' + p.k + '"';
  return '<div class="att ob-r' + (x < 0 ? ' ob-salto' : on ? ' fatta' : '') + '"><button class="spunta ob-sp' + (on ? ' on' : x > 0 ? ' ob-parte' : '') + '" data-az="ob-segna' + dati + ' aria-pressed="' + on + '" aria-label="Segna: ' + esc(v.nome) + '">' + (on || v.n < 2 ? '' : Math.max(x, 0) + '/' + v.n) + '</button>' +
    '<button class="att-testo" data-az="ob-apri" data-id="' + esc(v.id) + '"><span class="att-tit">' + esc(v.nome) + '</span>' + (sub ? '<span class="att-sub">' + esc(sub) + '</span>' : '') + '</button>' +
    '<button class="ob-salta" data-az="ob-salta' + dati + ' aria-label="' + (x < 0 ? 'Rimetti: ' : 'Salta: ') + esc(v.nome) + '">' + (x < 0 ? 'Rimetti' : 'Salta') + '</button></div>';
}
const frecce = (t, et) => '<div class="ob-frecce"><button class="btn-icona" data-az="ob-vai" data-t="' + t + '" data-n="-1" aria-label="' + et + ' prima">‹</button><button class="btn-icona" data-az="ob-vai" data-t="' + t + '" data-n="1" aria-label="' + et + ' dopo"' + (dove[t] >= 0 ? ' disabled' : '') + '>›</button></div>';
const corto = s => { const d = daYmd(s); return d.getDate() + ' ' + MESI[d.getMonth()].slice(0, 3); };
const nomeMese = s => { const d = daYmd(s); return maiusc(MESI[d.getMonth()]) + ' ' + d.getFullYear(); };
function gruppo(t, titolo, sotto) {
  const p = periodo(t, dove[t]), l = voci(t, p), et = { g: 'Giorno', s: 'Settimana', m: 'Mese' }[t];
  return '<div class="card"><div class="ob-testa"><div><h3>' + titolo + '</h3>' + (sotto ? '<div class="oggi-s">' + sotto(p) + '</div>' : '') + '</div>' + (t === 'g' ? '' : frecce(t, et)) + '</div>' +
    (l.length ? l.map(v => riga(v, p)).join('') : '<div class="oggi-s">Niente qui.</div>') + '<div class="oggi-az"><button data-az="ob-nuovo" data-t="' + t + '">+ Aggiungi</button></div></div>';
}
function htmlFare() {
  const p = periodo('g', dove.g), s = stato('g', p), pg = piena(p), d = daYmd(p.a);
  const nome = dove.g === 0 ? 'Oggi' : dove.g === -1 ? 'Ieri' : maiusc(fmtData(d).split(' ')[0]);
  let h = '<div class="ob-alto"><div><div class="ob-giorno">' + nome + '</div><div class="oggi-data">' + esc(fmtData(d)) + '</div><div class="ob-punti">' +
    (s.tot ? '<b>' + s.fatti + '</b> su ' + s.tot : s.extra ? '' : 'Niente da contare') + (s.extra ? (s.tot ? ' + ' : '') + s.extra + ' extra' : '') + '</div>' +
    '<div class="oggi-s">' + (s.tot && s.fatti === s.tot ? 'Luna piena: il resto della giornata è tuo.' : pg ? 'Giornata piena: contano solo gli essenziali.' : dove.g < 0 ? 'Puoi ancora correggere questo giorno.' : '') + '</div></div>' + luna(s.luce) + '</div>' +
    '<div class="ob-barra">' + frecce('g', 'Giorno') + (dove.g < 0 ? '<button class="btn piccolo" data-az="ob-ora">Oggi</button>' : '') + '<button class="btn piccolo' + (pg ? ' pri' : '') + '" data-az="ob-piena" data-d="' + p.a + '" aria-pressed="' + pg + '">Giornata piena' + (pg ? ' ✓' : '') + '</button></div>';
  h += gruppo('g', 'Ogni giorno') + gruppo('s', 'Ogni settimana', x => corto(x.a) + ' – ' + corto(x.b)) + gruppo('m', 'Ogni mese', x => nomeMese(x.a));
  return h + '<button class="btn largo" data-az="ob-importa">Importa una lista da un file</button><p class="piccolo-testo">Il giorno si azzera alle 4 di notte, la settimana il lunedì, il mese il primo.</p>';
}
const elenco = (t, l) => (l.length ? '<div class="ob-et">' + t + '</div>' + l.map(v => '<div class="ob-v">' + esc(v.nome) + '</div>').join('') : '');
function conteggi(p) { // quante volte ogni obiettivo giornaliero, nei giorni gia' passati del periodo
  const m = {}, ord = [], oggi = giorno();
  for (let d = daYmd(p.a); ymd(d) <= p.b && ymd(d) < oggi; d = aggiungiGiorni(d, 1)) {
    const s = stato('g', periodo('g', 0, ymd(d)));
    [[s.ok, 1], [s.no, 0]].forEach(x => x[0].forEach(v => { if (!m[v.id]) { m[v.id] = { nome: v.nome, si: 0, tot: 0 }; ord.push(v.id); } m[v.id].si += x[1]; m[v.id].tot++; }));
  }
  const pos = id => S.obiettivi.findIndex(v => v.id === id);
  return ord.sort((a, b) => pos(a) - pos(b)).map(id => m[id]);
}
function htmlStoria() {
  let h = '';
  [['g', 'Ieri', 'Domani qui trovi com’è andata oggi.'], ['s', 'Settimana scorsa', 'Il primo riepilogo arriva lunedì.'], ['m', 'Mese scorso', 'Il primo riepilogo arriva a inizio mese.']].forEach(x => {
    const p = periodo(x[0], -1), s = stato(x[0], p), c = x[0] === 'g' ? [] : conteggi(p), qualcosa = s.tot || s.ok.length || c.length;
    h += '<div class="card"><h3>' + x[1] + '</h3>' + (qualcosa ? (s.tot || s.extra ? '<div class="oggi-s">' + (s.tot ? s.fatti + ' su ' + s.tot + ' fatti' : '') + (s.extra ? (s.tot ? ' + ' : '') + s.extra + ' extra' : '') + '</div>' : '') +
      elenco('Fatti', s.ok) + elenco('Non fatti', s.no) + (c.length ? '<div class="ob-et">Obiettivi giornalieri</div>' + c.map(y => '<div class="ob-v">' + esc(y.nome) + '<b>' + y.si + ' su ' + y.tot + '</b></div>').join('') : '') : '<div class="oggi-s">' + x[2] + '</div>') + '</div>';
  });
  const m = periodo('m', dove.c), oggi = giorno(), vuoti = (daYmd(m.a).getDay() + 6) % 7;
  let g = 'LMMGVSD'.split('').map(x => '<i>' + x + '</i>').join('') + '<span></span>'.repeat(vuoti);
  for (let d = daYmd(m.a); ymd(d) <= m.b; d = aggiungiGiorni(d, 1)) {
    const ds = ymd(d), dopo = ds > oggi, s = dopo ? { luce: 0, fatti: 0, tot: 0 } : stato('g', periodo('g', 0, ds));
    g += '<button data-az="ob-giorno" data-d="' + ds + '"' + (dopo ? ' disabled' : '') + (ds === oggi ? ' class="oggi"' : '') + ' aria-label="' + esc(fmtData(d)) + ': ' + s.fatti + ' su ' + s.tot + '">' + lunaMini(s.luce) + d.getDate() + '</button>';
  }
  return h + '<div class="card"><div class="ob-testa"><div><h3>' + nomeMese(m.a) + '</h3><div class="oggi-s">Tocca un giorno per rivederlo o correggerlo.</div></div>' + frecce('c', 'Mese') + '</div><div class="ob-cal">' + g + '</div></div>';
}
function render() {
  const v = $('#v-obiettivi'), prima = $('.scorri', v), su = prima ? prima.scrollTop : 0;
  let h = '<div class="testata"><h1 class="titolo-vista">Obiettivi</h1></div><div class="scorri">';
  if (!S.obiettivi.length) h += '<div class="vuoto">Scegli le cose che vuoi fare ogni giorno, ogni settimana o ogni mese: le spunti e si azzerano da sole.<br>Tocca + per aggiungere il primo, o dillo a Orbis in chat.</div><button class="btn largo" data-az="ob-importa">Importa una lista da un file</button>';
  else h += '<div class="segmenti">' + [['fare', 'Da fare'], ['storia', 'Com’è andata']].map(x => '<button data-az="ob-scheda" data-s="' + x[0] + '"' + (scheda === x[0] ? ' class="attiva"' : '') + '>' + x[1] + '</button>').join('') + '</div>' + (scheda === 'fare' ? htmlFare() : htmlStoria());
  v.innerHTML = h + '</div><button class="fab" data-az="ob-nuovo" data-t="g" aria-label="Nuovo obiettivo"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>';
  $('.scorri', v).scrollTop = su;
}
/* riquadro nella schermata Oggi: solo per chi ha degli obiettivi */
function cartaOggi() {
  if (!attivi().length) return '';
  const p = periodo('g', 0), s = stato('g', p), l = voci('g', p).filter(v => fatti(v, p) >= 0), ws = stato('s', periodo('s', 0)), ms = stato('m', periodo('m', 0));
  return '<div class="card"><h3 class="ob-h">' + lunaMini(s.luce) + 'Obiettivi' + (s.tot ? ' · ' + s.fatti + ' su ' + s.tot : '') + '</h3>' + (p.a !== ymd(new Date()) ? '<div class="oggi-s">Ancora quelli di ' + esc(fmtData(daYmd(p.a))) + ', fino alle 4.</div>' : '') +
    '<div class="chips-ab">' + (l.length ? l.map(v => { const x = fatti(v, p); return '<button class="ch-ab' + (x >= v.n ? ' on' : '') + '" data-az="ob-segna" data-id="' + esc(v.id) + '" data-k="' + p.k + '" aria-pressed="' + (x >= v.n) + '">' + (x >= v.n ? '✓ ' : '') + esc(v.nome) + (v.n > 1 && x < v.n ? ' <i>' + x + '/' + v.n + '</i>' : '') + '</button>'; }).join('') : '<span class="oggi-s">Oggi nessun obiettivo giornaliero.</span>') + '</div>' +
    (ws.tot || ms.tot ? '<div class="oggi-s ob-sotto">' + [ws.tot ? 'Settimana ' + ws.fatti + ' su ' + ws.tot : '', ms.tot ? 'Mese ' + ms.fatti + ' su ' + ms.tot : ''].filter(Boolean).join(' · ') + '</div>' : '') + '<div class="oggi-az"><button data-az="vista" data-vista="obiettivi">Apri gli obiettivi</button></div></div>';
}

/* ---------- modifiche ---------- */
const trova = id => S.obiettivi.find(v => v.id === id);
function scrivi(v, k, x) { if (!v.log) v.log = {}; if (x) v.log[k] = x; else delete v.log[k]; salva('obiettivi'); }
function segna(id, k) {
  const v = trova(id); if (!v || k.slice(2) > giorno()) return;
  const x = Math.max((v.log && v.log[k]) || 0, 0), nuovo = x >= v.n ? 0 : x + 1; scrivi(v, k, nuovo);
  if (nuovo >= v.n) {
    Mascotte.reagisci('felice', 2200);
    const p = periodo('g', 0), s = v.tipo === 'g' && k === p.k ? stato('g', p) : null;
    if (s && s.tot && s.fatti === s.tot && v.peso !== 'bonus') toast('Luna piena! Per oggi hai finito.', 3200);
  }
  aggiornaVista();
}
function salta(id, k) { const v = trova(id); if (!v) return; scrivi(v, k, v.log && v.log[k] < 0 ? 0 : -1); aggiornaVista(); }
/* accetta dati da file, chat o modulo e tiene solo cio' che e' valido */
function pulisci(x) {
  if (!x || typeof x !== 'object') return null;
  const nome = String(x.nome || '').trim().slice(0, 80), tipo = ['g', 's', 'm'].indexOf(x.tipo) >= 0 ? x.tipo : 'g'; if (!nome) return null;
  const giorni = tipo === 'g' && Array.isArray(x.giorni) ? TUTTI.filter(d => x.giorni.map(Number).indexOf(d) >= 0) : [];
  return { nome, tipo, nota: String(x.nota || '').trim().slice(0, 120), n: Math.min(50, Math.max(1, Math.round(Number(x.n)) || 1)), giorni: giorni.length === 7 ? [] : giorni,
    data: tipo === 'g' && valida(x.data) ? x.data : '', peso: ['base', 'bonus'].indexOf(x.peso) >= 0 ? x.peso : 'normale', dal: valida(x.dal) ? x.dal : '' };
}
const TUTTI = [0, 1, 2, 3, 4, 5, 6];
const aggiungi = d => { const v = Object.assign({ id: nuovoId() }, d, { creato: giorno(), tolto: '', log: {} }); S.obiettivi.push(v); return v; };
function foglio(id, tipo) {
  const v = id ? trova(id) : null, t0 = v ? v.tipo : tipo || 'g', g = v && v.giorni.length ? v.giorni : TUTTI, NG = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
  const op = (l, s) => l.map(x => '<option value="' + x[0] + '"' + (x[0] === s ? ' selected' : '') + '>' + x[1] + '</option>').join('');
  const c = apriFoglio('<h2>' + (v ? 'Modifica obiettivo' : 'Nuovo obiettivo') + '</h2>' +
    '<div class="campo"><label for="ob-nome">Cosa vuoi fare?</label><input id="ob-nome" maxlength="80" value="' + esc(v ? v.nome : '') + '" placeholder="Per esempio: Leggere 10 minuti"></div>' +
    '<div class="due"><div class="campo"><label for="ob-tipo">Ogni</label><select id="ob-tipo"' + (v ? ' disabled' : '') + '>' + op([['g', 'Giorno'], ['s', 'Settimana'], ['m', 'Mese']], t0) + '</select></div>' +
    '<div class="campo"><label for="ob-n">Quante volte</label><input id="ob-n" type="number" min="1" max="50" inputmode="numeric" value="' + (v ? v.n : 1) + '"></div></div>' +
    '<div id="ob-solo-g"><div class="campo"><label>Quali giorni?</label><div class="giorni">' + [1, 2, 3, 4, 5, 6, 0].map(d => '<label class="gg"><input type="checkbox" value="' + d + '"' + (g.indexOf(d) >= 0 ? ' checked' : '') + '><span>' + NG[d] + '</span></label>').join('') + '</div></div>' +
    '<div class="campo"><label for="ob-data">Oppure solo in una data (facoltativo)</label><input id="ob-data" type="date" value="' + esc(v ? v.data : '') + '"></div></div>' +
    '<div class="campo"><label for="ob-peso">Quanto conta</label><select id="ob-peso">' + op([['normale', 'Normale'], ['base', 'Essenziale: anche nelle giornate piene'], ['bonus', 'Facoltativo: se lo salti non conta']], v ? v.peso : 'normale') + '</select></div>' +
    '<div class="campo"><label for="ob-nota">Nota (facoltativa)</label><input id="ob-nota" maxlength="120" value="' + esc(v ? v.nota : '') + '"></div>' +
    '<div class="azioni"><button class="btn pri" id="ob-salva">Salva</button>' + (v ? '<button class="btn pericolo" id="ob-del">Elimina</button>' : '') + '<button class="btn" data-az="chiudi-foglio">Annulla</button></div>');
  const tp = $('#ob-tipo', c), agg = () => { $('#ob-solo-g', c).hidden = tp.value !== 'g'; }; tp.onchange = agg; agg();
  $('#ob-salva', c).onclick = () => {
    const giorni = $$('.giorni input:checked', c).map(x => Number(x.value)), data = $('#ob-data', c).value;
    if (!$('#ob-nome', c).value.trim()) { toast('Scrivi cosa vuoi fare.'); return; }
    if (tp.value === 'g' && !giorni.length && !data) { toast('Scegli almeno un giorno o una data.'); return; }
    const d = pulisci({ nome: $('#ob-nome', c).value, tipo: tp.value, n: $('#ob-n', c).value, giorni, data, peso: $('#ob-peso', c).value, nota: $('#ob-nota', c).value, dal: v ? v.dal : '' });
    if (v) Object.assign(v, d); else aggiungi(d);
    salva('obiettivi'); chiudiFoglio(); aggiornaVista();
  };
  if (v) $('#ob-del', c).onclick = () => {
    if (!confirm('Eliminare questo obiettivo? I giorni passati restano nel riepilogo.')) return;
    if (Object.keys(v.log || {}).length) v.tolto = giorno(); else S.obiettivi.splice(S.obiettivi.indexOf(v), 1);
    salva('obiettivi'); chiudiFoglio(); aggiornaVista();
  };
}
function importa(testo) {
  let j = null; try { j = JSON.parse(testo); } catch (e) { /* non e' un file di Orbis */ }
  if (!j || j.app !== 'orbis-obiettivi' || !Array.isArray(j.voci)) { toast('Questo file non è una lista di obiettivi.', 4000); return 0; }
  const uguale = (a, b) => a.tipo === b.tipo && a.nome.toLowerCase() === b.nome.toLowerCase(), l = j.voci.slice(0, 200).map(pulisci).filter(Boolean).filter(x => !attivi().some(v => uguale(v, x)));
  l.forEach(aggiungi); salva('obiettivi'); aggiornaVista();
  toast(l.length ? l.length + (l.length === 1 ? ' obiettivo aggiunto.' : ' obiettivi aggiunti.') : 'Ci sono già tutti.', 3500); return l.length;
}
function scegliFile() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = () => { const f = i.files && i.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => importa(r.result); r.onerror = () => toast('Non riesco a leggere il file.'); r.readAsText(f); };
  i.click();
}

/* ---------- notifiche: le chiama pianoAvvisi() ---------- */
function avvisi(agg, alle, hm) {
  if (!attivi().length) return;
  for (let i = 0; i <= 30; i++) {
    const q = alle(aggiungiGiorni(new Date(), i), hm), ds = giorno(q), s = stato('g', periodo('g', 0, ds)), r = [];
    if (s.no.length) r.push((s.fatti ? 'Oggi ' + s.fatti + ' su ' + s.tot + '. ' : '') + 'Ti manca: ' + nomi(s.no, 4) + '.');
    [['s', 'Settimana'], ['m', 'Mese']].forEach(x => { // l'ultimo giorno del periodo si aggiunge il riepilogo
      const p = periodo(x[0], 0, ds); if (p.b !== ds) return;
      const t = stato(x[0], p); if (t.tot && (t.fatti || voci(x[0], p).some(v => v.creato <= p.a))) r.push(x[1] + ': ' + t.fatti + ' su ' + t.tot + (t.no.length ? ', manca ' + nomi(t.no, 3) : ', tutto fatto') + '.');
    });
    if (r.length) agg('ob', q, 'I tuoi obiettivi', r.join('\n'), 'obiettivi');
  }
}

/* ---------- chat ---------- */
const ISTRUZIONI = 'Per un obiettivo che si ripete e si azzera da solo: @@{"azione":"obiettivo","titolo":"Leggere 10 minuti","ogni":"giorno","volte":1}@@ (ogni = giorno, settimana o mese). Se dice di aver fatto un obiettivo dell’elenco: @@{"azione":"obiettivo_fatto","titolo":"nome come nell’elenco"}@@.\n';
function contesto() {
  if (!attivi().length) return '';
  const r = [['g', 'oggi'], ['s', 'questa settimana'], ['m', 'questo mese']].map(x => { const s = stato(x[0], periodo(x[0], 0)); return s.tot ? '- ' + x[1] + ': fatti ' + s.fatti + ' su ' + s.tot + (s.no.length ? '; mancano: ' + nomi(s.no, 12) : '') : ''; }).filter(Boolean);
  return r.length ? 'Obiettivi personali:\n' + r.join('\n') + '\n' : '';
}
const piatto = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function daChat(a) {
  if (a.azione === 'obiettivo') {
    const d = pulisci({ nome: a.titolo, tipo: { giorno: 'g', settimana: 's', mese: 'm' }[a.ogni] || 'g', n: a.volte, giorni: a.giorni }); if (!d) return null;
    aggiungi(d); salva('obiettivi');
    return { ok: true, t: 'Obiettivo: ' + d.nome + ' · ogni ' + { g: 'giorno', s: 'settimana', m: 'mese' }[d.tipo], vai: 'obiettivi' };
  }
  const q = piatto(a.titolo); if (!q) return null;
  for (const t of ['g', 's', 'm']) {
    const p = periodo(t, 0), l = voci(t, p).filter(v => fatti(v, p) < v.n), v = l.find(x => piatto(x.nome) === q) || l.find(x => piatto(x.nome).indexOf(q) >= 0 || q.indexOf(piatto(x.nome)) >= 0);
    if (v) { const x = Math.max(fatti(v, p), 0) + 1; scrivi(v, p.k, x); return { ok: true, t: 'Segnato: ' + v.nome + (v.n > 1 ? ' (' + x + ' su ' + v.n + ')' : ''), vai: 'obiettivi' }; }
  }
  return { ok: false, t: 'Non trovo questo obiettivo tra quelli da fare.', vai: 'obiettivi' };
}

/* se il giorno cambia mentre Orbis e' aperta (o la riapri il giorno dopo) la lista si aggiorna */
function nuovoGiorno() { if (document.hidden || foglioAperto() || visto === giorno()) return; visto = giorno(); dove = { g: 0, s: 0, m: 0, c: 0 }; aggiornaVista(); }
setInterval(nuovoGiorno, 30000); document.addEventListener('visibilitychange', nuovoGiorno);

const AZ = {
  'ob-segna': el => segna(el.dataset.id, el.dataset.k),
  'ob-salta': el => salta(el.dataset.id, el.dataset.k),
  'ob-apri': el => foglio(el.dataset.id),
  'ob-nuovo': el => foglio(null, el.dataset.t),
  'ob-importa': () => scegliFile(),
  'ob-scheda': el => { scheda = el.dataset.s; render(); $('#v-obiettivi .scorri').scrollTop = 0; },
  'ob-vai': el => { const t = el.dataset.t; dove[t] = Math.min(0, dove[t] + Number(el.dataset.n)); render(); },
  'ob-ora': () => { dove.g = 0; render(); },
  'ob-piena': el => { const i = S.obPiene.indexOf(el.dataset.d); if (i >= 0) S.obPiene.splice(i, 1); else S.obPiene.push(el.dataset.d); salva('obPiene'); render(); },
  'ob-giorno': el => { dove.g = Math.min(0, dist(el.dataset.d, giorno())); scheda = 'fare'; render(); $('#v-obiettivi .scorri').scrollTop = 0; }
};
return { AZ, render, cartaOggi, avvisi, contesto, ISTRUZIONI, daChat, foglio, attivi, prove: { periodo, stato, importa, giorno, segna } };
};
