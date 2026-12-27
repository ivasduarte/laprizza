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
