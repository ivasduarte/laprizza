import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { toPlanningKitchen } from '../../src/application/planning/planning-kitchen.js';

const kitchen = (content = {}) => ({ _id: 'kc-1', name: 'Kitchen', content });
const lines = (line) => ({ findById: mock.fn(async () => line) });
const withLine = { layoutVersion: 3, assemblyLine: { configurationId: 'line-1' } };

test('WEB10: the kitchen of a plan has the versions of its layout and of its line', async () => {
  const repository = lines({ content: { layoutVersion: 2 } });
  const result = await toPlanningKitchen(kitchen(withLine), repository);
  assert.equal(result.id, 'kc-1');
  assert.equal(result.resourceConfigVersion, 1);
  assert.equal(result.layoutVersion, 3);
  assert.equal(result.assemblyLineVersion, 2);
  assert.deepEqual(repository.findById.mock.calls[0].arguments, ['line-1']);
});

test('WEB10: configurations from before the versions are in version 1', async () => {
  const content = { assemblyLine: { configurationId: 'line-1' } };
  const result = await toPlanningKitchen(kitchen(content), lines({ content: {} }));
  assert.deepEqual([result.layoutVersion, result.assemblyLineVersion], [1, 1]);
});

test('WEB10: without a line, or with one that no longer exists, it has no line version', async () => {
  const none = lines(null);
  assert.equal((await toPlanningKitchen(kitchen(), none)).assemblyLineVersion, null);
  assert.equal(none.findById.mock.callCount(), 0);
  assert.equal((await toPlanningKitchen(kitchen(withLine), none)).assemblyLineVersion, null);
});

test('WEB10: there is no kitchen to plan with when none is active', async () => {
  assert.equal(await toPlanningKitchen(null, lines(null)), null);
});
