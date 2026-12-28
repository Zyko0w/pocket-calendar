import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  occurrences, editSeries, cutSeries, conflicts, searchEvents, linkOf, holidays, toIcs, fromIcs, parseQuick, parseDateOnly,
  upcomingAlarms, nextOccurrence, repeatLabel, duplicate, validateEvent, isAllDay, fromKey, addDays, key, today0, cleanEvent, createSync,
} from '../../shared/core.js';

const ev = (o) => ({ id: 'a', title: 'TD', type: 'cours', date: '2026-11-02', start: '09:00', end: '11:00', location: '', notes: '', alarms: [], repeat: 'none', until: '', skip: [], done: false, updatedAt: 1, ...o });
const dates = (e, from, to) => occurrences([].concat(e), fromKey(from), fromKey(to)).map((o) => o.date.slice(5));

test('répétitions', () => {
  assert.deepEqual(dates(ev({ repeat: 'weekly' }), '2026-11-01', '2026-11-20'), ['11-02', '11-09', '11-16']);
  assert.deepEqual(dates(ev({ repeat: 'biweekly' }), '2026-11-09', '2026-12-05'), ['11-16', '11-30']);
  assert.deepEqual(dates(ev({ repeat: 'daily', until: '2026-11-04', skip: ['2026-11-03'] }), '2026-10-01', '2026-12-01'), ['11-02', '11-04']);
  assert.deepEqual(dates(ev({ repeat: 'weekdays' }), '2026-11-06', '2026-11-11'), ['11-06', '11-09', '11-10']);
  // Le 31 : seulement les mois qui en ont un.
  assert.deepEqual(dates(ev({ date: '2026-01-31', repeat: 'monthly' }), '2026-01-01', '2026-08-01'), ['01-31', '03-31', '05-31', '07-31']);
  // Autour des changements d'heure (29 mars et 25 octobre 2026).
  assert.equal(dates(ev({ date: '2026-03-01', repeat: 'daily' }), '2026-03-20', '2026-04-10').length, 21);
  assert.deepEqual(dates(ev({ date: '2026-03-02', repeat: 'biweekly' }), '2026-10-20', '2026-11-12'), ['10-26', '11-09']);
  assert.equal(repeatLabel(ev({ repeat: 'biweekly', until: '2027-03-12' })), "Une semaine sur deux, le lundi, jusqu'au 12 mars");
});

test('journées entières', () => {
  const trip = ev({ allDay: true, endDate: '2026-11-05', start: '08:00', end: '18:00', alarms: [60] });
  assert.deepEqual(dates(trip, '2026-11-04', '2026-11-20'), ['11-04', '11-05']);
  assert.deepEqual(dates(trip, '2026-11-06', '2026-11-20'), []);
  const now = fromKey('2026-11-01').getTime();
  assert.equal(isAllDay(ev({ hpStatus: 'conge', start: '08:00', end: '18:00' })), true);
  const t = key(today0()), soon = ev({ allDay: true, date: key(addDays(today0(), 1)), endDate: key(addDays(today0(), 4)), alarms: [60], start: '08:00', end: '18:00' });
  assert.equal(upcomingAlarms([soon]).length, 1, 'une seule alarme pour plusieurs jours');
  assert.equal(nextOccurrence([soon]), null);
  assert.ok(now && t);
  assert.match(validateEvent({ ...trip, endDate: '2026-11-01' }), /dernier jour/);
});

test('modifier une séance, les suivantes ou toute la série', () => {
  const s = ev({ repeat: 'weekly', skip: ['2026-11-16'] });
  const all = (list) => dates(list, '2026-11-01', '2026-12-08');
  assert.deepEqual(all(s), ['11-02', '11-09', '11-23', '11-30', '12-07']);
  assert.deepEqual(all(editSeries(s, { ...s, date: '2026-11-10' }, '2026-11-09', 'one')), ['11-02', '11-10', '11-23', '11-30', '12-07']);
  const next = editSeries(s, { ...s, date: '2026-11-10', start: '14:00' }, '2026-11-09', 'next');
  assert.deepEqual(all(next), ['11-02', '11-10', '11-24', '12-01']);
  assert.notEqual(next[0].id, next[1].id);
  assert.deepEqual(all(editSeries(s, { ...s, date: '2026-11-10' }, '2026-11-09', 'all')), ['11-03', '11-10', '11-24', '12-01']);
  assert.deepEqual(all(cutSeries(s, '2026-11-23', 'next')), ['11-02', '11-09']);
  assert.equal(cutSeries(s, '2026-11-02', 'next'), null);
  assert.deepEqual(all(cutSeries(s, '2026-11-09', 'one')), ['11-02', '11-23', '11-30', '12-07']);
});

