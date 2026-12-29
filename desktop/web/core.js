/*
 * Noyau partagé de Pocket Calendar : dates, récurrences, ajout rapide, alarmes et synchronisation.
 * Ce fichier est copié tel quel dans desktop/web/core.js et mobile/src/core.js
 * par `node scripts/sync-core.mjs` (à la racine). Modifie-le ici, pas dans les copies.
 */

/* ---------- Constantes ---------- */
export const TYPES = {
  cours: { label: 'Cours', alarms: [10] },
  sae: { label: 'Projet', alarms: [15] },
  rendu: { label: 'Échéance', alarms: [10080, 1440] },
  eval: { label: 'Examen', alarms: [10080, 60] },
  stage: { label: 'Travail', alarms: [60] },
  perso: { label: 'Perso', alarms: [30] },
};
export const ALARMS = [
  [null, 'Aucune'], [0, "À l'heure"], [5, '5 min avant'], [10, '10 min avant'], [15, '15 min avant'],
  [30, '30 min avant'], [60, '1 h avant'], [120, '2 h avant'], [1440, 'La veille (24 h avant)'], [10080, '1 semaine avant'],
];
export const MAX_ALARMS = 4;
/** Statut d'un cours Hyperplanning : 'annule', 'reporte', 'conge' (férié, vacances) ou ''. */
export const HP_STATUS = { annule: 'Annulé', reporte: 'Reporté', conge: 'Congé' };
export const hpStatusLabel = (ev) => (ev && HP_STATUS[ev.hpStatus]) || '';
/** Cours annulé ou reporté : il n'a pas lieu à cet horaire. */
export const isCancelled = (ev) => !!ev && (ev.hpStatus === 'annule' || ev.hpStatus === 'reporte');
/** Ne sonne pas et ne compte pas comme « prochain cours » : annulé, reporté, férié ou vacances. */
export const isInactive = (ev) => !!ev && !!HP_STATUS[ev.hpStatus];
const SHORT = { 0: "à l'heure", 1440: 'la veille', 10080: '1 semaine avant' };
export const alarmLabel = (a) => (ALARMS.find((x) => x[0] === a) || [a, a == null ? 'Aucune' : `${a} min avant`])[1];
/** Liste des rappels d'un événement (anciens événements : champ `alarm` unique). Triée du plus tôt au plus tard. */
export const alarmsOf = (ev) => {
  const raw = Array.isArray(ev.alarms) ? ev.alarms : (ev.alarm == null || ev.alarm === '' ? [] : [ev.alarm]);
  return [...new Set(raw.map(Number).filter((n) => Number.isFinite(n) && n >= 0))].sort((a, b) => b - a);
};
/** « 1 semaine avant + la veille » */
export const alarmsLabel = (ev) => {
  const l = alarmsOf(ev);
  if (!l.length) return 'Aucune alarme';
  return l.map((a) => SHORT[a] || alarmLabel(a).replace(' avant', '')).join(' + ') + (l.every((a) => SHORT[a]) ? '' : ' avant');
};
/** Ajoute ou retire un rappel de la liste. */
export const toggleAlarm = (list, a) => (list.includes(a) ? list.filter((x) => x !== a) : [...list, a].sort((x, y) => y - x).slice(0, MAX_ALARMS));
export const defaultAlarms = (type) => [...(TYPES[type]?.alarms || [])];
export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const MSHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const WD = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
export const WDS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

/* ---------- Dates ---------- */
export const pad = (n) => String(n).padStart(2, '0');
export const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
export const wdIdx = (d) => (d.getDay() + 6) % 7;
export const sow = (d) => addDays(d, -wdIdx(d));
export const today0 = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
export const toMin = (s) => { if (!s) return 0; const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
export const fmtMin = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const at = (k, min) => { const d = fromKey(k); d.setHours(Math.floor(min / 60), min % 60, 0, 0); return d; };
export const dayDiff = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 864e5);
export const isoWeek = (d) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y0) / 864e5 + 1) / 7); };
export const rel = (ms) => { const m = Math.round(ms / 60000); if (m < 1) return "moins d'une minute"; if (m < 60) return `${m} min`; const h = Math.floor(m / 60), mm = m % 60; if (h < 24) return mm ? `${h} h ${pad(mm)}` : `${h} h`; const d = Math.floor(h / 24), hh = h % 24; return hh ? `${d} j ${hh} h` : `${d} j`; };
export const niceDate = (k) => { const d = fromKey(k); const diff = Math.round((d - today0()) / 864e5); if (diff === 0) return "aujourd'hui"; if (diff === 1) return 'demain'; if (diff === -1) return 'hier'; return `${WDS[wdIdx(d)]} ${d.getDate()} ${MSHORT[d.getMonth()]}`; };
export const uid = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const snap = (m) => Math.round(m / 15) * 15;
export const isPoint = (o) => !o.allDay && o.e <= o.s;

/* ---------- Répétitions ---------- */
export const REPEATS = {
  none: 'Jamais', daily: 'Tous les jours', weekdays: 'Du lundi au vendredi', weekly: 'Chaque semaine',
  biweekly: 'Une semaine sur deux', monthly: 'Tous les mois',
};
export const isRepeating = (ev) => !!ev && !!ev.repeat && ev.repeat !== 'none';
/** « Une semaine sur deux, le mardi, jusqu'au 12 mars » */
export function repeatLabel(ev) {
  if (!isRepeating(ev) || !ev.date) return '';
  const d = fromKey(ev.date), u = ev.until ? fromKey(ev.until) : null;
  const on = ev.repeat === 'weekly' || ev.repeat === 'biweekly' ? `, le ${WD[wdIdx(d)]}` : ev.repeat === 'monthly' ? `, le ${d.getDate()}` : '';
  return `${REPEATS[ev.repeat] || REPEATS.weekly}${on}${u ? `, jusqu'au ${u.getDate()} ${MONTHS[u.getMonth()]}` : ''}`;
}
/** Journée entière : choisie à la main, ou férié et vacances d'Hyperplanning. */
export const isAllDay = (ev) => !!ev && ev.type !== 'rendu' && (!!ev.allDay || (ev.hpStatus === 'conge' && ev.start === '08:00' && ev.end === '18:00'));
/** « 09:00–11:00 », « 23:59 » pour une échéance, « Journée » pour une journée entière. */
export const timeLabel = (o) => (o.allDay ? 'Journée' : isPoint(o) ? fmtMin(o.s) : `${fmtMin(o.s)}–${fmtMin(o.e)}`);

/* ---------- Occurrences ---------- */
export const mk = (ev, k, s, e) => {
  const o = { ev, date: k, s, e, oid: ev.id + '|' + k };
  if (isAllDay(ev)) { o.allDay = true; o.day = isRepeating(ev) ? 0 : dayDiff(ev.date, k); }
  return o;
};
const WEEKLY = { weekly: 7, biweekly: 14 };

