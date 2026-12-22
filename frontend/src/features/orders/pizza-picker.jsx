import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatPrice } from '../products/use-product-references.js';
import PizzaMedia from '../catalogue/pizza-media.jsx';
import AllergenTags from '../../shared/ui/allergen-tags.jsx';
import SpicyMark from '../catalogue/spicy-mark.jsx';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';
import {
  ItemKind,
  MAX_QUANTITY_PER_ITEM,
  estimateUnitPrice,
} from './order-draft.js';
import { favoriteIsAvailable, favoritePizzas } from './favorite-pizzas.js';
import PizzaBuilder from './pizza-builder.jsx';

/** Favourites of the signed-in account (null owner = none), kept in sync with the store. */
function useFavorites(owner) {
  const [list, setList] = useState(() => favoritePizzas.list(owner));
  useEffect(() => {
    setList(favoritePizzas.list(owner));
    return favoritePizzas.subscribe(() => setList(favoritePizzas.list(owner)));
  }, [owner]);
  return list;
}

/** One menu pizza: size, quantity, "Add" (predefined) and "Build your own" (personalized). */
function PizzaCard({ pizza, menu, onAdd, onSaveFavorite }) {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const name = mt(pizza.name);
  const firstPriced = pizza.sizes.find((size) => size.price !== null);
  const [sizeId, setSizeId] = useState((firstPriced ?? pizza.sizes[0]).sizeId);
  const [quantity, setQuantity] = useState(1);
  const [customizing, setCustomizing] = useState(false);
  const size = pizza.sizes.find((s) => s.sizeId === sizeId);
  const idBase = `order-pizza-${pizza.productId}`;

  const add = (kind, componentIds) => {
    onAdd({
      kind,
      pizzaProductId: pizza.productId,
      sizeId,
      quantity,
      ...(kind === ItemKind.PERSONALIZED ? { componentIds } : {}),
    });
    setCustomizing(false);
    setQuantity(1);
  };

  return (
    <article
      className={`menu-card order-pizza${customizing ? ' is-building' : ''}`}
    >
      <div className="menu-card-media">
        <PizzaMedia name={pizza.name} seed={pizza.productId ?? pizza.name} />
      </div>
      <div className="menu-card-body">
        <div className="menu-card-head">
          <h3 className="menu-card-title">
            {name}
            <SpicyMark description={pizza.description} />
          </h3>
          <p className="menu-card-price">
            {size?.price == null ? '—' : formatPrice(size.price, i18n.language)}
          </p>
        </div>
        {pizza.description && (
          <p className="menu-card-description">{mt(pizza.description)}</p>
        )}
        <AllergenTags
          allergens={pizza.allergens}
          label={t('orders.allergens')}
        />

        <div className="entity-search">
          <div>
            <label htmlFor={`${idBase}-size`}>{t('orders.size')}</label>
            <select
              id={`${idBase}-size`}
              value={sizeId}
              onChange={(event) => setSizeId(event.target.value)}
              disabled={customizing}
            >
              {pizza.sizes.map((option) => (
                <option key={option.sizeId} value={option.sizeId}>
                  {option.price === null
                    ? `${mt(option.name)} (${t('orders.customOnly')})`
                    : `${mt(option.name)} — ${formatPrice(option.price, i18n.language)}`}
                </option>
              ))}
            </select>
          </div>
          <div className="order-quantity">
            <label htmlFor={`${idBase}-quantity`}>{t('orders.quantity')}</label>
            <input
              id={`${idBase}-quantity`}
              type="number"
              min={1}
              max={MAX_QUANTITY_PER_ITEM}
              step={1}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </div>
        </div>

        <div className="entity-actions menu-card-actions">
          <button
            type="button"
            className="small"
            onClick={() => add(ItemKind.PREDEFINED)}
            disabled={size?.price === null || customizing}
            aria-label={`${t('orders.add')}: ${name}`}
          >
            {t('orders.add')}
          </button>
          <button
            type="button"
            className="secondary small"
            onClick={() => setCustomizing((open) => !open)}
            aria-expanded={customizing}
            aria-controls={`${idBase}-editor`}
          >
            {t('orders.customize')}
          </button>
        </div>
      </div>

      {customizing && (
        <PizzaBuilder
          id={`${idBase}-editor`}
          menu={menu}
          pizza={pizza}
          sizeId={sizeId}
          initialComponentIds={pizza.defaultComponentIds}
          onConfirm={(componentIds) => add(ItemKind.PERSONALIZED, componentIds)}
          onCancel={() => setCustomizing(false)}
          onSaveFavorite={
            onSaveFavorite &&
            ((componentIds) =>
              onSaveFavorite({
                name: pizza.name,
                pizzaProductId: pizza.productId,
                sizeId,
                componentIds,
              }))
          }
        />
      )}
    </article>
  );
}