test('conflits, copie et recherche', () => {
  const a = ev({}), b = ev({ id: 'b', title: 'Réunion SAÉ', start: '10:30', end: '12:00' }), c = ev({ id: 'c', start: '11:00', end: '12:00' });
  assert.deepEqual(conflicts([a, b, c], a).map((o) => o.ev.id), ['b']);
  assert.equal(conflicts([a, ev({ id: 'd', hpStatus: 'annule' })], a).length, 0);
  assert.notEqual(duplicate(a).id, a.id);
  const later = ev({ id: 'z', title: 'Soutenance Éclair', date: key(addDays(today0(), 9)) });
  assert.deepEqual(searchEvents([a, b, later], 'eclair').map((o) => o.ev.id), ['z']);
  assert.deepEqual(searchEvents([a, b, later], 'reunion sae').map((o) => o.ev.id), ['b']);
  assert.equal(searchEvents([a], '  ').length, 0);
});

test('liens de visio', () => {
  const l = (notes) => linkOf(ev({ notes }));
  assert.deepEqual([l('Doc https://moodle.fr/x puis https://teams.microsoft.com/l/abc.').host, l('https://teams.microsoft.com/l/abc.').url], ['teams.microsoft.com', 'https://teams.microsoft.com/l/abc']);
  assert.equal(l('voir https://moodle.univ.fr/cours').meeting, false);
  for (const bad of ['http://zoom.us/j/1', 'javascript:alert(1)', 'https://zoom.us@pirate.fr/j', 'file:///c:/x', '']) assert.equal(l(bad), null, bad);
  assert.equal(l('https://zoom.us.pirate.fr/j').meeting, false);
  assert.equal(l('https://notzoom.us/j').meeting, false);
});

test('jours fériés', () => {
  const h = holidays(2027);
  assert.equal(h['2027-03-29'], 'Lundi de Pâques');
  assert.equal(h['2027-05-06'], 'Ascension');
  assert.equal(h['2027-05-17'], 'Lundi de Pentecôte');
  assert.equal(Object.keys(h).length, 11);
});

test('ajout rapide : répétitions et journées', () => {
  const now = new Date(2026, 10, 4, 10); // mercredi
  const q = (t) => parseQuick(t, now);
  const pick = (t) => { const p = q(t); return [p.title, p.date, p.repeat, p.allDay, p.endDate]; };
  assert.deepEqual(pick('TD anglais tous les mardis 14h-16h'), ['TD anglais', '2026-11-10', 'weekly', false, '']);
  assert.deepEqual(pick('Sport une semaine sur deux jeudi 18h'), ['Sport', '2026-11-05', 'biweekly', false, '']);
  assert.deepEqual(pick('Loyer tous les mois le 5'), ['Loyer', '2026-11-05', 'monthly', false, '']);
  assert.deepEqual(pick('Voyage du 12/12 au 15/12'), ['Voyage', '2026-12-12', 'none', true, '2026-12-15']);
  assert.deepEqual(pick('Portes ouvertes samedi toute la journée'), ['Portes ouvertes', '2026-11-07', 'none', true, '']);
  assert.equal(q('Rendu SAÉ vendredi 18h').type, 'rendu');
  assert.deepEqual([parseDateOnly('12/12', now), parseDateOnly('demain', now), parseDateOnly('anglais', now), parseDateOnly('demain 14h', now)], ['2026-12-12', '2026-11-05', null, null]);
});

test('export puis import .ics', () => {
  const list = [
    ev({ id: 'r1', title: 'Émission ; radio, « live » \\ test '.trim() + ' é'.repeat(40), notes: 'ligne 1\nligne 2', repeat: 'biweekly', until: '2027-01-11', skip: ['2026-11-16'], alarms: [1440, 10] }),
    ev({ id: 'r2', title: 'Voyage', type: 'perso', allDay: true, start: '08:00', end: '18:00', endDate: '2026-11-05' }),
    ev({ id: 'r3', title: 'Rendu', type: 'rendu', start: '23:59', end: '23:59' }),
    ev({ id: 'r4', repeat: 'weekdays', date: '2026-11-07' }), ev({ id: 'r5', repeat: 'monthly', type: 'stage' }), ev({ id: 'r6', repeat: 'daily' }),
  ];
  const text = toIcs(list);
  for (const l of text.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, l);
  const { events: back, simplified } = fromIcs(text);
  assert.equal(simplified, 0);
  assert.equal(back.length, list.length);
  back.forEach((b, i) => {
    const a = list[i];
    for (const k of ['id', 'title', 'type', 'start', 'end', 'notes', 'repeat', 'until', 'skip']) assert.deepEqual(b[k], a[k], `${a.id}.${k}`);
    assert.deepEqual(b.alarms, a.alarms);
    assert.deepEqual(dates(b, '2026-11-01', '2027-02-01'), dates(a, '2026-11-01', '2027-02-01'), a.id);
  });
});

