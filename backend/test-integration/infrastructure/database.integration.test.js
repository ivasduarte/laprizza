import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { DEFAULT_PIZZA_COMPONENT_TYPES } from '../../src/domain/pizza-component-type/pizza-component-types.domain.js';
import { Roles } from '../../src/domain/users/users.domain.js';
import KitchenConfiguration from '../../src/infrastructure/kitchen-configuration/kitchen-configuration.model.js';
import PizzaComponentType from '../../src/infrastructure/pizza-component-type/pizza-component-type.model.js';
import {
  seedInitialAccount,
  seedInitialKitchenConfigurations,
  seedInitialPizzaComponentTypes,
} from '../../src/infrastructure/seeder.js';
import { createMongooseHealthProbe } from '../../src/infrastructure/system/database-health.probe.js';
import Users from '../../src/infrastructure/users/users.model.js';
import { down, up } from '../../migrations/bck07-system-component-types.js';
import RoleChange from '../../src/infrastructure/users/role-change.model.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * Integration tests against a real MongoDB (Testcontainers): migrations, seeders and health probe.
 * Tests in this file run in order and share the same database.
 */
let mongo;

before(
  async () => {
    mongo = await startMongo();
    process.env.SEED_MANAGER_PASSWORD = 'Str0ng!Passw0rd#2026';
  },
  { timeout: STARTUP_TIMEOUT_MS },
);

after(async () => {
  await mongo?.stop();
});

test('every migration is recorded as applied in the changelog', async () => {
  const migrations = (await readdir(new URL('../../migrations/', import.meta.url))).filter((file) =>
    file.endsWith('.js'),
  );
  const applied = await mongoose.connection.db.collection('changelog').countDocuments();

  assert.equal(applied, migrations.length);
});

test('seedInitialAccount creates the first Administrator only once and records its roles (AA06)', async () => {
  await seedInitialAccount();
  await seedInitialAccount();

  const admins = await Users.find({ roles: Roles.ADMINISTRATOR });
  assert.equal(admins.length, 1);
  assert.equal(admins[0].email, 'admin@laprizza.pt');
  assert.deepEqual([...admins[0].roles].sort(), ['ADMINISTRATOR', 'CUSTOMER', 'MANAGER']);
  assert.ok(admins[0].activatedAt instanceof Date);

  const changes = await RoleChange.find({ userId: admins[0]._id }).lean();
  assert.deepEqual(changes.map((c) => [c.role, c.actor.process]).sort(), [
    ['ADMINISTRATOR', 'initial-account-seed'],
    ['CUSTOMER', 'initial-customer-role'],
    ['MANAGER', 'initial-account-seed'],
  ]);
});

test('seedInitialAccount refuses a database with a Manager but no Administrator (AA06 migration missing)', async () => {
  await Users.updateMany({}, { $pull: { roles: Roles.ADMINISTRATOR } });
  await assert.rejects(seedInitialAccount(), /migrate:up/);
  await Users.updateMany({ email: 'admin@laprizza.pt' }, { $push: { roles: Roles.ADMINISTRATOR } });
});

test('seedInitialPizzaComponentTypes creates the default types only once', async () => {
  await seedInitialPizzaComponentTypes();
  await seedInitialPizzaComponentTypes();

  const count = await PizzaComponentType.countDocuments();
  assert.equal(count, [...DEFAULT_PIZZA_COMPONENT_TYPES].length);
  for (const { systemKey, ...values } of DEFAULT_PIZZA_COMPONENT_TYPES) {
    const type = await PizzaComponentType.findOne({ systemKey, isActive: true }).lean();
    for (const [field, value] of Object.entries(values)) assert.equal(type[field], value);
  }
});

test('the system key of a pizza component type cannot be updated (BCK07)', async () => {
  await PizzaComponentType.findOneAndUpdate(
    { systemKey: 'CHEESE' },
    { $set: { systemKey: 'TOPPING' } },
  );

  assert.equal(await PizzaComponentType.countDocuments({ systemKey: 'CHEESE' }), 1);
  assert.equal(await PizzaComponentType.countDocuments({ systemKey: 'TOPPING' }), 1);
});

test('the BCK07 migration protects existing types and refuses changed ones', async () => {
  const { db } = mongoose.connection;
  const types = db.collection('pizza component types');
  const protectedTypes = () => types.countDocuments({ systemKey: { $type: 'string' } });
  const before = await types.find().sort({ _id: 1 }).toArray();

  await down(db);
  assert.equal(await protectedTypes(), 0);
  await assert.rejects(seedInitialPizzaComponentTypes(), /migrate:up/);

  await types.updateOne({ name: 'Cheese' }, { $set: { maxQuantity: 2 } });
  await assert.rejects(up(db), /"Cheese": maxQuantity is 2, expected 1/);
  assert.equal(await protectedTypes(), 0);

  await types.updateOne({ name: 'Cheese' }, { $set: { maxQuantity: 1 } });
  await up(db);
  await up(db);
  await seedInitialPizzaComponentTypes();
  assert.deepEqual(await types.find().sort({ _id: 1 }).toArray(), before);
});

test('seedInitialKitchenConfigurations creates two layouts, only one active, only once', async () => {
  await seedInitialKitchenConfigurations();
  await seedInitialKitchenConfigurations();

  assert.equal(await KitchenConfiguration.countDocuments(), 2);
  assert.equal(await KitchenConfiguration.countDocuments({ isActive: true }), 1);
});

test('the unique index created by the migration rejects a second active kitchen configuration', async () => {
  await assert.rejects(
    KitchenConfiguration.create({ name: 'Another layout', content: {}, isActive: true }),
    (err) => err.code === 11000,
  );
});

test('the health probe reports the database as healthy only while connected', async () => {
  const probe = createMongooseHealthProbe();
  assert.equal(await probe.isHealthy(), true);

  await mongoose.disconnect();
  assert.equal(await probe.isHealthy(), false);
});
