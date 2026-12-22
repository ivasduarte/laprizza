import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { formatPrice } from '../products/use-product-references.js';
import { estimatedTotal, pizzaCount } from './order-draft.js';
import OrderCart from './order-cart.jsx';

/**
 * Sticky cart bar (always reachable while browsing the menu) and a slide-over cart. The drawer
 * is a modal <dialog>: focus is trapped while open and Esc closes it. The quote and the
 * submission stay in the page form, so "Review and order" closes the drawer and goes there.
 */
export default function OrderCartDrawer({
  draft,
  menu,
  onQuantity,
  onRemove,
  onCheckout,
}) {
  const { t, i18n } = useTranslation();
  const dialogRef = useRef(null);
  const count = pizzaCount(draft);
  const total = estimatedTotal(draft, menu);
  const totalText = total === null ? '—' : formatPrice(total, i18n.language);

  const open = () => dialogRef.current?.showModal();
  const close = () => dialogRef.current?.close();

  // Closing by clicking the backdrop (outside the panel), like other slide-overs.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const onClick = (event) => {
      if (event.target === dialog) dialog.close();
    };
    dialog.addEventListener('click', onClick);
    return () => dialog.removeEventListener('click', onClick);
  }, []);

  return (
    <>
      {count > 0 && (
        <div className="cart-bar">
          <p className="cart-bar-summary" role="status" aria-live="polite">
            <span aria-hidden="true">🛒 </span>
            {t('orders.cartDrawer.summary', { count, total: totalText })}
          </p>
          <button
            type="button"
            className="small"
            onClick={open}
            aria-haspopup="dialog"
          >
            {t('orders.cartDrawer.open')}
          </button>
        </div>
      )}

      <dialog
        ref={dialogRef}
        className="cart-drawer"
        aria-labelledby="cart-drawer-title"
      >
        <div className="cart-drawer-panel">
          <header className="cart-drawer-head">
            <h2 id="cart-drawer-title">{t('orders.cart')}</h2>
            <button
              type="button"
              className="icon-button"
              onClick={close}
              aria-label={t('orders.cartDrawer.close')}
            >
              <span aria-hidden="true">✕</span>
            </button>
          </header>
          <div className="cart-drawer-body">
            <OrderCart
              draft={draft}
              menu={menu}
              onQuantity={onQuantity}
              onRemove={onRemove}
              idPrefix="cart-drawer-line"
            />
          </div>
          <footer className="cart-drawer-foot">
            <p>
              <span className="entity-hint">{t('orders.estimatedTotal')}</span>{' '}
              <strong>{totalText}</strong>
            </p>
            <button
              type="button"
              disabled={draft.items.length === 0}
              onClick={() => {
                close();
                onCheckout();
              }}
            >
              {t('orders.cartDrawer.checkout')}
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
