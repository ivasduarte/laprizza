import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetOrdersMenu,
  usePostOrders,
  usePostOrdersQuote,
} from '../../api/generated/orders/orders';
import { invalidateResource } from '../../shared/api/invalidate.js';
import { errorMessage } from '../../shared/api/error-text.js';
import { useSubmit } from '../../shared/forms/use-submit.js';
import { useFieldErrors } from '../../shared/forms/use-field-errors.js';
import { fieldProps, makeIdFor } from '../../shared/forms/field-props.js';
import { hasErrors } from '../../shared/forms/validators.js';
import FieldError from '../../shared/ui/feedback/field-error.jsx';
import FormErrors from '../../shared/ui/feedback/form-errors.jsx';
import Spinner from '../../shared/ui/feedback/spinner.jsx';
import QueryState from '../../shared/ui/entity/query-state.jsx';
import {
  DeliveryType,
  addItem,
  emptyDraft,
  quoteMatches,
  removeItem,
  setDelivery,
  submissionFieldErrors,
  toOrderCommand,
  toQuoteCommand,
  updateQuantity,
  validateDraft,
} from './order-draft.js';
import { guestOrderTokens } from './guest-order-tokens.js';
import PizzaPicker from './pizza-picker.jsx';
import OrderCart from './order-cart.jsx';
import OrderLines from './order-lines.jsx';
import OrderAcknowledgement from './order-acknowledgement.jsx';
import OrderCartDrawer from './order-cart-drawer.jsx';
import { useSession } from '../../shared/auth/use-session.js';
import '../../shared/ui/entity/entity.css';
import '../catalogue/catalogue.css';
import './orders.css';

const idFor = makeIdFor('new-order');

/** Submission errors shown next to their field or with a specific text, not as a generic one. */
const HANDLED_CODES = ['ORDER_MARKER_IN_USE', 'IDEMPOTENCY_KEY_REUSED'];

/**
 * WEB08: order creation, quotation and client submission for Customers and Guests. Submitting
 * IS the confirmation (BCK12): there is no staff step. The draft survives a rejection; it is
 * replaced (with a new Idempotency-Key) only after the order is accepted.
 */
