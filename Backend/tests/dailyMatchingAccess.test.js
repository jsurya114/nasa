import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Only the super admin may use the Daily drivers routes. The router file is read as text because importing it opens the Redis connection of the
// sign-in check. A Daily drivers route added without the guard fails here.
const lines = readFileSync(new URL('../routes/adminRoutes.js', import.meta.url), 'utf8').split('\n').map((line) => line.trim());

test('every Daily drivers route is for the super admin only', () => {
  const routes = lines.filter((line) => /^router\.\w+\(['"]\/daily-matching/.test(line));
  assert.equal(routes.length, 4);
  for (const route of routes) assert.match(route, /^router\.\w+\('[^']+', superAdminAuth, \w+\);$/);
  const signIn = lines.indexOf('router.use(adminAuth);');
  assert.ok(signIn >= 0 && signIn < lines.indexOf(routes[0]), 'adminAuth must run first');
});
