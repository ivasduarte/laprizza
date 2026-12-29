// node --test deploy/samba/test/laprizza-share-guard.test.mjs
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as rules from '../../../backend/src/domain/shared-resources/shared-resources.domain.js';
import { createGuard } from '../laprizza-share-guard.mjs';

const SETTLE_MS = 5000;
const later = () => Date.now() + SETTLE_MS + 1000;
let root, dir, quarantineDir, guard;

beforeEach(async (t) => {
  t.mock?.method(console, 'log', () => {});
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'share-guard-'));
  dir = path.join(root, 'shared');
  quarantineDir = path.join(root, 'quarantine');
  await fs.mkdir(dir);
  await fs.mkdir(quarantineDir);
  guard = createGuard({ dir, quarantineDir, rules, settleMs: SETTLE_MS, retentionDays: 7 });
});
afterEach(() => fs.rm(root, { recursive: true }));

const put = (name, content) => fs.writeFile(path.join(dir, name), content);

test('keeps valid files', async () => {
  await put('manual.txt', 'Abrir às 11h');
  await put('menu.pdf', '%PDF-1.7 test');
  await guard.scan(later());
  assert.deepEqual((await fs.readdir(dir)).sort(), ['manual.txt', 'menu.pdf']);
});

for (const [title, name, content] of [
  ['a restricted name', 'clientes.txt', 'x'],
  ['restricted text', 'notas.txt', 'password: abc'],
  ['a type that is not allowed', 'tool.exe', 'x'],
  ['content that does not match the type', 'report.pdf', 'not a pdf'],
  ['a file larger than 10 MB', 'big.txt', Buffer.alloc(rules.MAX_FILE_SIZE_BYTES + 1, 'a')],
]) {
  test(`quarantines ${title}`, async () => {
    await put(name, content);
    await guard.scan(later());
    assert.deepEqual(await fs.readdir(dir), []);
    assert.equal((await fs.readdir(quarantineDir)).length, 1);
  });
}

test('quarantines folders', async () => {
  await fs.mkdir(path.join(dir, 'folder'));
  await guard.scan(later());
  assert.deepEqual(await fs.readdir(dir), []);
});

test('waits until a copy in progress is stable', async () => {
  await put('clientes.txt', 'x');
  await guard.scan(Date.now());
  assert.deepEqual(await fs.readdir(dir), ['clientes.txt']);
});

test('validates an approved file again when its content changes', async () => {
  await put('notas.txt', 'ok');
  await guard.scan(later());
  await put('notas.txt', 'password: abc');
  await guard.scan(later());
  assert.deepEqual(await fs.readdir(dir), []);
});

test('ignores the temporary files of the API', async () => {
  await put('.1234.tmp', 'password');
  await guard.scan(later());
  assert.deepEqual(await fs.readdir(dir), ['.1234.tmp']);
});

test('purges the quarantine only after the retention period', async () => {
  await put('clientes.txt', 'x');
  await guard.scan(later());
  await guard.purge(Date.now() + 6 * 86400000);
  assert.equal((await fs.readdir(quarantineDir)).length, 1);
  await guard.purge(Date.now() + 8 * 86400000);
  assert.equal((await fs.readdir(quarantineDir)).length, 0);
});
