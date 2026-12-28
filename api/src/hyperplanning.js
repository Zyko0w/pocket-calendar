import crypto from 'node:crypto';
import dns from 'node:dns';
import https from 'node:https';
import net from 'node:net';
import { Readable } from 'node:stream';
import ical from 'node-ical';
import { normAlarms } from './schemas.js';

const TZ = () => process.env.CAL_TZ || 'Europe/Paris';
const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
/** Intervalle entre deux imports automatiques (minutes). */
export const refreshMs = () => num(process.env.HP_REFRESH_MIN, 10) * 60e3;
/** Délai minimum entre deux imports pour un même étudiant, même demandés à la main (secondes). */
export const minGapMs = () => num(process.env.HP_MIN_GAP_SEC, 60) * 1e3;
const MAX_BYTES = 5 * 1024 * 1024;
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex');

/* ---------- Validation de l'URL (évite qu'on fasse appeler un réseau interne au serveur) ---------- */
const RESERVED = new net.BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) RESERVED.addSubnet(ip, bits, 'ipv4');
// IPv6 : seules les adresses publiques (2000::/3) passent, moins celles qui enveloppent une adresse IPv4.
const PUBLIC6 = new net.BlockList();
PUBLIC6.addSubnet('2000::', 3, 'ipv6');
for (const [ip, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) RESERVED.addSubnet(ip, bits, 'ipv6');

export function isPublicIp(ip) {
  if (net.isIPv4(ip)) return !RESERVED.check(ip, 'ipv4');
  return net.isIPv6(ip) && PUBLIC6.check(ip, 'ipv6') && !RESERVED.check(ip, 'ipv6');
}

const refused = () => new Error('Adresse non autorisée.');

/**
 * Résolution DNS donnée à la connexion elle-même : l'adresse vérifiée est celle qui sert.
 * Vérifier d'abord puis laisser la connexion refaire la résolution permettrait à un domaine de répondre
 * une adresse publique, puis une adresse interne.
 */
export function publicLookup(hostname, options, cb) {
  dns.lookup(hostname, { ...options, all: true }, (err, list) => {
    if (err) return cb(new Error('Adresse introuvable. Vérifie le lien.'));
    if (!list.length || !list.every((a) => isPublicIp(a.address))) return cb(refused());
    return options.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
  });
}

function publicFetch(url, { signal, headers }) {
  const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
  // Une adresse écrite en chiffres ne passe pas par la résolution DNS.
  if (net.isIP(host) && !isPublicIp(host)) return Promise.reject(refused());
  return new Promise((resolve, reject) => {
    https.get(url, { signal, headers, lookup: publicLookup, agent: false }, (res) => {
      const h = new Headers();
      if (res.headers.location) h.set('location', res.headers.location);
      const empty = [204, 205, 304].includes(res.statusCode);
      if (empty) res.resume();
      resolve(new Response(empty ? null : Readable.toWeb(res), { status: res.statusCode, headers: h }));
    }).on('error', reject);
  });
}

export function normalizeUrl(raw) {
  let s = String(raw || '').trim();
  if (s.startsWith('webcal://')) s = 'https://' + s.slice(9);
  let u;
  try { u = new URL(s); } catch { throw new Error("Ce lien n'est pas une adresse valide."); }
  if (u.protocol !== 'https:') throw new Error('Le lien iCal doit commencer par https://');
  if (u.username || u.password) throw new Error('Le lien ne doit pas contenir d\'identifiants.');
  return u.toString();
}

export async function fetchIcs(rawUrl, { fetchImpl = publicFetch } = {}) {
  let url = normalizeUrl(rawUrl);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetchImpl(url, { redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { Accept: 'text/calendar, */*' } });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      url = normalizeUrl(new URL(res.headers.get('location'), url).toString());
      continue;
    }
    if (!res.ok) throw new Error(`Hyperplanning a répondu ${res.status}. Vérifie que le lien iCal est toujours valide.`);
    const reader = res.body.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) { reader.cancel(); throw new Error('Le fichier iCal est trop volumineux.'); }
      chunks.push(value);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    if (!text.includes('BEGIN:VCALENDAR')) throw new Error("Ce lien ne renvoie pas un calendrier iCal. Copie le lien d'export iCal d'Hyperplanning.");
    return text;
  }
  throw new Error('Trop de redirections.');
}

/* ---------- Conversion des VEVENT ---------- */
function localParts(d) {
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

const textOf = (v) => (v && typeof v === 'object' && 'val' in v ? v.val : v) ?? '';

export function parseDescription(desc) {
  const out = {};
  String(desc || '').split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([^:]{2,30}?)\s*:\s*(.+)$/);
    if (m) out[m[1].trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')] = m[2].trim();
  });
  return out;
}

const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Statut Hyperplanning d'un événement : 'annule', 'reporte', 'conge' (férié, vacances) ou '' (cours normal).
 * Hyperplanning écrit « Annulation : … » ou « REPORTE : … » en tête du titre et de la description,
 * et donne un UID « COURSANNULE-… » ; les jours fériés et vacances ont un UID « Ferie-… ».
 */
