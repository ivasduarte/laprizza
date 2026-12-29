import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * WEB10: reads the pending-order feed now, without waiting for the next attempt. It stays enabled
 * while it reads, so the keyboard focus is not lost; repeated clicks share the same request.
 */
export default function ResyncButton({ feed }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  if (!feed.canResync) return null;

  async function resync() {
    setBusy(true);
    await feed.resync();
    setBusy(false);
  }

  return (
    <button
      type="button"
      className="secondary small"
      onClick={resync}
      aria-busy={busy}
    >
      {t(busy ? 'orders.feed.resyncing' : 'orders.feed.resync')}
    </button>
  );
}
