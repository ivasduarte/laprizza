/**
 * WEB08/AA08: a Guest reaches their own order only with the order-specific token returned by the
 * submission (sent back in X-Order-Token). It is kept in sessionStorage: it lives as long as the
 * browser tab and is never sent anywhere else. The delivery marker is never a credential.
 */
const KEY = 'laprizza.guestOrderTokens';
const MAX_TOKENS = 20;

function defaultStorage() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function readAll(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter(
          (entry) =>
            typeof entry?.orderId === 'string' &&
            typeof entry?.token === 'string'
        )
      : [];
  } catch {
    return [];
  }
}

export function createGuestOrderTokens(storage = defaultStorage()) {
  return {
    /** Most recent first: [{ orderId, token, submittedAt }]. */
    list: () => readAll(storage),
    get: (orderId) =>
      readAll(storage).find((entry) => entry.orderId === orderId)?.token ??
      null,
    save(orderId, token, submittedAt) {
      const entries = [
        { orderId, token, submittedAt },
        ...readAll(storage).filter((entry) => entry.orderId !== orderId),
      ].slice(0, MAX_TOKENS);
      try {
        storage?.setItem(KEY, JSON.stringify(entries));
        return true;
      } catch {
        return false;
      }
    },
  };
}

export const guestOrderTokens = createGuestOrderTokens();
