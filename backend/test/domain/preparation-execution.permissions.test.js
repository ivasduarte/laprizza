import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  hasPermission,
  Permission,
  permissionsFor,
} from '../../src/domain/auth/permissions.domain.js';
import { Roles } from '../../src/domain/users/users.domain.js';

const canStart = (roles) => hasPermission(permissionsFor(roles), Permission.PREPARATIONS_START);

describe('BCK16 permission to start a preparation', () => {
  const allowed = [Roles.EMPLOYEE, Roles.MANAGER];

  it('is granted to Restaurant Staff and Managers', () => {
    for (const role of allowed) assert.equal(canStart([role]), true, role);
  });

  it('is refused to every other role and to Guests', () => {
    for (const role of Object.values(Roles).filter((r) => !allowed.includes(r))) {
      assert.equal(canStart([role]), false, role);
    }
    assert.equal(canStart([]), false);
  });

  it('is not implied by reading the pizza queue', () => {
    assert.equal(
      hasPermission([Permission.ORDERS_QUEUE_READ], Permission.PREPARATIONS_START),
      false,
    );
  });
});

const canRecordProgress = (roles) =>
  hasPermission(permissionsFor(roles), Permission.PREPARATIONS_PROGRESS);

describe('BCK17 permission to record progress', () => {
  const allowed = [Roles.EMPLOYEE, Roles.MANAGER];

  it('is granted to the roles that can start a pizza', () => {
    for (const role of allowed) assert.equal(canRecordProgress([role]), true, role);
  });

  it('is refused to every other role and to Guests', () => {
    for (const role of Object.values(Roles).filter((r) => !allowed.includes(r))) {
      assert.equal(canRecordProgress([role]), false, role);
    }
    assert.equal(canRecordProgress([]), false);
  });

  it('is not implied by reading the queue or a plan, nor by starting a pizza', () => {
    const others = [
      Permission.ORDERS_QUEUE_READ,
      Permission.PLANS_READ,
      Permission.PREPARATIONS_START,
    ];
    assert.equal(hasPermission(others, Permission.PREPARATIONS_PROGRESS), false);
  });
});
