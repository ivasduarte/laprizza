import Users from './users.model.js';
import { AccountStatus, Roles } from '../../domain/users/users.domain.js';

/**
 * Creates and saves a new user document in the database.
 *
 * @param {Object} userData - The data for the new user.
 * @returns {Promise<Object>} A promise that resolves to the newly created user document.
 */
export async function create(userData) {
  return Users.create(userData);
}

/**
 * Retrieves all user documents from the database.
 *
 * @returns {Promise<Object[]>} A promise that resolves to an array of user documents.
 */
export async function listUsers() {
  return Users.find();
}

/**
 * Finds a user document by its MongoDB ObjectId.
 *
 * @param {string} id - The MongoDB ObjectId of the user.
 * @returns {Promise<Object|null>} A promise that resolves to the user document or null if not found.
 */
export async function findById(id) {
  return Users.findById(id);
}

/**
 * Updates an existing user document by its MongoDB ObjectId.
 * Uses the { returnDocument: 'after' } option to ensure the returned document
 * reflects the newly updated state, rather than the state before the update.
 *
 * @param {string} id - The MongoDB ObjectId of the user to update.
 * @param {Object} updateData - An object containing the fields to update.
 * @returns {Promise<Object|null>} A promise that resolves to the updated user document or null if not found.
 */
export async function update(id, updateData) {
  return Users.findByIdAndUpdate(id, updateData, { returnDocument: 'after' });
}

export async function findByEmailWithPasswordHash(email) {
  return Users.findOne({ email }).select('+passwordHash');
}

export async function findByIdWithPasswordHash(id) {
  return Users.findById(id).select('+passwordHash');
}

export async function findByEmail(email) {
  return Users.findOne({ email });
}

export async function registerFailedLogin(id) {
  return Users.findByIdAndUpdate(id, { $inc: { failedLoginCount: 1 } }, { returnDocument: 'after' });
}

export async function extendLockout(id, lockedUntil) {
  return Users.updateOne({ _id: id }, { $max: { lockedUntil } })
}

export async function clearLoginFailures(id) {
  return Users.updateOne({ _id: id }, { $set: {failedLoginCount: 0, lockedUntil: null } });
}

export async function setPasswordHash(id, passwordHash, { revokeTokens = false } = {}) {
  const update = { $set: { passwordHash, failedLoginCount: 0, lockedUntil: null } };
  if (revokeTokens) update.$inc = { tokenVersion: 1 };
  return Users.findByIdAndUpdate(id, update, { returnDocument: 'after' });
}

export async function incrementTokenVersion(id) {
  return Users.findByIdAndUpdate(id, { $inc: { tokenVersion: 1 } }, { returnDocument: 'after' });
}

/**
 * Adds a role only if the user does not have it (atomic).
 *
 * @returns {Promise<Object|null>} The updated user, or null when nothing changed
 *   (unknown user or role already present).
 */
export async function addRoleIfAbsent(id, role) {
  return Users.findOneAndUpdate(
    { _id: id, roles: { $ne: role } },
    { $push: { roles: role } },
    { returnDocument: 'after', runValidators: true },
  );
}

/**
 * Removes a role only if the user has it (atomic).
 *
 * @returns {Promise<Object|null>} The updated user, or null when nothing changed.
 */
export async function removeRoleIfPresent(id, role, { clearCustomerId = false } = {}) {
  const update = { $pull: { roles: role } };
  if (clearCustomerId) update.$set = { customerId: null };
  return Users.findOneAndUpdate({ _id: id, roles: role }, update, { returnDocument: 'after' });
}

/**
 * Links a customer record to an account that has none yet (atomic: a concurrent link wins once).
 *
 * @returns {Promise<Object|null>} The updated user, or null when the account already has one.
 */
export async function linkCustomerIfUnlinked(id, customerId) {
  return Users.findOneAndUpdate(
    { _id: id, $or: [{ customerId: null }, { customerId: { $exists: false } }] },
    { $set: { customerId } },
    { returnDocument: 'after' },
  );
}

/** Removes a user. Only used to undo a creation whose role records could not be written. */
export async function deleteById(id) {
  return Users.deleteOne({ _id: id });
}

/**
 * Activates an account that is still waiting for its first activation (atomic).
 * Only the status, the activation date, the login counters and, for a local account, the
 * password change: the roles assigned before (AA06) and every other field stay as they are.
 *
 * @param {string} id
 * @param {{activatedAt: Date, passwordHash?: string}} data - passwordHash only for local accounts.
 * @returns {Promise<Object|null>} The activated user, or null when the account is unknown,
 *   already activated or disabled in the meantime.
 */
export async function activateAccount(id, { activatedAt, passwordHash }) {
  const set = { status: AccountStatus.ACTIVE, activatedAt, failedLoginCount: 0, lockedUntil: null };
  if (passwordHash) set.passwordHash = passwordHash;
  return Users.findOneAndUpdate(
    { _id: id, status: AccountStatus.INACTIVE, activatedAt: null },
    { $set: set },
    { returnDocument: 'after' },
  );
}

/** E-mail addresses of the active Managers (BCK14 alert). */
export async function listActiveManagerEmails() {
  const managers = await Users.find(
    { roles: Roles.MANAGER, status: AccountStatus.ACTIVE },
    { email: 1 },
  ).lean();
  return managers.map(({ email }) => email);
}
