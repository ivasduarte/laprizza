const USERS = 'users';

/**
 * The contact phone is no longer asked at login: it is only given in the customer data
 * (My data). The phone kept in the accounts is not used any more, so it is removed (GDPR data
 * minimisation). Customer records keep their own phone.
 */
export const up = async (db) => {
  await db
    .collection(USERS)
    .updateMany({ phoneNumber: { $exists: true } }, { $unset: { phoneNumber: '' } });
};

/** The removed phones cannot be restored; the field had a null default, so nothing is needed. */
export const down = async () => {};
