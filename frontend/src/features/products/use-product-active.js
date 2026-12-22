import { useQueryClient } from '@tanstack/react-query';
import { usePatchProductsId } from '../../api/generated/default/default';
import { invalidateResource } from '../../shared/api/invalidate.js';
import { useConfirm } from '../../shared/feedback/use-feedback.js';
import { useSubmit } from '../../shared/forms/use-submit.js';
import { getProductErrorKey } from './products-errors.js';

/**
 * Activate / deactivate a product (PATCH { isActive }), used by the detail and the inline switch:
 * deactivating asks for confirmation first, success shows a toast, and every list that shows
 * products is refreshed (also when the outcome is unknown or the product is gone).
 */
export function useProductActive(product) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { submit, submitting, error } = useSubmit();
  const updateProduct = usePatchProductsId();
  const active = product.isActive !== false;
  const action = active ? 'deactivate' : 'activate';

  const toggle = async () => {
    if (active) {
      const confirmed = await confirm({
        titleKey: 'products.confirmDeactivateTitle',
        messageKey: 'products.confirmDeactivate',
        params: { name: product.name },
        confirmKey: 'products.deactivate',
        tone: 'danger',
      });
      if (!confirmed) return { ok: false, cancelled: true };
    }

    const result = await submit(
      () =>
        updateProduct.mutateAsync({
          id: product.id,
          data: { isActive: !active },
        }),
      {
        successKey: active ? 'products.deactivated' : 'products.activated',
        successParams: { name: product.name },
      }
    );
    if (
      result.ok ||
      result.error?.outcomeUnknown ||
      result.error?.status === 404
    ) {
      await invalidateResource(
        queryClient,
        '/products',
        '/catalogue',
        '/stock',
        '/predefined-pizzas'
      );
    }
    return result;
  };

  return {
    active,
    action,
    toggle,
    submitting,
    error,
    errorKey: getProductErrorKey(action, error),
  };
}
