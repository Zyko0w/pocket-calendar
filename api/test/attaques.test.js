import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connect, close } from '../src/db.js';
import { createApp } from '../src/app.js';
import dns from 'node:dns';
import { toEvents, fetchIcs, isPublicIp, publicLookup } from '../src/hyperplanning.js';
import { hotp, stepAt } from '../src/totp.js';

/* Attaques contre l'API, rejouées à chaque passage des tests. */

let mongo, server, base, db;
before(async () => {
  if (!process.env.MONGO_TEST_URI) mongo = await MongoMemoryServer.create();
  db = await connect(process.env.MONGO_TEST_URI || mongo.getUri(), 'attaques_' + Date.now());
  const fetchImpl = async () => new Response('BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR', { status: 200 });
  server = createApp(db, { jwtSecret: 'x'.repeat(32), authLimit: 1000, hpOptions: { fetchImpl } }).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await close(); await mongo?.stop(); });

const call = async (method, path, body, token) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const account = async (email) => (await call('POST', '/auth/register', { email, password: 'motdepasse' })).body.token;
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10).replaceAll('-', '');
const ics = (events) => `BEGIN:VCALENDAR\nVERSION:2.0\n${events.join('\n')}\nEND:VCALENDAR`;
const event = (i, start, rule = '') => `BEGIN:VEVENT\nUID:x-${i}\nDTSTART:${start}T080000Z\nDTEND:${start}T090000Z\nSUMMARY:Cours ${i}\n${rule ? rule + '\n' : ''}END:VEVENT`;

test('un calendrier piégé ne bloque pas le serveur', () => {
  const minutes = Array.from({ length: 60 }, (_, i) => i).join(',');
  const rules = [
    'RRULE:FREQ=SECONDLY',
    'RRULE:FREQ=MINUTELY',
    `RRULE:FREQ=DAILY;BYHOUR=1,2,3,4,5,6,7,8;BYMINUTE=${minutes};BYSECOND=${minutes}`,
    'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30',
  ];
  for (const rule of rules) {
    for (const start of [day(1), '19000101']) {
      const t = Date.now();
      const n = toEvents(ics([event(1, start, rule)])).length;
      assert.ok(Date.now() - t < 1500, `${rule} (${start}) : ${Date.now() - t} ms`);
      assert.ok(n <= 500, `${rule} : ${n} cours`);
    }
  }
  const t = Date.now();
  const many = toEvents(ics(Array.from({ length: 20000 }, (_, i) => event(i, day(1), 'RRULE:FREQ=DAILY'))));
  assert.ok(many.length <= 3000, `${many.length} cours importés`);
  assert.ok(Date.now() - t < 5000, `${Date.now() - t} ms`);
  // Un vrai cours hebdomadaire est toujours compris.
  assert.equal(toEvents(ics([event(1, day(1), 'RRULE:FREQ=WEEKLY;COUNT=5')])).length, 5);
});

test('des codes essayés en même temps ne contournent pas le blocage', async () => {
  let token = await account('course@iut.fr');
  const { secret } = (await call('POST', '/me/2fa/setup', { password: 'motdepasse' }, token)).body;
  token = (await call('POST', '/me/2fa/enable', { code: hotp(secret, stepAt()) }, token)).body.token;
  assert.ok(token);
  const good = [-1, 0, 1, 2].map((d) => hotp(secret, stepAt() + d));
  const bad = Array.from({ length: 60 }, (_, i) => String(100000 + i)).filter((c) => !good.includes(c));
  await Promise.all(bad.map((code) => call('POST', '/auth/login', { email: 'course@iut.fr', password: 'motdepasse', code })));
  const u = await db.collection('users').findOne({ email: 'course@iut.fr' });
  assert.ok(u.totpLockedUntil > Date.now(), 'compte non bloqué après 60 codes faux simultanés');
  // Bloqué, même avec le bon code.
  const r = await call('POST', '/auth/login', { email: 'course@iut.fr', password: 'motdepasse', code: hotp(secret, stepAt() + 1) });
  assert.equal(r.status, 401);
});

test("la durée de la connexion ne dit pas si un compte existe", async () => {
  await account('connu@iut.fr');
  const time = async (email) => {
    const t = [];
    for (let i = 0; i < 7; i++) { const s = performance.now(); await call('POST', '/auth/login', { email, password: 'mauvais-mdp' }); t.push(performance.now() - s); }
    return t.sort((a, b) => a - b)[3];
  };
  const known = await time('connu@iut.fr'), unknown = await time('inconnu@iut.fr');
  assert.ok(unknown > known / 3, `${known.toFixed(1)} ms contre ${unknown.toFixed(1)} ms`);
});

test('un compte ne remplit pas la base', async () => {
  const token = await account('plein@iut.fr');
  const { _id } = await db.collection('users').findOne({ email: 'plein@iut.fr' });
  await db.collection('events').insertMany(Array.from({ length: 10000 }, (_, i) => ({ userId: _id, id: 'e' + i, title: 'x', updatedAt: 1, serverUpdatedAt: 1 })));
  const ev = { title: 'Trop', type: 'cours', date: '2026-11-05', start: '08:00', end: '09:00', updatedAt: Date.now() };
  assert.equal((await call('PUT', '/events/nouveau', ev, token)).status, 409);
  assert.equal((await call('PUT', '/events/e1', ev, token)).status, 200);
});