const STATUS_RE = /^\s*(cours\s+)?(annulation|annulee?s?|reporte(e|s|es)?|report|deplacee?s?)\s*:/;
export function hpStatusOf(v, summary, desc) {
  const pick = (t) => {
    const m = fold(t).match(STATUS_RE);
    if (!m) return '';
    return /^(report|deplac)/.test(m[2]) ? 'reporte' : 'annule';
  };
  const st = pick(summary) || pick(desc);
  if (st) return st;
  const uid = String(v.uid || '');
  if (String(v.status || '').toUpperCase() === 'CANCELLED' || /^coursannule/i.test(uid)) return 'annule';
  if (/^ferie-/i.test(uid)) return 'conge';
  return '';
}
const stripStatus = (s) => String(s || '').replace(/^\s*(cours\s+)?(annulation|annul[ée]e?s?|report[ée](e|s|es)?|report|d[ée]plac[ée]e?s?)\s*:\s*/i, '');
const GENERIC_SUBJECT = /^(matiere a preciser|reservation amphi|reservation salle)$/;

export function guessType(text) {
  const t = fold(text);
  if (/\b(ds|examen|exam|partiel|controle|evaluation|soutenance|qcm|rattrapage|toeic)\b/.test(t)) return 'eval';
  if (/\bsae\b|\bs\.a\.e\b|\bprojet tutore\b/.test(t)) return 'sae';
  if (/\b(stage|alternance|entreprise)\b/.test(t)) return 'stage';
  return 'cours';
}

/* Un lien iCal peut mener à n'importe quel fichier : sans limites, quelques lignes suffiraient à occuper
   le serveur pour tout le monde (des milliers de cours répétés, ou répétés à la minute). */
const MAX_EVENTS = 3000;
const MAX_RULES = 500;
const MAX_REPEATS = 500;

/** Dates d'une répétition, ou [] si la règle n'est pas celle d'un emploi du temps. */
function repeats(rule, from, to) {
  const o = rule.options || {};
  const perDay = [o.byHour, o.byMinute, o.bySecond].reduce((n, l) => n * (Array.isArray(l) ? l.length : 1), 1);
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(o.freq) || perDay > 24) return [];
  try { return rule.between(from, to, true).slice(0, MAX_REPEATS); } catch { return []; }
}

export function toEvents(icsText, { now = new Date() } = {}) {
  const data = ical.sync.parseICS(icsText);
  const from = new Date(now.getTime() - 60 * 864e5);
  const to = new Date(now.getTime() + 365 * 864e5);
  const out = [];
  const push = (v, start, end, suffix = '') => {
    if (!(start instanceof Date) || Number.isNaN(+start)) return;
    if (start < from || start > to || out.length >= MAX_EVENTS) return;
    const allDay = v.datetype === 'date';
    const s = localParts(start);
    const e = end instanceof Date && !Number.isNaN(+end) ? localParts(end) : s;
    const rawSummary = String(textOf(v.summary)).trim();
    const rawDesc = String(textOf(v.description));
    const hpStatus = hpStatusOf(v, rawSummary, rawDesc);
    const summary = stripStatus(rawSummary).trim();
    const info = parseDescription(stripStatus(rawDesc));
    let subject = info['matiere'] || info['matieres'] || info['cours'] || '';
    const kind = info['type'] || '';
    const memo = info['memo'] || '';
    // « Matière à préciser », « Réservation amphi » : le vrai intitulé est dans le mémo.
    if (GENERIC_SUBJECT.test(fold(subject)) && memo) subject = memo;
    let title = subject || summary || 'Cours';
    if (kind && !fold(title).includes(fold(kind))) title = `${title} (${kind})`;
    // Vacances sur plusieurs jours : DTEND est exclusif, on affiche le dernier jour réel.
    if (allDay && end instanceof Date && +end - +start > 864e5 + 36e5) {
      const last = localParts(new Date(+end - 864e5)).date;
      const [, mo, da] = last.split('-');
      title = `${title} (jusqu'au ${Number(da)}/${mo})`;
    }
    const location = String(textOf(v.location) || info['salle'] || info['salles'] || '').trim().slice(0, 80);
    const hpInfo = [
      info['enseignant'] || info['enseignants'] ? `Enseignant : ${info['enseignant'] || info['enseignants']}` : '',
      info['td'] || info['groupe'] || info['groupes'] || info['promotion'] || info['promotions']
        ? `Groupe : ${info['td'] || info['groupe'] || info['groupes'] || info['promotion'] || info['promotions']}` : '',
      memo && memo !== subject ? `Mémo : ${memo}` : '',
      summary && !title.startsWith(summary) ? summary : '',
    ].filter(Boolean).join('\n').slice(0, 1000);
    const uid = String(v.uid || summary + start.toISOString()) + suffix;
    const ev = {
      id: 'hp-' + sha(uid).slice(0, 24),
      title: title.slice(0, 120),
      type: guessType(`${summary} ${kind} ${subject}`),
      date: s.date,
      start: allDay ? '08:00' : s.time,
      end: allDay ? '18:00' : (e.date === s.date ? e.time : '23:59'),
      location,
      hpInfo,
      hpStatus,
    };
    if (ev.end < ev.start) ev.end = ev.start;
    ev.hpHash = sha(JSON.stringify([ev.title, ev.type, ev.date, ev.start, ev.end, ev.location, ev.hpInfo, ev.hpStatus]));
    out.push(ev);
  };
  let rules = 0;
  for (const v of Object.values(data)) {
    if (out.length >= MAX_EVENTS) break;
    if (v.type !== 'VEVENT' || !v.start) continue;
    // Les cours annulés (STATUS:CANCELLED ou « Annulation : ») sont gardés et affichés comme annulés.
    if (v.rrule) {
      if (++rules > MAX_RULES) continue;
      const dur = (v.end ? +v.end : +v.start) - +v.start;
      for (const d of repeats(v.rrule, from, to)) push(v, d, new Date(+d + dur), '@' + d.toISOString());
    } else push(v, v.start, v.end);
  }
  return out;
}

