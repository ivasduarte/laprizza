import { useQuery } from '@tanstack/react-query';
import { planKeys, plansApi } from './plan-api.js';
import { optionsView, toSpecialPizzaOptions } from './special-pizza-options.js';

/**
 * VIS09: options of the special pizza, read from the back end with one request.
 *
 * @returns {{view: string, options: import('./special-pizza-options.js').SpecialPizzaOptions
 *   |undefined, error: Error|null, isReading: boolean, retry: () => Promise<unknown>}}
 *   `view`: a value of OptionsView. `error` with `options`: the last read failed, so they may be
 *   out of date.
 */
export function useSpecialPizzaOptions() {
  const {
    data: options,
    error,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: planKeys.menu,
    queryFn: ({ signal }) => plansApi.menu(signal),
    select: toSpecialPizzaOptions,
  });
  return {
    view: optionsView({ options, error }),
    options,
    error,
    isReading: isFetching,
    retry: refetch,
  };
}