export default function NewOrderPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const formRef = useRef(null);
  const checkoutRef = useRef(null);
  const { status, user } = useSession();
  // Favourite custom pizzas are kept per signed-in account; guests have none.
  const favoritesOwner =
    status === 'authenticated' ? (user?.id ?? user?.email ?? null) : null;

  const menu = useGetOrdersMenu();
  const [draft, setDraft] = useState(() => emptyDraft());
  const [quote, setQuote] = useState(null);
  const [placed, setPlaced] = useState(null);
  const [submitProblem, setSubmitProblem] = useState(null);
  const { errors, setErrors, clearField, clear } = useFieldErrors(formRef);
  const quoting = useSubmit();
  const submitting = useSubmit();
  const quoteMutation = usePostOrdersQuote();
  const submitMutation = usePostOrders({
    request: { headers: { 'Idempotency-Key': draft.key } },
  });

  const busy = quoting.submitting || submitting.submitting;
  const quoteIsCurrent = quoteMatches(quote?.command, draft);

  const change = (next) => {
    setDraft(next);
    setSubmitProblem(null);
    submitting.clearError();
  };

  const labels = {
    'delivery.marker': t('orders.marker'),
    'delivery.type': t('orders.delivery'),
    items: t('orders.cart'),
  };
  draft.items.forEach((_, index) => {
    const line = t('orders.line', { number: index + 1 });
    for (const field of [
      'pizzaProductId',
      'sizeId',
      'componentIds',
      'quantity',
      'kind',
    ]) {
      labels[`items.${index}.${field}`] = line;
    }
    labels[`items.${index}`] = line;
  });

  async function requestQuote() {
    const itemErrors = validateDraft(draft);
    if (itemErrors.items) {
      setErrors({ items: itemErrors.items });
      return;
    }
    clearField('items');
    const command = toQuoteCommand(draft);
    const result = await quoting.submit(() =>
      quoteMutation.mutateAsync({ data: command })
    );
    if (result.ok) {
      setQuote({ command, result: result.value });
    } else if (result.error) {
      setErrors(submissionFieldErrors(result.error));
    }
  }

  async function submitOrder(event) {
    event.preventDefault();
    const clientErrors = validateDraft(draft);
    if (hasErrors(clientErrors)) {
      setErrors(clientErrors);
      return;
    }
    if (!quoteIsCurrent) {
      setSubmitProblem('orders.errors.quoteFirst');
      return;
    }
    clear();
    setSubmitProblem(null);
    const result = await submitting.submit(() =>
      submitMutation.mutateAsync({ data: toOrderCommand(draft) })
    );
    if (result.ok) {
      const { order, guestToken } = result.value;
      if (guestToken) {
        guestOrderTokens.save(
          order.id,
          guestToken,
          order.submission?.submittedAt
        );
      }
      invalidateResource(queryClient, '/orders', '/pizza-queue');
      setPlaced({ order, isGuest: Boolean(guestToken) });
      setDraft(emptyDraft());
      setQuote(null);
      return;
    }
    if (!result.error) return;
    if (result.error.code === 'IDEMPOTENCY_KEY_REUSED') {
      setSubmitProblem('orders.errors.keyReused');
    }
    setErrors(submissionFieldErrors(result.error));
  }

  if (placed) {
    return (
      <div className="entity-page">
        <header className="entity-header">
          <h1>{t('orders.newTitle')}</h1>
        </header>
        <OrderAcknowledgement
          order={placed.order}
          isGuest={placed.isGuest}
          onNewOrder={() => setPlaced(null)}
        />
      </div>
    );
  }

  const submitError = submitting.error;

  return (
    <div className="entity-page">
      <header className="entity-header">
        <h1>{t('orders.newTitle')}</h1>
      </header>
      <p>{t('orders.newIntro')}</p>
      <p className="message message-warning">{t('orders.operationalNote')}</p>

      <QueryState query={menu}>
        {menu.data && (
          <>
            <section aria-labelledby="order-menu-title">
              <h2 id="order-menu-title">{t('orders.menuTitle')}</h2>
              <PizzaPicker
                menu={menu.data}
                owner={favoritesOwner}
                onAdd={(item) => {
                  change(addItem(draft, item));
                  clearField('items');
                }}
              />
            </section>

            <OrderCartDrawer
              draft={draft}
              menu={menu.data}
              onQuantity={(index, quantity) =>
                change(updateQuantity(draft, index, quantity))
              }
              onRemove={(index) => change(removeItem(draft, index))}
              onCheckout={() => {
                checkoutRef.current?.scrollIntoView({ block: 'start' });
                checkoutRef.current?.focus({ preventScroll: true });
              }}
            />

            <form ref={formRef} onSubmit={submitOrder} noValidate>
              <h2 ref={checkoutRef} tabIndex={-1} className="order-checkout-title">
                {t('orders.cart')}
              </h2>
              <FormErrors
                errors={errors}
                error={
                  HANDLED_CODES.includes(submitError?.code) ? null : submitError
                }
                labels={labels}
                idFor={idFor}
              />
              {submitProblem && (
                <p className="message message-error" role="alert">
                  {t(submitProblem)}
                </p>
              )}
              <div id={idFor('items')} tabIndex={-1}>
                <OrderCart
                  draft={draft}
                  menu={menu.data}
                  onQuantity={(index, quantity) =>
                    change(updateQuantity(draft, index, quantity))
                  }
                  onRemove={(index) => change(removeItem(draft, index))}
                />
                <FieldError
                  id={`${idFor('items')}-error`}
                  error={errors.items}
                />
              </div>

              <fieldset className="entity-form">
                <legend>{t('orders.delivery')}</legend>
                <label>
                  <input
                    type="radio"
                    name="delivery-type"
                    value={DeliveryType.TABLE}
                    checked={draft.delivery.type === DeliveryType.TABLE}
                    onChange={() =>
                      change(setDelivery(draft, { type: DeliveryType.TABLE }))
                    }
                  />{' '}
                  {t('orders.table')}
                </label>
                <label>
                  <input
                    type="radio"
                    name="delivery-type"
                    value={DeliveryType.NON_TABLE}
                    checked={draft.delivery.type === DeliveryType.NON_TABLE}
                    onChange={() => {
                      change(
                        setDelivery(draft, { type: DeliveryType.NON_TABLE })
                      );
                      clearField('delivery.marker');
                    }}
                  />{' '}
                  {t('orders.nonTable')}
                </label>
                {draft.delivery.type === DeliveryType.TABLE && (
                  <div>
                    <label htmlFor={idFor('delivery.marker')}>
                      {t('orders.marker')} *
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      maxLength={3}
                      placeholder="M07"
                      value={draft.delivery.marker}
                      onChange={(event) => {
                        change(
                          setDelivery(draft, { marker: event.target.value })
                        );
                        clearField('delivery.marker');
                      }}
                      onBlur={() => {
                        const markerError =
                          validateDraft(draft)['delivery.marker'];
                        if (markerError && draft.delivery.marker !== '') {
                          setErrors((previous) => ({
                            ...previous,
                            'delivery.marker': markerError,
                          }));
                        }
                      }}
                      {...fieldProps('delivery.marker', errors, idFor)}
                    />
                    <FieldError
                      id={`${idFor('delivery.marker')}-error`}
                      error={errors['delivery.marker']}
                    />
                    <p className="entity-hint">{t('orders.markerHint')}</p>
                  </div>
                )}
              </fieldset>

              <section aria-labelledby="order-quote-title">
                <h2 id="order-quote-title">{t('orders.quoteTitle')}</h2>
                <button
                  type="button"
                  className="secondary"
                  onClick={requestQuote}
                  disabled={busy || draft.items.length === 0}
                >
                  {quoting.submitting && <Spinner />}
                  {t('orders.getQuote')}
                </button>
                {quoting.error &&
                  !quoting.error.global &&
                  quoting.error.fieldErrors.length === 0 && (
                    <p className="message message-error" role="alert">
                      {errorMessage(t, quoting.error)}
                    </p>
                  )}
                {quote && !quoteIsCurrent && (
                  <p className="message message-warning" role="status">
                    {t('orders.quoteOutdated')}
                  </p>
                )}
                {quote && quoteIsCurrent && (
                  <OrderLines
                    items={quote.result.items}
                    total={quote.result.total}
                  />
                )}
              </section>

              <div className="entity-actions entity-form-actions">
                <p className="entity-hint">{t('orders.submitHint')}</p>
                <button type="submit" disabled={busy || !quoteIsCurrent}>
                  {submitting.submitting && <Spinner />}
                  {submitting.submitting
                    ? t('orders.submitting')
                    : t('orders.submit')}
                </button>
              </div>
            </form>
          </>
        )}
      </QueryState>
    </div>
  );
}
