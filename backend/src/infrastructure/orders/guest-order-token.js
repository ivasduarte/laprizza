import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * AA08: a guest reaches their order (acknowledgement, later status) with an order-specific
 * token. It is an HMAC of the order id and its client submission key, so a retry of the same
 * submission receives the same token and nothing secret is stored with the order.
 * The delivery marker is never an access credential.
 *
 * @param {{secret: string}} options
 */
export function createGuestOrderTokens({ secret }) {
  if (!secret) throw new Error('Guest order tokens need a secret.');

  const sign = (order) =>
    createHmac('sha256', secret)
      .update(`laprizza-order:${String(order._id)}:${order.submissionKey}`)
      .digest('base64url');

  return {
    issue: sign,
    verify(order, token) {
      if (typeof token !== 'string' || token.length === 0) return false;
      const expected = Buffer.from(sign(order));
      const received = Buffer.from(token);
      return expected.length === received.length && timingSafeEqual(expected, received);
    },
  };
}
