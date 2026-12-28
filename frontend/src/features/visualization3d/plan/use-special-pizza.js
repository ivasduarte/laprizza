import { useCallback, useEffect, useRef, useState } from 'react';
import { isAbortError } from '../../../shared/api/error-normalizer.js';
import { plansApi } from './plan-api.js';
import { simulationFailure } from './special-pizza.js';

/**
 * Special pizza simulation (WEB11.7). One request at a time; a failure keeps the simulation that
 * was already on screen. The plan only exists here: leaving the page forgets it.
 *
 * @returns {{plan: object|null, running: boolean, failure: object|null,
 *   simulate: (body: object) => Promise<void>, clear: () => void}}
 */
export function useSpecialPizza() {
  const [plan, setPlan] = useState(null);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState(null);
  // Synchronous lock: two clicks in the same tick cannot simulate two pizzas.
  const request = useRef(null);

  const stop = useCallback(() => {
    request.current?.abort();
    request.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const simulate = useCallback(async (body) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setRunning(true);
    setFailure(null);
    try {
      const simulated = await plansApi.simulate(body, controller.signal);
      if (request.current === controller) setPlan(simulated);
    } catch (error) {
      if (request.current === controller && !isAbortError(error))
        setFailure(simulationFailure(error));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setRunning(false);
      }
    }
  }, []);

  const clear = useCallback(() => {
    stop();
    setPlan(null);
    setFailure(null);
    setRunning(false);
  }, [stop]);

  return { plan, running, failure, simulate, clear };
}