function Favorites({ owner, menu, onAdd }) {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const favorites = useFavorites(owner);
  if (favorites.length === 0) return null;
  const componentName = (id) =>
    mt(menu.components.find((c) => c.id === id)?.name) ?? id;

  return (
    <section
      className="order-favorites"
      aria-labelledby="order-favorites-title"
    >
      <h3 id="order-favorites-title">{t('orders.favorites.title')}</h3>
      <ul className="order-favorites-list">
        {favorites.map((favorite) => {
          const pizza = menu.pizzas.find(
            (p) => p.productId === favorite.pizzaProductId
          );
          const sizeName =
            mt(pizza?.sizes.find((s) => s.sizeId === favorite.sizeId)?.name) ??
            '';
          const available = favoriteIsAvailable(favorite, menu);
          const line = {
            kind: ItemKind.PERSONALIZED,
            pizzaProductId: favorite.pizzaProductId,
            sizeId: favorite.sizeId,
            componentIds: favorite.componentIds,
            quantity: 1,
          };
          const price = available ? estimateUnitPrice(line, menu) : null;
          return (
            <li key={favorite.id} className="order-favorite">
              <div>
                <strong>
                  <span aria-hidden="true">★ </span>
                  {mt(favorite.name)}
                </strong>{' '}
                <span className="entity-hint">
                  {sizeName}
                  {price !== null && ` · ${formatPrice(price, i18n.language)}`}
                </span>
                <p className="entity-hint">
                  {favorite.componentIds.map(componentName).join(', ')}
                </p>
                {!available && (
                  <p className="entity-hint">
                    {t('orders.favorites.unavailable')}
                  </p>
                )}
              </div>
              <div className="entity-actions">
                <button
                  type="button"
                  className="small"
                  disabled={!available}
                  onClick={() => onAdd(line)}
                  aria-label={`${t('orders.add')}: ${mt(favorite.name)}`}
                >
                  {t('orders.add')}
                </button>
                <button
                  type="button"
                  className="ghost small"
                  onClick={() => favoritePizzas.remove(owner, favorite.id)}
                  aria-label={`${t('orders.favorites.remove')}: ${mt(favorite.name)}`}
                >
                  {t('orders.favorites.remove')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** `owner`: id of the signed-in account, to keep favourites; null for guests (no favourites). */
export default function PizzaPicker({ menu, onAdd, owner = null }) {
  const { t } = useTranslation();
  if (menu.pizzas.length === 0) {
    return (
      <p className="message" role="status">
        {t('orders.emptyMenu')}
      </p>
    );
  }
  const saveFavorite = owner
    ? (favorite) => favoritePizzas.save(owner, favorite)
    : null;
  return (
    <>
      {owner && <Favorites owner={owner} menu={menu} onAdd={onAdd} />}
      <ul className="menu-grid">
        {menu.pizzas.map((pizza) => (
          <li key={pizza.productId}>
            <PizzaCard
              pizza={pizza}
              menu={menu}
              onAdd={onAdd}
              onSaveFavorite={saveFavorite}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