test("import .ics d'autres agendas", () => {
  const wrap = (s) => `BEGIN:VCALENDAR\nVERSION:2.0\n${s}\nEND:VCALENDAR`;
  const one = (s) => fromIcs(wrap(`BEGIN:VEVENT\nUID:u1\n${s}\nEND:VEVENT`));
  // 14 h à New York le 5 novembre = 20 h à Paris ; le test compare des instants, quel que soit le fuseau de la machine.
  const e = one('SUMMARY:Call\nDTSTART;TZID=America/New_York:20261105T140000\nDTEND;TZID=America/New_York:20261105T150000').events[0];
  const d = new Date(Date.UTC(2026, 10, 5, 19)); 
  assert.equal(e.start, `${String(d.getHours()).padStart(2, '0')}:00`);
  assert.equal(one('SUMMARY:C\nDTSTART:20261102T090000\nDTEND:20261102T100000\nRRULE:FREQ=WEEKLY;COUNT=3').events[0].until, '2026-11-16');
  const odd = one('SUMMARY:C\nDTSTART:20261102T090000\nDTEND:20261102T100000\nRRULE:FREQ=MONTHLY;BYDAY=2MO');
  assert.deepEqual([odd.events[0].repeat, odd.simplified], ['none', 1]);
  // Séance déplacée d'une série.
  const moved = fromIcs(wrap('BEGIN:VEVENT\nUID:s\nSUMMARY:S\nDTSTART:20261102T090000\nDTEND:20261102T100000\nRRULE:FREQ=WEEKLY;COUNT=3\nEND:VEVENT\nBEGIN:VEVENT\nUID:s\nRECURRENCE-ID:20261109T090000\nSUMMARY:S\nDTSTART:20261110T090000\nDTEND:20261110T100000\nEND:VEVENT'));
  assert.deepEqual(dates(moved.events, '2026-11-01', '2026-12-01'), ['11-02', '11-10', '11-16']);
  // Deux imports du même fichier : mêmes identifiants, donc pas de doublon.
  assert.equal(one('SUMMARY:C\nDTSTART:20261102T090000').events[0].id, one('SUMMARY:C\nDTSTART:20261102T090000').events[0].id);
  // Fichiers abîmés ou hostiles.
  assert.throws(() => fromIcs('bonjour'));
  assert.equal(one('SUMMARY:C\nDTSTART:99999999T999999').events.length, 0);
  assert.equal(one('SUMMARY:C').ignored, 1);
  const hp = fromIcs(wrap('BEGIN:VEVENT\nUID:hp-abc@pocket-calendar\nSUMMARY:C\nDTSTART:20261102T090000\nEND:VEVENT')).events[0];
  assert.ok(!hp.id.startsWith('hp-'), 'identifiant réservé au serveur');
  const t = Date.now();
  assert.equal(fromIcs(wrap(Array.from({ length: 20000 }, (_, i) => `BEGIN:VEVENT\nUID:${i}\nSUMMARY:x\nDTSTART:19700101T090000\nRRULE:FREQ=DAILY;COUNT=999999999\nEND:VEVENT`).join('\n'))).events.length, 1000);
  fromIcs(wrap('BEGIN:VEVENT\nX' + ';A=B'.repeat(200000) + '\nEND:VEVENT'));
  fromIcs('BEGIN:VCALENDAR' + 'https://'.repeat(300000));
  assert.ok(Date.now() - t < 6000, `${Date.now() - t} ms`);
});

test('événements piégés envoyés par un serveur', async () => {
  const X = '"><img src=x onerror=alert(1)>';
  const c = cleanEvent({ ...ev({}), type: X, repeat: X, hpStatus: X, until: X, endDate: X, end: X, skip: [X, '2026-11-09'], alarms: [X, 10], title: { a: 1 }, updatedAt: X });
  assert.deepEqual([c.type, c.repeat, c.hpStatus, c.until, c.endDate, c.end, c.skip, c.alarms, c.title, c.updatedAt], ['perso', 'none', '', '', '', '09:00', ['2026-11-09'], [10], 'Sans titre', 1]);
  assert.equal(cleanEvent(ev({ type: 'constructor' })).type, 'perso');
  for (const bad of [null, 'x', {}, ev({ id: 5 }), ev({ date: X }), ev({ start: '25:00' }), ev({ date: '2026-13-01' })]) assert.equal(cleanEvent(bad), null);
  assert.deepEqual(cleanEvent(ev({ hpInfo: '', hpStatus: '', endDate: '', allDay: false })), ev({ hpInfo: '', hpStatus: '', endDate: '', allDay: false }));
  // Le mot de passe et le jeton ne partent jamais en http.
  let sent = 0;
  const s = createSync({ storage: { getItem: () => null, setItem() {}, removeItem() {} }, defaultApiUrl: 'http://pirate.fr', fetchImpl: async () => { sent++; return new Response('{}'); } });
  for (const u of ['http://pirate.fr', 'http://localhost.pirate.fr', 'http://127.0.0.1.pirate.fr', 'http://localhost@pirate.fr', 'ftp://x']) { await s.setApiUrl(u); await assert.rejects(s.login('a@b.fr', 'motdepasse')); }
  assert.equal(sent, 0);
});
