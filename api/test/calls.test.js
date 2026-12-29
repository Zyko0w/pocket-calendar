// Le serveur n'est appelé que quand il le faut : les données et les alarmes sont déjà sur l'appareil.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSync } from '../../shared/core.js';

const MIN = 60e3;
const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
const ev = (id, title) => ({ id, title, type: 'cours', date: '2026-11-10', start: '10:00', end: '12:00', alarms: [10], repeat: 'none', skip: [], done: false });

async function device(t) {
  t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: 1.8e12 });
  const m = new Map([['agenda:token', '"jeton"']]), calls = [], net = { down: false, hold: null };
  const sync = await createSync({
    storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } },
    defaultApiUrl: 'http://localhost',
    fetchImpl: async (url, { method, body }) => {
      calls.push(method + ' ' + url.slice(16));
      if (net.hold) await net.hold;
      if (net.down) throw new Error('coupé');
      const data = method === 'GET' ? { events: [], serverTime: Date.now() } : { applied: true, event: body && { ...JSON.parse(body) } };
      return { ok: true, status: 200, json: async () => data };
    },
  }).init();
  const pass = async (minutes) => { for (let i = 0; i < minutes; i++) { t.mock.timers.tick(MIN); await settle(); } };
  const count = () => calls.splice(0).length;
  return { sync, calls, net, pass, count, t };
}

test('une synchro au lancement, puis plus rien pendant des heures', async (t) => {
  const d = await device(t);
  await d.sync.start();
  assert.equal(d.count(), 1);
  await d.pass(5 * 60);
  assert.equal(d.count(), 0, 'rien en boucle');
  await d.pass(61);
  assert.equal(d.count(), 1, 'une seule après 6 h');
  d.sync.stop();
  await d.pass(24 * 60);
  assert.equal(d.count(), 0, "rien après l'arrêt");
});

test('retour dans l\'app et sortie de veille', async (t) => {
  const d = await device(t);
  await d.sync.start(); d.count();
  await d.sync.wake();
  assert.equal(d.count(), 0, 'synchro toute fraîche');
  await d.pass(2); await d.sync.wake();
  assert.deepEqual(d.calls.splice(0).map((c) => c.includes('refreshHp=1')), [true]);
  t.mock.timers.setTime(Date.now() + 60 * MIN); await settle(); await d.pass(1);
  assert.equal(d.count(), 1, 'une synchro après la veille');
  d.sync.stop();
});

test('une modification part tout de suite', async (t) => {
  const d = await device(t);
  await d.sync.start(); d.count();
  d.sync.save(ev('a', 'Un')); await settle();
  assert.deepEqual(d.calls.splice(0), ['PUT /events/a']);
  d.sync.stop();
});

test('serveur coupé : nouveaux essais de plus en plus espacés, puis envoi', async (t) => {
  const d = await device(t);
  await d.sync.start(); d.count();
  d.net.down = true;
  d.sync.save(ev('a', 'Un')); await settle(); d.count();
  await d.pass(180);
  const tries = d.count();
  assert.ok(tries >= 6 && tries <= 24, 'essais en 3 h : ' + tries);
  d.net.down = false;
  await d.pass(31);
  assert.deepEqual(Object.keys(d.sync.state.outbox), [], 'envoyé au retour du serveur');
  assert.equal(d.sync.state.status, 'ok');
  d.count(); await d.pass(60);
  assert.equal(d.count(), 0);
  d.sync.stop();
});

test('modifié ou ajouté pendant un envoi : tout part', async (t) => {
  const d = await device(t);
  await d.sync.start(); d.count();
  let free; d.net.hold = new Promise((ok) => { free = ok; });
  d.sync.save(ev('a', 'Avant')); await settle();
  t.mock.timers.tick(10);
  d.sync.save(ev('a', 'Après')); d.sync.save(ev('b', 'Autre'));
  d.net.hold = null; free(); await settle();
  assert.deepEqual(d.calls.splice(0), ['PUT /events/a', 'PUT /events/a', 'PUT /events/b']);
  assert.equal(d.sync.get('a').title, 'Après');
  assert.deepEqual(d.sync.state.outbox, {});
  d.sync.stop();
});