/** Occurrences des événements entre `from` (inclus) et `to` (exclu), triées. `hidden` : types masqués. */
export function occurrences(events, from, to, hidden) {
  const out = [], fk = key(from), tk = key(to);
  for (const ev of events) {
    if (ev.deleted || (hidden && hidden.has(ev.type))) continue;
    const s = toMin(ev.start), e = Math.max(toMin(ev.end || ev.start), s);
    if (isRepeating(ev)) {
      const first = fromKey(ev.date), skip = ev.skip || [];
      const add = (d) => { const k = key(d); if (d >= from && d >= first && d < to && (!ev.until || k <= ev.until) && !skip.includes(k)) out.push(mk(ev, k, s, e)); };
      if (ev.repeat === 'monthly') {
        // Le 31 n'existe pas partout : un mois sans ce jour est sauté.
        for (let y = Math.max(from.getFullYear() * 12 + from.getMonth(), first.getFullYear() * 12 + first.getMonth()); y <= to.getFullYear() * 12 + to.getMonth(); y++) {
          const d = new Date(Math.floor(y / 12), y % 12, first.getDate());
          if (d.getDate() === first.getDate()) add(d);
        }
      } else {
        const step = WEEKLY[ev.repeat] || 1;
        let d = first;
        if (d < from) d = addDays(d, Math.floor(Math.round((from - d) / 864e5) / step) * step);
        for (; d < to && (!ev.until || key(d) <= ev.until); d = addDays(d, step)) if (ev.repeat !== 'weekdays' || wdIdx(d) < 5) add(d);
      }
    } else if (isAllDay(ev) && ev.endDate > ev.date) {
      if (ev.date >= tk || ev.endDate < fk) continue;
      const last = fromKey(ev.endDate);
      for (let d = ev.date < fk ? from : fromKey(ev.date), n = 0; d < to && d <= last && n < 400; d = addDays(d, 1), n++) out.push(mk(ev, key(d), s, e));
    } else if (ev.date >= fk && ev.date < tk) out.push(mk(ev, ev.date, s, e));
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0) || a.s - b.s));
}

/* ---------- Modifier une série ---------- */
/**
 * Applique une modification à une séance (« one »), à celle-ci et aux suivantes (« next ») ou à toute la série (« all »).
 * `edited` porte la date choisie pour la séance `k`. Renvoie les événements à enregistrer.
 */
export function editSeries(base, edited, k, scope) {
  if (scope === 'one') {
    return [{ ...base, skip: [...new Set([...(base.skip || []), k])] }, { ...edited, id: uid(), repeat: 'none', until: '', skip: [] }];
  }
  if (scope === 'next' && k > base.date) {
    const shift = dayDiff(k, edited.date);
    return [{ ...base, until: key(addDays(fromKey(k), -1)) }, { ...edited, id: uid(), skip: (base.skip || []).filter((x) => x >= k).map((x) => key(addDays(fromKey(x), shift))) }];
  }
  const shift = dayDiff(k, edited.date);
  return [{ ...edited, id: base.id, date: key(addDays(fromKey(base.date), shift)), skip: (base.skip || []).map((x) => key(addDays(fromKey(x), shift))) }];
}
/** Suppression : renvoie la série raccourcie, ou null s'il faut tout supprimer. */
export function cutSeries(base, k, scope) {
  if (scope === 'one') return { ...base, skip: [...new Set([...(base.skip || []), k])] };
  if (scope === 'next' && k > base.date) return { ...base, until: key(addDays(fromKey(k), -1)) };
  return null;
}

/** Copie d'un événement, prête à être ajustée dans l'éditeur. */
export const duplicate = (ev, date) => ({
  id: uid(), title: ev.title, type: ev.type, date: date || ev.date, start: ev.start, end: ev.end, location: ev.location || '', notes: ev.notes || '',
  alarms: alarmsOf(ev), repeat: 'none', until: '', skip: [], done: false, allDay: isAllDay(ev), endDate: '',
});

/** Ce qui se passe déjà pendant le créneau d'un événement (le jour même), sans lui. */
export function conflicts(events, ev) {
  if (!ev.date || ev.type === 'rendu' || isAllDay(ev)) return [];
  const d = fromKey(ev.date), s = toMin(ev.start), e = toMin(ev.end);
  return occurrences(events, d, addDays(d, 1)).filter((o) => o.ev.id !== ev.id && !o.allDay && !isPoint(o) && !isInactive(o.ev) && o.s < e && s < o.e);
}

/* ---------- Recherche ---------- */
export const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Événements qui contiennent tous les mots : la prochaine séance de chacun, puis les plus récents déjà passés. */
export function searchEvents(events, text, { limit = 40 } = {}) {
  const words = fold(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const t = today0(), tk = key(t), next = [], past = [];
  for (const ev of events) {
    const hay = fold([ev.title, ev.location, ev.notes, ev.hpInfo, TYPES[ev.type]?.label].join(' '));
    if (ev.deleted || !words.every((w) => hay.includes(w))) continue;
    if (!isRepeating(ev) && !(ev.endDate > ev.date)) { (ev.date >= tk ? next : past).push(findOcc([ev], ev.id + '|' + ev.date)); continue; }
    const o = occurrences([ev], t, addDays(t, 400))[0];
    if (o) next.push(o); else past.push(findOcc([ev], ev.id + '|' + ev.date));
  }
  next.sort((a, b) => a.date.localeCompare(b.date) || a.s - b.s);
  past.sort((a, b) => b.date.localeCompare(a.date) || b.s - a.s);
  return [...next, ...past].slice(0, limit);
}

/* ---------- Visios et liens ---------- */
const MEET = /(^|\.)(teams\.microsoft\.com|teams\.live\.com|zoom\.us|meet\.google\.com|webex\.com|whereby\.com|meet\.jit\.si|discord\.gg|discord\.com|gotomeeting\.com)$|(^|\.)(bbb|visio|webconf|rendez-vous)\./;
/** Lien d'un événement : la visio d'abord, sinon le premier lien https. { url, host, meeting } ou null. */
export function linkOf(ev) {
  const found = [];
  for (const m of [ev.location, ev.notes, ev.hpInfo].join(' ').matchAll(/https:\/\/[^\s<>"'`]+/gi)) {
    try {
      const u = new URL(m[0].replace(/[).,;:!?\]]+$/, ''));
      const host = u.hostname.toLowerCase();
      // « https://zoom.us@pirate.fr » n'est pas Zoom.
      if (!host || u.username || u.password) continue;
      found.push({ url: u.href, host: host.replace(/^www\./, ''), meeting: MEET.test(host) });
    } catch { /* pas une adresse */ }
  }
  return found.find((l) => l.meeting) || found[0] || null;
}

/* ---------- Jours fériés ---------- */
const holidayCache = {};
export function holidays(year) {
  if (holidayCache[year]) return holidayCache[year];
  // Dimanche de Pâques (algorithme de Meeus).
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  const easter = new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1);
  const out = {
    [`${year}-01-01`]: "Jour de l'An", [`${year}-05-01`]: 'Fête du Travail', [`${year}-05-08`]: 'Victoire 1945', [`${year}-07-14`]: 'Fête nationale',
    [`${year}-08-15`]: 'Assomption', [`${year}-11-01`]: 'Toussaint', [`${year}-11-11`]: 'Armistice', [`${year}-12-25`]: 'Noël',
  };
  for (const [days, name] of [[1, 'Lundi de Pâques'], [39, 'Ascension'], [50, 'Lundi de Pentecôte']]) { const kk = key(addDays(easter, days)); out[kk] = out[kk] ? `${out[kk]}, ${name}` : name; }
  holidayCache[year] = out;
  return out;
}
export const holidayOf = (k) => holidays(Number(k.slice(0, 4)))[k] || '';

