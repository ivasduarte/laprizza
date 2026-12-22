import { useQueryClient } from '@tanstack/react-query';
import { usePatchPizzaSizeId } from '../../api/generated/default/default';
import { invalidateResource } from '../../shared/api/invalidate.js';
import { useConfirm } from '../../shared/feedback/use-feedback.js';
import { useSubmit } from '../../shared/forms/use-submit.js';
import { getPizzaSizeErrorKey } from './pizza-sizes-errors.js';

/**
 * Activate / deactivate a size (PATCH { isActive }), used by the detail and the inline switch:
 * deactivating asks for confirmation first, success shows a toast, and the lists that show
 * sizes are refreshed (also when the outcome is unknown or the size is gone).
 */
export function usePizzaSizeActive(size) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { submit, submitting, error } = useSubmit();
  const updateSize = usePatchPizzaSizeId();
  const active = size.isActive !== false;
  const action = active ? 'deactivate' : 'activate';

  const toggle = async () => {
    if (active) {
      const confirmed = await confirm({
        titleKey: 'pizzaSizes.confirmDeactivateTitle',
        messageKey: 'pizzaSizes.confirmDeactivate',
        params: { name: size.name },
        confirmKey: 'pizzaSizes.deactivate',
        tone: 'danger',
      });
      if (!confirmed) return { ok: false, cancelled: true };
    }

    const result = await submit(
      () =>
        updateSize.mutateAsync({ id: size.id, data: { isActive: !active } }),
      {
        successKey: active ? 'pizzaSizes.deactivated' : 'pizzaSizes.activated',
        successParams: { name: size.name },
      }
    );
    if (
      result.ok ||
      result.error?.outcomeUnknown ||
      result.error?.status === 404
    ) {
      await invalidateResource(
        queryClient,
        '/pizza-size',
        '/catalogue',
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
    errorKey: getPizzaSizeErrorKey(action, error),
  };
}
