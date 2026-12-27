import * as defaultStockRepository from '../../infrastructure/stock/stock.repository.js';
import * as defaultProductsRepository from '../../infrastructure/products/products.repository.js';
import {
  MAX_STOCK_QUANTITY,
  nextStockQuantity,
  StockOperation,
  stockNeedsOf,
} from '../../domain/stock/stock.domain.js';
import { AppError } from '../app-error.js';
import { DomainError } from '../../domain/domain-error.js';
import { toProductDTO } from '../products/products.service.js';
import { invalidate } from '../../infrastructure/cache/cache.js';

export function toStockDTO(stock) {
  return {
    id: stock._id || stock.id,
    productId: stock.productId?._id || stock.productId,
    product: stock.productId ? toProductDTO(stock.productId) : null,
    quantity: stock.quantity,
  };
}

export async function getStockByProductId(
  productId,
  repos = {
    stockRepository: defaultStockRepository,
    productsRepository: defaultProductsRepository,
  },
  { includeInactive = false } = {},
) {
  const product = await repos.productsRepository.findById(productId);
  if (!product) throw new AppError('Product not found.', 404);
  if (product.isActive === false && !includeInactive) throw new AppError('Product not found.', 404);
  if (!product.stockControlled) throw new AppError('Product is not stock controlled.', 400);

  let stock = await repos.stockRepository.findByProductId(productId);
  if (!stock) {
    stock = await repos.stockRepository.create({ productId, quantity: 0 });
    stock.productId = product;
  }
  return toStockDTO(stock);
}

function checkedStockQuantity(current, amount, operation) {
  try {
    return nextStockQuantity(current, amount, operation);
  } catch (error) {
    if (error instanceof DomainError) throw new AppError(error.message, 400, null, error.code);
    throw error;
  }
}

/**
 * Applies a stock movement (WEB04): `increase`/`decrease` by `amount` units, or `set` the
 * counted quantity. The result stays between 0 and MAX_STOCK_QUANTITY.
 * @throws {AppError} 404 product; 400 not stock controlled, STOCK_INVALID_AMOUNT,
 *   STOCK_INVALID_OPERATION, STOCK_NEGATIVE or STOCK_ABOVE_MAXIMUM.
 */
export async function adjustStock(
  productId,
  amount,
  operation,
  repos = {
    stockRepository: defaultStockRepository,
    productsRepository: defaultProductsRepository,
  },
) {
  const product = await repos.productsRepository.findById(productId);
  if (!product) throw new AppError('Product not found.', 404);
  if (!product.stockControlled) throw new AppError('Product is not stock controlled.', 400);

  let stock = await repos.stockRepository.findByProductId(productId);
  if (!stock) {
    stock = await repos.stockRepository.create({ productId, quantity: 0 });
    await invalidate('ai-data');
    stock.productId = product;
  }

  // WEB04: increase/decrease by an amount, or set the counted quantity (no mental arithmetic).
  // BCK16: increase/decrease are atomic, so a deduction made meanwhile is never overwritten. If
  // that deduction invalidates the movement, it is checked again with the current quantity.
  let updatedStock = null;
  while (!updatedStock) {
    const newQuantity = checkedStockQuantity(stock.quantity, amount, operation);
    if (operation === StockOperation.SET) {
      updatedStock = await repos.stockRepository.updateQuantity(productId, newQuantity);
    } else {
      const delta = operation === StockOperation.INCREASE ? amount : -amount;
      updatedStock = await repos.stockRepository.changeQuantity(productId, delta, {
        max: MAX_STOCK_QUANTITY,
      });
    }
    if (!updatedStock) {
      stock = await repos.stockRepository.findByProductId(productId);
      if (!stock) throw new AppError('Stock not found.', 404);
    }
  }
  await invalidate('ai-data');
  updatedStock.productId = product;
  return toStockDTO(updatedStock);
}

export async function listStock(query = {}, repos = { stockRepository: defaultStockRepository }) {
  const includeInactive = query.includeInactive === true;
  const stocks = await repos.stockRepository.listStock({ search: query.search, includeInactive });
  return stocks
    .filter((s) => s.productId && (includeInactive || s.productId.isActive !== false))
    .map(toStockDTO);
}

/** A stale cache must not undo or refuse a stock movement; `invalidate` logs its own failure. */
const refreshAiData = () => invalidate('ai-data').catch(() => {});

async function restoreNeeds(needs, stockRepository) {
  const results = await Promise.allSettled(
    needs.map(async ({ productId, units }) => {
      if (!(await stockRepository.changeQuantity(productId, units))) {
        throw new Error(`No stock record for product ${productId}.`);
      }
    }),
  );
  const errors = results.filter((r) => r.status === 'rejected').map((r) => r.reason);
  if (errors.length > 0) {
    const products = needs.filter((_, i) => results[i].status === 'rejected');
    throw new AggregateError(errors, `Stock not restored: ${JSON.stringify(products)}`);
  }
}

/**
 * BCK16: deducts the stock of one pizza, all or nothing. Each product is one atomic conditional
 * write; when one is short, the products already deducted are restored.
 * @param {{id: string, stockUnits: number|null}[]} components - Order-time snapshot.
 * @throws {AppError} 409 STOCK_INSUFFICIENT, with the first short product in `details`.
 * @throws {AggregateError} When a product could not be restored: its stock needs a correction.
 */
export async function deductPizzaStock(
  components,
  { stockRepository } = { stockRepository: defaultStockRepository },
) {
  const deducted = [];
  try {
    for (const need of stockNeedsOf(components)) {
      if (!(await stockRepository.changeQuantity(need.productId, -need.units))) {
        throw new AppError(
          'There is not enough stock to prepare the pizza.',
          409,
          { productId: need.productId, requiredUnits: need.units },
          'STOCK_INSUFFICIENT',
        );
      }
      deducted.push(need);
    }
  } catch (error) {
    await restoreNeeds(deducted, stockRepository);
    throw error;
  } finally {
    if (deducted.length > 0) await refreshAiData();
  }
}

/**
 * BCK16: reverses `deductPizzaStock`, to compensate a start that was not stored. Call it at most
 * once per deduction. It ignores MAX_STOCK_QUANTITY: units that were in stock always go back.
 * @throws {AggregateError} When a product could not be restored; the others are.
 */
export async function restorePizzaStock(
  components,
  { stockRepository } = { stockRepository: defaultStockRepository },
) {
  try {
    await restoreNeeds(stockNeedsOf(components), stockRepository);
  } finally {
    await refreshAiData();
  }
}