/* ---------- Fichiers .ics ---------- */
const icsText = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsDate = (k) => k.replace(/-/g, '');
const icsTime = (k, m) => `${icsDate(k)}T${fmtMin(m).replace(':', '')}00`;
// Une ligne fait 75 octets au plus ; coupée à 60 caractères au plus, les accents ont de la place.
const icsFold = (l) => { const c = [...l]; let out = '', n = 0; for (const x of c) { const w = x.codePointAt(0) < 128 ? 1 : x.codePointAt(0) < 2048 ? 2 : x.codePointAt(0) < 65536 ? 3 : 4; if (n + w > 74) { out += '\r\n '; n = 1; } out += x; n += w; } return out; };
const ICS_RULE = { daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY', biweekly: 'FREQ=WEEKLY;INTERVAL=2', monthly: 'FREQ=MONTHLY' };

/** Agenda complet au format iCalendar, lu par Google Agenda, Outlook, Apple Calendrier et Notion Calendar. */
export function toIcs(events, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pocket Calendar//FR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Pocket Calendar'];
  for (const ev of events) {
    if (ev.deleted || ev.demo) continue;
    const s = toMin(ev.start), e = Math.max(toMin(ev.end || ev.start), s), all = isAllDay(ev);
    let first = ev.date;
    // Une série « du lundi au vendredi » peut commencer un week-end : le fichier part de la première vraie séance.
    if (ev.repeat === 'weekdays') while (wdIdx(fromKey(first)) > 4) first = key(addDays(fromKey(first), 1));
    out.push('BEGIN:VEVENT', `UID:${ev.id}@pocket-calendar`, `DTSTAMP:${stamp}`, `SUMMARY:${icsText(ev.title)}`);
    if (all) out.push(`DTSTART;VALUE=DATE:${icsDate(first)}`, `DTEND;VALUE=DATE:${icsDate(key(addDays(fromKey(!isRepeating(ev) && ev.endDate > first ? ev.endDate : first), 1)))}`);
    else { out.push(`DTSTART:${icsTime(first, s)}`); if (e > s) out.push(`DTEND:${icsTime(first, e)}`); }
    if (isRepeating(ev)) {
      out.push(`RRULE:${ICS_RULE[ev.repeat] || ICS_RULE.weekly}${ev.until ? `;UNTIL=${icsDate(ev.until)}${all ? '' : 'T235959'}` : ''}`);
      if (ev.skip?.length) out.push(all ? `EXDATE;VALUE=DATE:${ev.skip.map(icsDate).join(',')}` : `EXDATE:${ev.skip.map((k) => icsTime(k, s)).join(',')}`);
    }
    if (ev.location) out.push(`LOCATION:${icsText(ev.location)}`);
    const desc = [ev.notes, ev.hpInfo].filter(Boolean).join('\n');
    if (desc) out.push(`DESCRIPTION:${icsText(desc)}`);
    out.push(`CATEGORIES:${icsText(TYPES[ev.type]?.label)}`);
    if (isCancelled(ev)) out.push('STATUS:CANCELLED');
    for (const a of isInactive(ev) ? [] : alarmsOf(ev)) out.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(ev.title)}`, `TRIGGER:-PT${a}M`, 'END:VALARM');
    out.push('END:VEVENT');
  }
  out.push('END:VCALENDAR');
  return out.map(icsFold).join('\r\n') + '\r\n';
}

/** Heure locale d'un instant exprimé dans un fuseau nommé. */
function fromZone(y, mo, d, h, mi, zone) {
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    const want = Date.UTC(y, mo - 1, d, h, mi);
    let t = want;
    for (let i = 0; i < 2; i++) { const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, Number(x.value)])); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }
    return new Date(t);
  } catch { return new Date(y, mo - 1, d, h, mi); }
}
function icsWhen(value, params = {}) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{0,2}(Z)?)?$/.exec(String(value).trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1970 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31 || Number(m[4] || 0) > 23 || Number(m[5] || 0) > 59) return null;
  if (m[4] == null) return { k: key(new Date(y, mo - 1, d)), min: 0, all: true };
  const [h, mi] = [Number(m[4]), Number(m[5])];
  const t = m[6] ? new Date(Date.UTC(y, mo - 1, d, h, mi)) : params.TZID ? fromZone(y, mo, d, h, mi, params.TZID) : new Date(y, mo - 1, d, h, mi);
  return { k: key(t), min: t.getHours() * 60 + t.getMinutes(), all: false };
}
const hash = (s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
const icsUntext = (s) => s.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));
export const MAX_IMPORT = 1000;

function icsRepeat(rule) {
  const r = Object.fromEntries(rule.toUpperCase().split(';').map((x) => x.split('=')));
  const n = Number(r.INTERVAL || 1), days = (r.BYDAY || '').split(',').filter(Boolean).sort().join();
  const odd = Object.keys(r).some((k) => !['FREQ', 'INTERVAL', 'BYDAY', 'UNTIL', 'COUNT', 'WKST', 'BYMONTHDAY'].includes(k));
  let repeat = 'none';
  if (odd) repeat = 'none';
  else if (n === 1 && days === 'FR,MO,TH,TU,WE' && (r.FREQ === 'WEEKLY' || r.FREQ === 'DAILY')) repeat = 'weekdays';
  else if (r.FREQ === 'DAILY' && n === 1 && !days) repeat = 'daily';
  else if (r.FREQ === 'WEEKLY' && n <= 2 && /^([A-Z]{2})?$/.test(days)) repeat = n === 2 ? 'biweekly' : 'weekly';
  else if (r.FREQ === 'MONTHLY' && n === 1 && !days && !/[,-]/.test(r.BYMONTHDAY || '')) repeat = 'monthly';
  return { repeat, count: Number(r.COUNT) || 0, until: r.UNTIL || '' };
}

/**
 * Lit un fichier .ics. Renvoie { events, simplified, ignored } ; le même fichier importé deux fois met à jour au lieu de doubler.
 * simplified : répétitions trop particulières pour l'appli, réduites à leur première séance.
 */
export function fromIcs(text) {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error("Ce fichier n'est pas un calendrier .ics.");
  if (text.length > 5e6) throw new Error('Ce fichier est trop volumineux (5 Mo au plus).');
  const found = [];
  let cur = null, inner = 0, ignored = 0, simplified = 0;
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (/^BEGIN:VEVENT$/i.test(line)) { cur = { alarms: [], ex: [] }; inner = 0; continue; }
    if (!cur) continue;
    if (/^END:VEVENT$/i.test(line)) { found.push(cur); cur = null; continue; }
    if (/^BEGIN:/i.test(line)) { inner++; continue; }
    if (/^END:/i.test(line)) { inner--; continue; }
    const m = /^([A-Za-z-]+)((?:;[^:;="]+=(?:"[^"]*"|[^:;"]*))*):(.*)$/.exec(line);
    if (!m) continue;
    const name = m[1].toUpperCase();
    const params = Object.fromEntries([...m[2].matchAll(/;([^=]+)=(?:"([^"]*)"|([^;]*))/g)].map((x) => [x[1].toUpperCase(), x[2] ?? x[3]]));
    if (inner) {
      const a = name === 'TRIGGER' && /^-?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(m[3].trim());
      if (a && (m[3].trim()[0] === '-' || /^P(T0+[HMS]|0D)/.test(m[3].trim()))) cur.alarms.push(Math.min(10080, (Number(a[1]) || 0) * 10080 + (Number(a[2]) || 0) * 1440 + (Number(a[3]) || 0) * 60 + (Number(a[4]) || 0)));
    } else if (name === 'EXDATE') cur.ex.push(...m[3].split(',').map((v) => icsWhen(v, params)?.k).filter(Boolean));
    else if (name === 'DTSTART' || name === 'DTEND' || name === 'RECURRENCE-ID') cur[name] = icsWhen(m[3], params);
    else if (!(name in cur) && ['UID', 'SUMMARY', 'LOCATION', 'DESCRIPTION', 'RRULE', 'STATUS', 'CATEGORIES'].includes(name)) cur[name] = m[3];
  }
  const events = [], series = new Map();
  for (const v of found) {
    const s = v.DTSTART;
    if (!s || events.length >= MAX_IMPORT || (/^CANCELLED$/i.test(v.STATUS || '') && !v['RECURRENCE-ID'])) { ignored++; continue; }
    const uidText = v.UID || `${v.SUMMARY}${s.k}${s.min}`, rid = v['RECURRENCE-ID'];
    // Séance déplacée d'une série : retirée de la série, ajoutée à part.
    if (rid) { const b = series.get(uidText); if (b) b.skip.push(rid.k); else ignored += 0; if (/^CANCELLED$/i.test(v.STATUS || '')) continue; }
    const own = /^([A-Za-z0-9_.:-]{1,60})@pocket-calendar$/.exec(uidText);
    let e = v.DTEND, all = s.all, endDate = '';
    if (all) { const last = e && e.k > s.k ? key(addDays(fromKey(e.k), -1)) : s.k; endDate = last > s.k ? last : ''; } else if (e && e.k > s.k) {
      // Plus d'une journée : affiché comme tel. Une soirée qui passe minuit s'arrête à 23:59.
      if (dayDiff(s.k, e.k) > 1 || e.min > s.min) { all = true; endDate = e.k; } else e = { k: s.k, min: 1439 };
    }
    const title = icsUntext(v.SUMMARY || '').trim().slice(0, 120) || 'Sans titre';
    const label = fold(icsUntext(v.CATEGORIES || ''));
    let type = Object.keys(TYPES).find((k) => fold(TYPES[k].label) === label) || (own ? 'perso' : guess(title));
    const point = !all && (!e || e.k < s.k || (e.k === s.k && e.min <= s.min));
    if (type === 'rendu' && !point) type = 'perso';
    const rep = v.RRULE && !rid ? icsRepeat(v.RRULE) : { repeat: 'none' };
    if (v.RRULE && !rid && rep.repeat === 'none') simplified++;
    if (rep.repeat !== 'none' && endDate) { rep.repeat = 'none'; simplified++; }
    const start = all ? '08:00' : fmtMin(s.min);
    const ev = {
      id: (own && !own[1].startsWith('hp-') ? own[1] : 'ics-' + hash(uidText)) + (rid ? '.' + rid.k : ''), title, type,
      date: s.k, start, end: all ? '18:00' : type === 'rendu' ? start : fmtMin(point ? Math.min(1439, s.min + 60) : e.min),
      location: icsUntext(v.LOCATION || '').replace(/\s+/g, ' ').trim().slice(0, 80), notes: icsUntext(v.DESCRIPTION || '').trim().slice(0, 1000),
      alarms: [...new Set(v.alarms)].sort((a, b) => b - a).slice(0, MAX_ALARMS), repeat: rep.repeat, until: '', skip: [...new Set(v.ex)].slice(0, 300), done: false, allDay: all, endDate,
    };
    if (!all && type !== 'rendu' && ev.end <= ev.start) { if (s.min >= 1439) ev.start = '23:58'; ev.end = '23:59'; }
    if (rep.repeat !== 'none') {
      if (rep.until) ev.until = icsWhen(rep.until)?.k || '';
      if (rep.count > 0) { const l = occurrences([{ ...ev, skip: [], until: '' }], fromKey(ev.date), addDays(fromKey(ev.date), 3700)); ev.until = (l[Math.min(rep.count, l.length) - 1] || { date: ev.date }).date; }
      series.set(uidText, ev);
    } else ev.skip = [];
    events.push(ev);
  }
  return { events, simplified, ignored };
}

export function findOcc(events, oid) {
  const i = oid.lastIndexOf('|');
  const id = oid.slice(0, i), k = oid.slice(i + 1);
  const ev = events.find((e) => e.id === id && !e.deleted);
  if (!ev) return null;
  const s = toMin(ev.start);
  return mk(ev, k, s, Math.max(toMin(ev.end || ev.start), s));
}

/** Colonnes pour les événements qui se chevauchent dans une journée : ajoute lane (colonne) et n (nb de colonnes). */
export function layoutDay(arr) {
  arr.sort((a, b) => a.s - b.s || b.e - a.e);
  let cluster = [], end = -1;
  const flush = () => { const n = Math.max(...cluster.map((o) => o.lane)) + 1; cluster.forEach((o) => { o.n = n; }); cluster = []; };
  for (const o of arr) {
    const oe = isPoint(o) ? o.s + 30 : Math.max(o.e, o.s + 20);
    if (cluster.length && o.s >= end) { flush(); end = -1; }
    const ends = [];
    cluster.forEach((c) => { ends[c.lane] = Math.max(ends[c.lane] || 0, c._e); });
    let lane = 0;
    while (ends[lane] != null && ends[lane] > o.s) lane++;
    o.lane = lane; o._e = oe; cluster.push(o); end = Math.max(end, oe);
  }
  if (cluster.length) flush();
  return arr;
}

/** Prochain événement (en cours ou à venir) dans les 21 jours. */
export function nextOccurrence(events, hidden, now = Date.now()) {
  const t = today0();
  return occurrences(events, t, addDays(t, 21), hidden).find((o) => {
    if (o.allDay) return false;
    const st = at(o.date, o.s).getTime(), en = at(o.date, o.e).getTime();
    if (isInactive(o.ev)) return false;
    return isPoint(o) ? st > now && !o.ev.done : en > now;
  }) || null;
}

/** Échéances et examens à venir (non terminés). */
export function upcomingDeadlines(events, days = 45, now = Date.now()) {
  const t = today0();
  return occurrences(events, t, addDays(t, days)).filter((o) => (o.ev.type === 'rendu' || o.ev.type === 'eval') && !o.ev.done && !isInactive(o.ev) && at(o.date, o.s).getTime() > now);
}

/** Alarmes à programmer : { key, fireAt, occ } entre maintenant et `days` jours. */
export function upcomingAlarms(events, days = 14, now = Date.now()) {
  const t = today0();
  const out = [];
  // La fenêtre d'occurrences va plus loin que l'horizon : un rappel « 1 semaine avant » vise un événement 7 jours plus tard.
  for (const o of occurrences(events, addDays(t, -1), addDays(t, days + 9))) {
    // Sur plusieurs jours, seul le premier sonne.
    if (o.ev.done || isInactive(o.ev) || o.day > 0) continue;
    for (const a of alarmsOf(o.ev)) {
      const fireAt = at(o.date, o.s).getTime() - a * 60000;
      if (fireAt < now - 10 * 60000 || fireAt > now + days * 864e5) continue;
      out.push({ key: `${o.oid}@${a}@${o.ev.start}`, fireAt, lead: a, occ: o });
    }
  }
  return out.sort((x, y) => x.fireAt - y.fireAt);
}

/* ---------- Ajout rapide en langage naturel ---------- */
const KW = {
  rendu: ['rendu', 'rendre', 'deadline', 'dépôt', 'depot', 'livrable', 'remise', 'échéance', 'echeance', 'facture', 'payer'],
  eval: ['partiel', 'exam', 'examen', 'éval', 'eval', 'évaluation', 'evaluation', 'soutenance', 'oral', 'qcm', 'contrôle', 'controle', 'ds'],
  sae: ['saé', 'sae', 'projet'],
  stage: ['stage', 'alternance', 'entretien', 'entreprise', 'agence', 'tuteur', 'travail', 'réunion', 'reunion', 'client', 'bureau'],
  cours: ['cm', 'td', 'tp', 'cours', 'amphi', 'anglais', 'ressource'],
};
/** Type deviné d'après les mots d'un titre. */
export function guess(title) {
  const words = String(title).toLowerCase().split(/[\s,.;:!?()'’]+/).filter(Boolean);
  return ['rendu', 'eval', 'sae', 'stage', 'cours'].find((k) => words.some((w) => KW[k].includes(w))) || 'perso';
}
const QUICK_REPEAT = [
  [/\s(?:une\ssemaine\ssur\sdeux|toutes\sles\s(?:2|deux)\ssemaines|tous\sles\s15\sjours)\s/i, 'biweekly'],
  [/\s(?:tous\sles\sjours\souvr[ée]s|du\slundi\sau\svendredi|en\ssemaine)\s/i, 'weekdays'],
  [/\s(?:tous\sles\sjours|chaque\sjour)\s/i, 'daily'],
  [/\s(?:tous\sles\smois|chaque\smois)\s/i, 'monthly'],
  [/\s(?:toutes\sles\ssemaines|chaque\ssemaine)\s/i, 'weekly'],
];
/** « demain », « 12/03 », « vendredi » seuls : la date (AAAA-MM-JJ), sinon null. */
export function parseDateOnly(txt, now = new Date()) {
  if (!txt.trim() || /\d\s?[h:]/.test(txt)) return null;
  const p = parseQuick(txt.trim() + ' zzz', now);
  return p.title === 'Zzz' && p.dated ? p.date : null;
}
export function parseQuick(txt, now = new Date()) {
  let s = ' ' + txt.trim() + ' ';
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let date = null, start = null, end = null, loc = '', alarm;
  const rm = (re) => { const m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; };
  let m, repeat = 'none', allDay = false, endDate = '';
  for (const [re, r] of QUICK_REPEAT) if (repeat === 'none' && rm(re)) repeat = r;
  // « tous les mardis », « chaque mardi » : le jour reste dans la phrase, il donne la première date.
  if ((m = s.match(/\s(?:tous\sles|chaque)\s(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?\s/i))) { s = s.replace(m[0], ` ${m[1]} `); if (repeat === 'none') repeat = 'weekly'; }
  if (rm(/\s(?:toute\sla\sjourn[ée]e|journ[ée]e\senti[èe]re)\s/i)) allDay = true;
  if ((m = s.match(/\sdu\s(\d{1,2})\/(\d{1,2})\sau\s(\d{1,2})\/(\d{1,2})\s/i))) {
    s = s.replace(m[0], ` ${m[1]}/${m[2]} `); allDay = true;
    let y = t.getFullYear(); if (new Date(y, m[2] - 1, m[1]) < t) y++;
    const a = new Date(y, m[2] - 1, m[1]); let b = new Date(y, m[4] - 1, m[3]); if (b < a) b = new Date(y + 1, m[4] - 1, m[3]);
    if (b > a) endDate = key(b);
  }
  if (rm(/\s(aujourd'hui|aujourd’hui|auj)\s/i)) date = t;
  else if (rm(/\sapr[eè]s[- ]demain\s/i)) date = addDays(t, 2);
  else if (rm(/\sdemain\s/i)) date = addDays(t, 1);
  else if ((m = rm(/\s(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(\s+prochain)?\s/i))) { const i = WD.indexOf(m[1].toLowerCase()); let diff = (i - wdIdx(t) + 7) % 7; if (m[2]) diff = diff || 7; date = addDays(t, diff); }
  else if ((m = rm(/\s(?:le\s)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s/i))) { const y = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : t.getFullYear(); date = new Date(y, Number(m[2]) - 1, Number(m[1])); if (!m[3] && date < t) date = new Date(y + 1, Number(m[2]) - 1, Number(m[1])); }
  else if ((m = rm(/\sle\s(\d{1,2})(?:er)?(?:\s(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre))?\s/i))) {
    const mo = m[2] ? MONTHS.indexOf(m[2].toLowerCase().replace('fevrier', 'février').replace('aout', 'août').replace('decembre', 'décembre')) : t.getMonth();
    date = new Date(t.getFullYear(), mo, Number(m[1]));
    if (date < t) date = m[2] ? new Date(t.getFullYear() + 1, mo, Number(m[1])) : new Date(t.getFullYear(), t.getMonth() + 1, Number(m[1]));
  }
  if ((m = rm(/\s(?:rappel|alarme)\s(\d+)\s?(min|h|j|sem|semaines?)?(?:\savant)?\s/i))) { const n = Number(m[1]); const u = (m[2] || '').toLowerCase(); alarm = u === 'h' ? n * 60 : u === 'j' ? n * 1440 : u.startsWith('sem') ? n * 10080 : n; alarm = Math.min(alarm, 10080); }
  if ((m = rm(/\s(?:de\s|à\s|a\s)?(\d{1,2})\s?[h:]\s?(\d{2})?\s*(?:-|–|à|a|jusqu'à)\s*(\d{1,2})\s?[h:]\s?(\d{2})?\s/i))) { if (+m[1] < 24 && +m[3] < 24) { start = +m[1] * 60 + (+m[2] || 0); end = +m[3] * 60 + (+m[4] || 0); } }
  else if ((m = rm(/\s(?:à\s|a\s|vers\s|pour\s)?(\d{1,2})\s?[h:]\s?(\d{2})?\s/i))) { if (+m[1] < 24) start = +m[1] * 60 + (+m[2] || 0); }
  if ((m = rm(/\s((?:salle|amphi|labo|bâtiment|batiment)\s+[\wÀ-ÿ.-]+)\s/i))) loc = m[1].charAt(0).toUpperCase() + m[1].slice(1);
  else if ((m = rm(/\s@(\S+)\s/))) loc = m[1];
  const type = guess(s);
  if (type === 'rendu') { allDay = false; endDate = ''; }
  if (allDay) { start = 480; end = 1080; }
  let title = s.replace(/\s+/g, ' ').trim();
  title = title ? title.charAt(0).toUpperCase() + title.slice(1) : TYPES[type].label;
  const dated = !!date;
  if (!date) date = t;
  if (repeat === 'weekdays') while (wdIdx(date) > 4) date = addDays(date, 1);
  if (start == null) {
    if (type === 'rendu') start = 23 * 60 + 59;
    else if (key(date) === key(t)) start = Math.min(22 * 60, Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 60) * 60);
    else start = 9 * 60;
  }
  if (end == null || end <= start) end = type === 'rendu' ? start : Math.min(start + 60, 23 * 60 + 59);
  if (type === 'rendu') end = start;
  return { id: uid(), title: title.slice(0, 120), type, date: key(date), start: fmtMin(start), end: fmtMin(end), location: loc, notes: '', alarms: alarm !== undefined ? [alarm] : allDay ? [] : defaultAlarms(type), repeat: endDate ? 'none' : repeat, until: '', skip: [], done: false, allDay, endDate, dated };
}

/** Valide un événement avant enregistrement. Renvoie un message d'erreur ou null. */
export function validateEvent(ev) {
  if (!ev.title || !ev.title.trim()) return "Donne un intitulé à l'événement.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ev.date || '')) return 'Choisis une date.';
  if (!/^\d{2}:\d{2}$/.test(ev.start || '')) return 'Choisis une heure de début.';
  if (isAllDay(ev) && ev.endDate && ev.endDate < ev.date) return 'Le dernier jour doit suivre le premier.';
  if (!isAllDay(ev) && ev.type !== 'rendu' && toMin(ev.end) <= toMin(ev.start)) return "L'heure de fin doit être après le début.";
  if (isRepeating(ev) && ev.until && ev.until < ev.date) return 'La fin de la répétition doit être après la date de début.';
  return null;
}

const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
/**
 * Événement reçu du serveur ou relu du stockage, ramené à des valeurs connues ; null s'il est inutilisable.
 * L'affichage peut ainsi se fier au type, aux dates et aux heures, même face à un serveur hostile ou plus récent.
 */
export function cleanEvent(e) {
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !e.id || e.id.length > 120) return null;
  const updatedAt = Number(e.updatedAt) || 1;
  if (e.deleted) return { ...e, updatedAt };
  if (!DATE_RE.test(e.date) || !TIME_RE.test(e.start)) return null;
  const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  return {
    ...e, updatedAt, title: text(e.title, 200) || 'Sans titre', type: Object.hasOwn(TYPES, e.type) ? e.type : 'perso',
    end: TIME_RE.test(e.end) ? e.end : e.start, location: text(e.location, 200), notes: text(e.notes, 2000), hpInfo: text(e.hpInfo, 2000),
    hpStatus: Object.hasOwn(HP_STATUS, e.hpStatus) ? e.hpStatus : '', repeat: Object.hasOwn(REPEATS, e.repeat) ? e.repeat : 'none',
    until: DATE_RE.test(e.until) ? e.until : '', endDate: DATE_RE.test(e.endDate) ? e.endDate : '', allDay: !!e.allDay, done: !!e.done,
    skip: Array.isArray(e.skip) ? e.skip.filter((d) => DATE_RE.test(d)) : [], alarms: alarmsOf(e).slice(0, MAX_ALARMS),
  };
}

/* ---------- Synchronisation avec l'API ---------- */
const KEYS = { token: 'agenda:token', user: 'agenda:user', events: 'agenda:events', lastSync: 'agenda:lastSync', outbox: 'agenda:outbox', apiUrl: 'agenda:apiUrl' };
const USER_FIELDS = ['id', 'title', 'type', 'date', 'start', 'end', 'location', 'notes', 'alarms', 'repeat', 'until', 'skip', 'done', 'allDay', 'endDate', 'updatedAt'];
const HP_FIELDS = ['notes', 'alarms', 'done', 'updatedAt'];

/**
 * Moteur de synchronisation « hors ligne d'abord ».
 * storage : { getItem(k), setItem(k, v), removeItem(k) } (localStorage ou AsyncStorage, synchrone ou non).
 * Chaque appareil garde tout en local ; les changements partent dans une file d'envoi rejouée dès que le réseau revient.
 * Conflits : la modification la plus récente (updatedAt) gagne.
 *
 * Le serveur n'est pas interrogé en boucle : les événements et leurs alarmes sont déjà sur l'appareil. On synchronise
 * au lancement, à la sortie de veille, au retour dans l'app et après chaque modification.
 */
const MINUTE = 60e3;
/** App laissée ouverte sans qu'on y revienne : une synchro de temps en temps, pour les alarmes créées ailleurs. */
const IDLE_SYNC = 6 * 60 * MINUTE;
const MAX_RETRY = 30 * MINUTE;
/** Horloge arrêtée plus longtemps que ça : l'appareil sort de veille. */
const SLEPT = 5 * MINUTE;

export function createSync({ storage, defaultApiUrl = '', fetchImpl = (...a) => fetch(...a), onChange = () => {}, onStatus = () => {}, onAuthLost = () => {} }) {
  const st = { token: null, user: null, events: new Map(), lastSync: 0, outbox: {}, apiUrl: defaultApiUrl, status: 'local', error: null };
  let flushing = null, timer = null, persistT = null;
  let syncing = 0, syncedAt = 0, fails = 0, due = Infinity, tickAt = 0;
  const retryLater = () => { due = Date.now() + Math.min(MAX_RETRY, MINUTE * 2 ** fails); fails = Math.min(fails + 1, 5); };

  const read = async (k, d) => { try { const v = await storage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const write = (k, v) => { try { return storage.setItem(k, JSON.stringify(v)); } catch { /* stockage plein ou indisponible */ } };
  const persist = () => {
    clearTimeout(persistT);
    persistT = setTimeout(() => {
      write(KEYS.events, [...st.events.values()]);
      write(KEYS.outbox, st.outbox);
      write(KEYS.lastSync, st.lastSync);
    }, 120);
  };
  const setStatus = (s, err = null) => { st.status = s; st.error = err; onStatus(s, err); };
  const changed = () => { persist(); onChange(api.list()); };
  const base = () => (st.apiUrl || '').replace(/\/+$/, '');

  async function request(method, path, body) {
    if (!base()) throw Object.assign(new Error("Adresse du serveur manquante. Renseigne-la dans les réglages."), { status: 0 });
    // Mot de passe et jeton ne partent jamais en clair (http reste possible pour un serveur de test sur cet appareil).
    if (!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:|\/|$))/i.test(base())) throw Object.assign(new Error("L'adresse du serveur doit commencer par https://"), { status: 0 });
    let res;
    try {
      res = await fetchImpl(base() + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(st.token ? { Authorization: 'Bearer ' + st.token } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw Object.assign(new Error('Serveur injoignable. Tes changements sont gardés et seront envoyés plus tard.'), { status: 0, offline: true });
    }
    let data = {};
    try { data = await res.json(); } catch { /* corps vide */ }
    if (res.status === 401 && st.token) { await api.logout(true); onAuthLost(); }
    if (!res.ok) throw Object.assign(new Error(data.error || `Erreur ${res.status}`), { status: res.status, twoFactor: !!data.twoFactor });
    return data;
  }

  const payload = (ev) => {
    const f = ev.source === 'hp' ? HP_FIELDS : USER_FIELDS;
    const o = {};
    f.forEach((k) => { if (ev[k] !== undefined) o[k] = ev[k]; });
    o.alarms = alarmsOf(ev);
    o.alarm = o.alarms.length ? o.alarms[o.alarms.length - 1] : null; // champ unique conservé pour les anciennes versions
    return o;
  };

  const api = {
    state: st,
    async init() {
      st.token = await read(KEYS.token, null);
      st.user = await read(KEYS.user, null);
      st.lastSync = await read(KEYS.lastSync, 0);
      st.outbox = await read(KEYS.outbox, {});
      st.apiUrl = (await read(KEYS.apiUrl, null)) || defaultApiUrl;
      const saved = await read(KEYS.events, []);
      (Array.isArray(saved) ? saved : []).map(cleanEvent).forEach((e) => e && st.events.set(e.id, e));
      setStatus(st.token ? 'idle' : 'local');
      onChange(api.list());
      return api;
    },
    list: () => [...st.events.values()].filter((e) => !e.deleted),
    get: (id) => st.events.get(id),
    isLoggedIn: () => !!st.token,
    hasLocalData: () => st.events.size > 0,
    async setApiUrl(url) { st.apiUrl = url.trim(); await write(KEYS.apiUrl, st.apiUrl); },

    /**
     * Connexion ou création de compte. Si le compte a la double authentification, le premier essai
     * échoue avec err.twoFactor = true : redemander avec `code` (appli ou code de secours).
     */
    async login(email, password, register = false, code = '') {
      const r = await request('POST', register ? '/auth/register' : '/auth/login', { email, password, ...(code ? { code } : {}) });
      st.token = r.token; st.user = r.user; st.lastSync = 0;
      await write(KEYS.token, st.token); await write(KEYS.user, st.user);
      // Les événements créés hors connexion partent vers le compte.
      [...st.events.values()].forEach((e) => { if (e.source !== 'hp' && !e.demo) st.outbox[e.id] = { op: e.deleted ? 'del' : 'put' }; });
      persist();
      await api.sync();
      return st.user;
    },

    /* Double authentification. Activer ou couper ferme les sessions des autres appareils :
       le serveur renvoie un nouveau jeton pour celui-ci. */
    /** Renvoie { secret, otpauthUrl, qrSvg } pour configurer l'appli d'authentification. */
    twoFactorSetup: (password) => request('POST', '/me/2fa/setup', { password }),
    /** Valide le premier code et renvoie les codes de secours (à montrer une seule fois). */
    async twoFactorEnable(code) {
      const r = await request('POST', '/me/2fa/enable', { code });
      st.token = r.token; st.user = r.user;
      await write(KEYS.token, st.token); await write(KEYS.user, st.user);
      return r.recoveryCodes;
    },
    async twoFactorDisable(password, code) {
      const r = await request('POST', '/me/2fa/disable', { password, code });
      st.token = r.token; st.user = r.user;
      await write(KEYS.token, st.token); await write(KEYS.user, st.user);
      return st.user;
    },

    async logout(keepData = false) {
      st.token = null; st.user = null; st.lastSync = 0;
      if (!keepData) { st.events.clear(); st.outbox = {}; }
      await storage.removeItem(KEYS.token); await storage.removeItem(KEYS.user);
      setStatus('local');
      changed();
    },

    save: (ev) => api.saveMany([ev])[0],
    /** Plusieurs événements d'un coup (import, série coupée en deux) : un seul affichage, un seul envoi. */
    saveMany(list) {
      const out = list.map((ev) => {
        const prev = st.events.get(ev.id);
        const next = { ...prev, ...ev, deleted: false, demo: false, updatedAt: Math.max(Date.now(), (prev?.updatedAt || 0) + 1) };
        st.events.set(next.id, next);
        st.outbox[next.id] = { op: 'put' };
        return next;
      });
      changed(); api.flush();
      return out;
    },
    /** Remet la liste dans l'état d'avant : `before` est rétabli, le reste de `list` est retiré. */
    revert(list, before) {
      const keep = new Set(before.map((e) => e.id));
      for (const { id } of list) {
        const e = st.events.get(id);
        if (keep.has(id) || !e) continue;
        st.events.set(id, { ...e, deleted: true, updatedAt: Math.max(Date.now(), e.updatedAt + 1) });
        st.outbox[id] = { op: 'del' };
      }
      api.saveMany(before);
    },
    remove(id) {
      const prev = st.events.get(id);
      if (!prev) return null;
      if (prev.demo) { st.events.delete(id); changed(); return prev; }
      st.events.set(id, { ...prev, deleted: true, updatedAt: Math.max(Date.now(), prev.updatedAt + 1) });
      st.outbox[id] = { op: 'del' };
      changed(); api.flush();
      return prev;
    },
    /** Ajoute des événements d'exemple, jamais envoyés au serveur. */
    seedDemo(list) { list.forEach((e) => st.events.set(e.id, { ...e, demo: true, updatedAt: 1 })); changed(); },
    clearDemo() { [...st.events.values()].forEach((e) => { if (e.demo) st.events.delete(e.id); }); changed(); },
    hasDemo: () => [...st.events.values()].some((e) => e.demo),

    async flush() {
      if (!st.token) return;
      if (flushing) return flushing;
      flushing = (async () => {
        // Relue à chaque tour : une modification faite pendant un envoi part aussi.
        for (let id; (id = Object.keys(st.outbox)[0]) !== undefined;) {
          const ev = st.events.get(id), item = st.outbox[id];
          const sent = () => { if (st.outbox[id] === item) delete st.outbox[id]; };
          if (!ev || ev.demo) { delete st.outbox[id]; continue; }
          try {
            if (item.op === 'del') await request('DELETE', `/events/${encodeURIComponent(id)}?updatedAt=${ev.updatedAt}`);
            else {
              const r = await request('PUT', `/events/${encodeURIComponent(id)}`, payload(ev));
              const back = cleanEvent(r.event);
              if (back?.id === id && (back.updatedAt >= (st.events.get(id)?.updatedAt || 0) || (!r.applied && st.outbox[id] === item))) st.events.set(id, back);
            }
            sent();
          } catch (e) {
            if (e.offline || e.status === 0 || e.status >= 500) { setStatus('offline', e.message); if (!syncing) retryLater(); break; }
            if (e.status === 401) break;
            sent();
            setStatus('error', e.message);
          }
        }
        changed();
      })().finally(() => { flushing = null; });
      return flushing;
    },
    /** refreshHp : demande au serveur de réimporter Hyperplanning tout de suite (à l'ouverture de l'app). */
    async pull({ refreshHp = false } = {}) {
      if (!st.token) return;
      const r = await request('GET', `/events?since=${st.lastSync ? st.lastSync - 1 : 0}${refreshHp ? '&refreshHp=1' : ''}`);
      if (!st.lastSync) {
        // Première synchro : on garde seulement les événements locaux encore en attente d'envoi.
        for (const [id, e] of st.events) if (!st.outbox[id] && !e.demo) st.events.delete(id);
      }
      for (const raw of Array.isArray(r.events) ? r.events : []) {
        const remote = cleanEvent(raw);
        if (!remote) continue;
        const local = st.events.get(remote.id);
        if (local && st.outbox[remote.id] && local.updatedAt > remote.updatedAt) continue;
        if (remote.deleted) st.events.delete(remote.id); else st.events.set(remote.id, remote);
      }
      st.lastSync = r.serverTime;
      if (r.user) { st.user = r.user; write(KEYS.user, st.user); }
      changed();
    },
    async sync(opts = {}) {
      if (!st.token) return;
      setStatus('syncing');
      syncing++;
      try {
        await api.flush();
        await api.pull(opts);
        syncedAt = Date.now();
        if (!Object.keys(st.outbox).length) { fails = 0; due = syncedAt + IDLE_SYNC; } else retryLater();
        if (st.status === 'syncing') setStatus('ok');
      } catch (e) {
        retryLater();
        setStatus(e.offline || e.status === 0 ? 'offline' : 'error', e.message);
      } finally { syncing--; }
    },
    /** Au retour dans l'app. Passer d'une fenêtre à l'autre ne relance pas une synchro qui vient de finir. */
    async wake() {
      if (!syncing && Date.now() - syncedAt >= MINUTE) await api.sync({ refreshHp: true });
    },
    /** Synchronise tout de suite. Ensuite, l'horloge est locale : elle n'appelle le serveur que si une synchro est due. */
    start() {
      clearInterval(timer);
      tickAt = Date.now();
      timer = setInterval(() => {
        const now = Date.now(), slept = now - tickAt > SLEPT;
        tickAt = now;
        if (!syncing && (slept || now >= due)) api.sync({ refreshHp: slept });
      }, MINUTE);
      return api.sync({ refreshHp: true });
    },
    stop() { clearInterval(timer); due = Infinity; },

    async setHyperplanning(url) {
      const r = await request('PUT', '/me/hyperplanning', { url: url || null });
      st.user = r.user; write(KEYS.user, st.user);
      await api.pull();
      return r;
    },
    async syncHyperplanning() {
      const r = await request('POST', '/me/hyperplanning/sync');
      await api.pull();
      return r;
    },
    /** Applique les mêmes alarmes à tous les cours Hyperplanning (et aux prochains importés). */
    async setHpAlarms(alarms) {
      const r = await request('PUT', '/me/hyperplanning/alarms', { alarms });
      st.user = r.user; write(KEYS.user, st.user);
      await api.pull();
      return r;
    },
    async deleteAccount(password) { await request('DELETE', '/me', { password }); await api.logout(); },
  };
  return api;
}

/* ---------- Exemples (premier lancement sans compte) ---------- */
export function makeDemo() {
  const M = sow(today0()), k = (n) => key(addDays(M, n)), until = key(addDays(M, 7 * 8)), from = addDays(M, -14);
  const id = (t, d) => 'demo-' + t.replace(/\W+/g, '').slice(0, 14) + d;
  const w = (t, ty, dd, s, e, loc, notes = '') => ({ id: id(t, dd), title: t, type: ty, date: key(addDays(from, dd)), start: s, end: e, location: loc, notes, alarms: defaultAlarms(ty), repeat: 'weekly', until, skip: [], done: false });
  const o = (t, ty, dd, s, e, loc, notes = '') => ({ id: id(t, dd), title: t, type: ty, date: k(dd), start: s, end: e, location: loc, notes, alarms: defaultAlarms(ty), repeat: 'none', until: '', skip: [], done: false });
  return [
    w('Point d\'équipe', 'stage', 0, '09:30', '10:30', 'Visio Teams'),
    w('Refonte du site', 'sae', 0, '14:00', '16:30', 'Bureau', 'Avancement avec le client tous les 15 jours'),
    w('Cours d\'anglais', 'cours', 1, '12:30', '13:30', 'Salle 108'),
    w('Atelier photo', 'cours', 2, '18:00', '20:00', 'Studio'),
    w('Refonte du site', 'sae', 3, '10:00', '12:00', 'Bureau'),
    w('Course à pied', 'perso', 3, '18:30', '19:30', 'Parc'),
    o('Déjeuner avec Léa', 'perso', 1, '14:00', '15:00', 'Centre-ville'),
    o('Rendez-vous client', 'stage', 2, '14:30', '15:30', 'Agence', 'Montrer trois pistes'),
    o('Envoyer le devis', 'rendu', 4, '18:00', '18:00', '', 'Avec les délais et les conditions'),
    o('Dentiste', 'perso', 4, '11:00', '11:30', 'Cabinet'),
    o('Anniversaire de Tom', 'perso', 5, '19:00', '23:00', 'Chez Tom'),
    o('Payer le loyer', 'rendu', 8, '12:00', '12:00', ''),
    o('Examen d\'anglais', 'eval', 10, '10:00', '12:00', 'Centre d\'examen', 'Pièce d\'identité'),
    o('Dossier de l\'assurance', 'rendu', 12, '18:00', '18:00', ''),
  ];
}
