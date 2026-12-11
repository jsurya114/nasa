import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getStatus, startOnboarding } from '../services/payments/everee/driverOnboarding.js';
import { resetOnboarding } from '../services/payments/everee/resetOnboarding.js';

// Needs a PostgreSQL copy with the app's tables (never production). Run with PAYROLL_TEST_DB=1 and the DB_* variables. Everything runs in one
// transaction that is always rolled back, with made-up details, and Everee is replaced by a fake: no call leaves this machine.
const hasDb = process.env.PAYROLL_TEST_DB === '1';
const migration = (name) => readFileSync(fileURLToPath(new URL(`../migrations/${name}`, import.meta.url)), 'utf8');
const ENV = { EVEREE_API_TOKEN: 'tsk_test_ABCDEF123456', EVEREE_TENANT_ID: '4321', EVEREE_DRIVER_ONBOARDING_ENABLED: 'true' };
const ADDRESS = { line1: '1 Test Street', city: 'Austin', state: 'TX', postalCode: '78701' };
const SHARED_PHONE = '5551230000';

// One worker that is already in Everee, under another person's email and the shared phone number.
const makeEveree = () => {
  const existing = { id: 'W-OTHER', email: 'other.person@example.com', phoneNumber: SHARED_PHONE };
  const posts = [];
  const created = new Map();
  const client = {
    getWorker: async (id) => {
      if (created.has(id)) return { data: created.get(id) };
      const { EvereeError } = await import('../services/payments/everee/evereeClient.js');
      throw new EvereeError('Everee did not find what was asked for', { status: 404 });
    },
    searchWorkers: async (term) => {
      const items = [existing, ...created.values()]
        .filter((w) => [w.email, w.phoneNumber, w.externalWorkerId].includes(term))
        .map((w) => ({ workerId: w.id, externalWorkerId: w.externalWorkerId, email: w.email, phoneNumber: w.phoneNumber }));
      return { data: { items, totalItems: items.length } };
    },
    createEmbeddedContractor: async (body) => {
      posts.push(body);
      created.set(body.externalWorkerId, { ...body, id: `CAN-${body.externalWorkerId}`, onboardingComplete: false });
      return { data: { id: body.externalWorkerId } };
    },
  };
  return { posts, deps: { client, env: ENV } };
};

test('resetting a held Everee setup', { skip: !hasDb && 'set PAYROLL_TEST_DB=1 and the DB_* variables to run' }, async (t) => {
  const { default: pool } = await import('../config/db.js');
  const db = await pool.connect();
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];
  const savepoint = async (fn) => { await db.query('SAVEPOINT s'); try { return await fn(); } finally { await db.query('ROLLBACK TO SAVEPOINT s'); } };
  try {
    await db.query('BEGIN');
    await db.query(migration('2026-11-04-issue-031-everee-workers.sql'));
    await db.query(migration('2026-11-07-issue-242-everee-driver-onboarding.sql'));
    const city = (await one("INSERT INTO city (job, city_code, city_type) VALUES ('Test Reset City', 'TSTRST', 'WEEKLY') RETURNING id")).id;
    const boss = await one("INSERT INTO admin (password, name, email, role) VALUES ('x', 'Reset Boss', 'reset.boss@example.com', 'superadmin') RETURNING id, role");
    const driver = (await one('SELECT id FROM drivers d WHERE NOT EXISTS (SELECT 1 FROM everee_workers w WHERE w.driver_id = d.id) ORDER BY id LIMIT 1')).id;
    const person = (phone) => db.query(
      `UPDATE drivers SET name = 'Reset Rider', email = 'reset.rider@example.com', phone_number = $2, city_id = $3, enabled = true, driver_type = 'LOCAL',
              agreement_signed = true, agreement_joining_date = '2026-10-01', contact_changed_at = NULL WHERE id = $1`, [driver, phone, city]);
    const start = (everee) => startOnboarding(db, driver, { homeAddress: ADDRESS }, everee.deps);
    const reset = (over = {}) => resetOnboarding(db, over.admin ?? boss, { cityId: over.cityId ?? city, driverId: driver }, { env: ENV });
    const held = async () => (await one('SELECT count(*)::int AS n FROM everee_onboarding WHERE driver_id = $1', [driver])).n;
    const refused = (promise, status, pattern) => assert.rejects(promise, (e) => e.status === status && pattern.test(e.message));
    const link = () => db.query(
      "INSERT INTO everee_workers (driver_id, environment, tenant_id, everee_worker_id, link_source, linked_by) VALUES ($1, 'sandbox', '4321', 'W-MINE', 'matched_email', $2)", [driver, boss.id]);

    await t.test('a driver held for a shared phone number can start again once the number is fixed', () => savepoint(async () => {
      await person(SHARED_PHONE);
      const everee = makeEveree();
      assert.equal((await start(everee)).reason, 'possible_existing_worker');
      await person('5551239999');
      assert.equal((await start(everee)).state, 'needs-review', 'fixing the number alone does not release the hold');

      assert.deepEqual(await reset(), { reset: true });
      assert.equal((await getStatus(db, driver, everee.deps)).state, 'not-started');
      assert.equal((await start(everee)).state, 'in-progress');
      assert.equal(everee.posts.length, 1);
      assert.match((await one("SELECT detail FROM everee_onboarding_events WHERE driver_id = $1 AND event = 'reset'", [driver])).detail, /possible_existing_worker/);
    }));

    await t.test('the checks run again after a reset: with the number still shared, the driver is held again', () => savepoint(async () => {
      await person(SHARED_PHONE);
      const everee = makeEveree();
      await start(everee);
      await reset();
      assert.equal((await start(everee)).reason, 'possible_existing_worker');
      assert.equal(everee.posts.length, 0);
    }));

    await t.test('only a super admin, only in the driver\'s own city, and only once', () => savepoint(async () => {
      await person(SHARED_PHONE);
      await start(makeEveree());
      await refused(reset({ admin: { id: boss.id, role: 'admin' } }), 403, /super admin/);
      await refused(reset({ cityId: city + 100000 }), 404, /not found/);
      assert.equal(await held(), 1);
      await reset();
      await refused(reset(), 409, /nothing to reset/);
    }));

    await t.test('a linked driver and an unlinked driver are never reset', () => savepoint(async () => {
      await person(SHARED_PHONE);
      await start(makeEveree());
      await link();
      await refused(reset(), 409, /is linked/);
      await db.query("UPDATE everee_workers SET unlinked_at = now(), unlinked_by = $2, unlink_reason = 'test unlink' WHERE driver_id = $1", [driver, boss.id]);
      await refused(reset(), 409, /unlinked this driver/);
      assert.equal(await held(), 1);
    }));

    await t.test('not while Everee may still be creating the worker', () => savepoint(async () => {
      await person(SHARED_PHONE);
      await start(makeEveree());
      await db.query('UPDATE everee_onboarding SET post_uncertain_at = now() WHERE driver_id = $1', [driver]);
      await refused(reset(), 409, /still be creating/);
      await db.query("UPDATE everee_onboarding SET post_uncertain_at = now() - interval '1 hour' WHERE driver_id = $1", [driver]);
      assert.deepEqual(await reset(), { reset: true });
    }));
  } finally {
    await db.query('ROLLBACK');
    db.release();
    await pool.end();
  }
});