test("le serveur ne sert pas de relais pour marteler un site", async () => {
  const token = await account('relais@iut.fr');
  let last;
  for (let i = 0; i < 40; i++) last = await call('PUT', '/me/hyperplanning', { url: 'https://victime.example/x.ics?' + i }, token);
  assert.equal(last.status, 429);
});

test("les données d'un autre compte restent hors de portée", async () => {
  const a = await account('a@iut.fr'), b = await account('b@iut.fr');
  const ev = { title: 'Privé', type: 'cours', date: '2026-11-05', start: '08:00', end: '09:00', updatedAt: Date.now() };
  await call('PUT', '/events/secret', ev, a);
  assert.equal((await call('GET', '/events', undefined, b)).body.events.length, 0);
  assert.equal((await call('DELETE', '/events/secret', undefined, b)).body.applied, false);
  assert.equal((await call('GET', '/events', undefined, a)).body.events.length, 1);
  for (const body of [{ email: { $gt: '' }, password: { $gt: '' } }, { email: 'a@iut.fr', password: { $ne: null } }]) assert.equal((await call('POST', '/auth/login', body)).status, 400);
  const none = 'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.' + Buffer.from(JSON.stringify({ sub: '0'.repeat(24), sv: 0 })).toString('base64url') + '.';
  assert.equal((await call('GET', '/me', undefined, none)).status, 401);
});

test("une session volée ne verrouille ni n'efface le compte", async () => {
  const token = await account('vole@iut.fr');
  for (const password of [undefined, 'mauvais-mdp', { $ne: null }]) {
    assert.ok([400, 403].includes((await call('POST', '/me/2fa/setup', { password }, token)).status));
    assert.ok([400, 403].includes((await call('DELETE', '/me', { password }, token)).status));
  }
  assert.equal((await call('GET', '/me', undefined, token)).status, 200);
  assert.equal((await call('DELETE', '/me', { password: 'motdepasse' }, token)).status, 200);
  assert.equal((await call('GET', '/me', undefined, token)).status, 401);
});

test("l'import ne se connecte qu'à une adresse publique", async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '100.64.0.1', '198.18.0.1', '192.0.0.8', '0.0.0.0', '255.255.255.255', '::1', '::', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001::1', 'fe80::1', 'fec0::1', 'fd00::1', 'ff02::1', '2001:db8::1']) assert.equal(isPublicIp(ip), false, ip);
  for (const ip of ['8.8.8.8', '193.49.96.10', '2606:4700:4700::1111', '2001:660:3305::1']) assert.equal(isPublicIp(ip), true, ip);
  // La résolution utilisée par la connexion elle-même refuse les adresses internes, quoi qu'ait dit une résolution précédente.
  const real = dns.lookup;
  try {
    for (const list of [[{ address: '127.0.0.1', family: 4 }], [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.1', family: 4 }], []]) {
      dns.lookup = (_h, _o, cb) => cb(null, list);
      await assert.rejects(new Promise((ok, no) => publicLookup('pirate.example', { all: true }, (e, r) => (e ? no(e) : ok(r)))));
      await assert.rejects(fetchIcs('https://pirate.example/x.ics'), /Adresse non autorisée/);
    }
  } finally { dns.lookup = real; }
  for (const h of ['127.0.0.1', '[::1]', '[::ffff:7f00:1]', '2130706433', '0x7f.1']) await assert.rejects(fetchIcs(`https://${h}/x.ics`), /Adresse non autorisée/, h);
});

test("un appareil à l'heure fausse ne bloque pas les modifications", async () => {
  const token = await account('futur@iut.fr');
  const ev = { title: 'Futur', type: 'cours', date: '2026-11-05', start: '08:00', end: '09:00' };
  const r = await call('PUT', '/events/f', { ...ev, updatedAt: 9e15 }, token);
  assert.ok(r.body.event.updatedAt <= Date.now() + 6 * 60e3);
});

test("une ancienne version de l'appli n'efface pas les nouveaux champs", async () => {
  const token = await account('ancien@iut.fr');
  const ev = { title: 'Voyage', type: 'perso', date: '2026-11-05', start: '08:00', end: '18:00' };
  assert.equal((await call('PUT', '/events/v', { ...ev, allDay: true, endDate: '2026-11-08', updatedAt: Date.now() }, token)).status, 200);
  const r = await call('PUT', '/events/v', { ...ev, title: 'Voyage à Lyon', updatedAt: Date.now() + 5 }, token);
  assert.deepEqual([r.body.event.title, r.body.event.allDay, r.body.event.endDate], ['Voyage à Lyon', true, '2026-11-08']);
  assert.equal((await call('PUT', '/events/w', { ...ev, allDay: true, endDate: '2026-11-01', updatedAt: Date.now() }, token)).status, 400);
  assert.equal((await call('PUT', '/events/x', { ...ev, repeat: 'biweekly', updatedAt: Date.now() }, token)).status, 200);
});