/* ---------- Synchronisation d'un étudiant ---------- */
const inflight = new Map();

/**
 * Importe l'iCal d'un étudiant. Deux demandes simultanées partagent le même import,
 * et un import de moins de HP_MIN_GAP_SEC n'est pas relancé (sauf `force`, utilisé quand le lien change).
 */
export function syncUser(db, user, opts = {}) {
  const id = String(user._id);
  // Un nouveau lien n'attend pas le résultat de l'ancien : sinon il serait enregistré sans avoir été vérifié.
  if (inflight.has(id)) return opts.force ? inflight.get(id).then(() => syncUser(db, user, opts)) : inflight.get(id);
  if (!opts.force && user.hpLastSync && Date.now() - user.hpLastSync < minGapMs()) {
    return Promise.resolve({ ok: !user.hpError, skipped: true, count: user.hpCount || 0, changed: 0, error: user.hpError || undefined });
  }
  const p = runSync(db, user, opts).finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}

async function runSync(db, user, opts) {
  const users = db.collection('users');
  const events = db.collection('events');
  try {
    const text = await fetchIcs(user.hpUrl, opts);
    const incoming = toEvents(text);
    const existing = await events.find({ userId: user._id, source: 'hp' }, { projection: { id: 1, hpHash: 1, date: 1, deleted: 1, hpGone: 1 } }).toArray();
    const byId = new Map(existing.map((e) => [e.id, e]));
    const now = Date.now();
    const alarms = normAlarms(user.hpAlarms);
    const ops = [];
    const seen = new Set();
    for (const ev of incoming) {
      if (seen.has(ev.id)) continue;
      seen.add(ev.id);
      const old = byId.get(ev.id);
      // hpGone : retiré par l'import (et non masqué par l'étudiant). S'il revient dans Hyperplanning, on le réaffiche.
      if (old && old.hpHash === ev.hpHash && !old.hpGone) continue;
      const $set = { ...ev, source: 'hp', serverUpdatedAt: now, updatedAt: now };
      const update = old
        ? { $set: old.hpGone ? { ...$set, deleted: false, hpGone: false } : $set }
        : { $set, $setOnInsert: { notes: '', alarm: alarms.length ? alarms[alarms.length - 1] : null, alarms, repeat: 'none', until: '', skip: [], done: false, deleted: false } };
      ops.push({ updateOne: { filter: { userId: user._id, id: ev.id }, update, upsert: true } });
    }
    const today = new Date().toISOString().slice(0, 10);
    for (const old of existing) {
      if (!seen.has(old.id) && !old.deleted && old.date >= today) {
        ops.push({ updateOne: { filter: { userId: user._id, id: old.id }, update: { $set: { deleted: true, hpGone: true, serverUpdatedAt: now, updatedAt: now } } } });
      }
    }
    if (ops.length) await events.bulkWrite(ops, { ordered: false });
    await users.updateOne({ _id: user._id }, { $set: { hpLastSync: now, hpError: null, hpCount: seen.size } });
    return { ok: true, count: seen.size, changed: ops.length };
  } catch (err) {
    const message = err.name === 'TimeoutError' ? 'Hyperplanning ne répond pas (délai dépassé).' : err.message;
    await users.updateOne({ _id: user._id }, { $set: { hpLastSync: Date.now(), hpError: message } });
    return { ok: false, error: message };
  }
}

/** Relance régulière : chaque minute, importe les étudiants dont le dernier import date de plus de HP_REFRESH_MIN. */
export function startScheduler(db, { everyMs = 60e3, staleMs = refreshMs() } = {}) {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const list = await db.collection('users')
        .find({ hpUrl: { $type: 'string' }, $or: [{ hpLastSync: { $lt: Date.now() - staleMs } }, { hpLastSync: null }] })
        .sort({ hpLastSync: 1 }).limit(50).toArray();
      for (const u of list) await syncUser(db, u);
    } catch (e) {
      console.error('[hyperplanning] planificateur :', e.message);
    } finally {
      running = false;
    }
  };
  const t = setInterval(run, everyMs);
  t.unref?.();
  setTimeout(run, 5000).unref?.();
  return () => clearInterval(t);
}
