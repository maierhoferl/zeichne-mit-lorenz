import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTopic, validateGuide, makeId, isValidId, newestHydrogen } from './guide.js';

const step = (n = 1) => ({ text: 'Male einen Kreis.', paths: Array(n).fill('M 10 10 L 20 20') });

test('cleanTopic', () => {
  assert.equal(cleanTopic('  roter   Fuchs '), 'roter Fuchs');
  assert.equal(cleanTopic(''), null);
  assert.equal(cleanTopic('x'.repeat(61)), null);
  assert.equal(cleanTopic(42), null);
});

test('validateGuide accepts good guide, last step may have 0 paths', () => {
  const g = validateGuide({ title: 'Haus', extra: 1, steps: [step(), step(), step(), { text: 'Ausmalen!', paths: [] }] });
  assert.deepEqual(Object.keys(g), ['title', 'steps']);
});

test('validateGuide rejects bad shapes', () => {
  assert.throws(() => validateGuide(null));
  assert.throws(() => validateGuide({ title: 'X', steps: [step(), step(), step()] }));
  assert.throws(() => validateGuide({ title: 'X', steps: Array(9).fill(step()) }));
  assert.throws(() => validateGuide({ title: 'X', steps: [step(0), step(), step(), step()] }));
  assert.throws(() => validateGuide({ title: 'X', steps: [step(6), step(), step(), step()] }));
  assert.throws(() => validateGuide({ title: 'X', steps: [{ text: 'a', paths: ['<script>'] }, step(), step(), step()] }));
});

test('makeId / isValidId', () => {
  const id = makeId('Süßer Fuchs!', new Date(2026, 11, 16, 9, 5, 7));
  assert.equal(id, '20261216-090507-suesser-fuchs');
  assert.ok(isValidId(id));
  assert.ok(!isValidId('../.env'));
  assert.ok(!isValidId(''));
});

test('newestHydrogen picks highest version, ignores variants', () => {
  assert.equal(newestHydrogen(['models/gemini-4-hydrogen', 'models/gemini-10-hydrogen', 'models/gemini-4.5-hydrogen', 'models/gemini-11-hydrogen-tts']), 'gemini-10-hydrogen');
  assert.equal(newestHydrogen(['models/gemini-flash-latest']), null);
});
