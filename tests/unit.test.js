// Unit tests: each function alone, no server and no database.
const test = require('node:test');
const assert = require('node:assert/strict');
const v = require('../src/utils/validate');

// Black box - Boundary Value Analysis: group capacity must be 1..500
const capacity = (x) => v.num(x, 'Capacity', { min: 1, max: 500, integer: true });

test('capacity: values on the boundaries are accepted', () => {
  for (const x of [1, 2, 499, 500]) assert.equal(capacity(x), x);
});

test('capacity: values just outside the boundaries are rejected', () => {
  for (const x of [0, 501]) assert.throws(() => capacity(x), /between 1 and 500/);
});

// Black box - Equivalence Partitioning: one value from each invalid class
test('capacity: invalid classes (text, decimal, empty)', () => {
  assert.throws(() => capacity('abc'), /must be a number/);
  assert.throws(() => capacity(2.5), /whole number/);
  assert.throws(() => capacity(''), /must be a number/);
});

// White box - Branch coverage: every path inside str()
test('str: every branch', () => {
  assert.equal(v.str('  Math  ', 'Subject'), 'Math');
  assert.equal(v.str(undefined, 'Place', { optional: true }), '');
  assert.throws(() => v.str(5, 'Subject'), /must be text/);
  assert.throws(() => v.str('   ', 'Subject'), /is required/);
  assert.throws(() => v.str('a', 'Subject', { min: 2 }), /at least 2/);
  assert.throws(() => v.str('abcd', 'Subject', { max: 3 }), /at most 3/);
});

// Mocking: inject a fake sender, so nothing is really sent
test('whatsapp: uses the injected sender with the international number', async () => {
  process.env.WHATSAPP_MODE = 'mock';
  const { createSendFunction } = require('../src/services/whatsappService');
  const calls = [];
  const fake = { send: async (to, text) => { calls.push([to, text]); return { status: 'sent' }; } };
  const result = await createSendFunction(fake)('01000001001', 'hi');
  assert.equal(result.status, 'sent');
  assert.deepEqual(calls, [['201000001001', 'hi']]);
});
