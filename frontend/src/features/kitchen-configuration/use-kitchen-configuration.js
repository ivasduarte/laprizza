import { useState, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  kitchenConfigurationApi,
  getKitchenConfigErrorKey,
} from './kitchen-configuration-api.js';
import {
  assemblyLineConfigurationApi,
  getAssemblyLineErrorKey,
} from '../assembly-line-configuration/assembly-line-configuration-api.js';

/**
 * Loads a kitchen configuration and its assembly line. Only the last load counts: another one, or
 * leaving the page, cancels the requests of the previous one (WEB10).
 */
export function useKitchenConfiguration() {
  const { t } = useTranslation();
  const [activeConfig, setActiveConfig] = useState(null);
  const [assemblyLine, setAssemblyLine] = useState(null);
  const [assemblyLineError, setAssemblyLineError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  /**
   * Resolves the assembly line referenced by the kitchen (VIS03 / WEB06 "resolvable
   * back-end reference"). A failure is reported, never replaced by another layout.
   */
  const loadAssemblyLine = useCallback(async (config, signal) => {
    setAssemblyLine(null);
    setAssemblyLineError(null);
    const placement = config?.content?.assemblyLine;
    if (!placement?.configurationId) return;

    try {
      const line = await assemblyLineConfigurationApi.getById(
        placement.configurationId,
        {
          feedback: 'silent',
          signal,
        }
      );
      setAssemblyLine({ ...line, placement });
    } catch (err) {
      if (!signal.aborted) setAssemblyLineError(getAssemblyLineErrorKey(err));
    }
  }, []);

  const load = useCallback(
    async (fetchConfig) => {
      request.current?.abort();
      const controller = new AbortController();
      const { signal } = controller;
      request.current = controller;
      setLoading(true);
      setError(null);
      setNotFound(false);
      try {
        const config = await fetchConfig(signal);
        setActiveConfig(config);
        await loadAssemblyLine(config, signal);
        return config;
      } catch (err) {
        if (signal.aborted) throw err;
        setError(getKitchenConfigErrorKey(err));
        setNotFound(err?.status === 404);
        setActiveConfig(null);
        setAssemblyLine(null);
        throw err;
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [loadAssemblyLine]
  );

  /**
   * Retrieves the active configuration, designed to be consumed by the 3D viewer.
   */
  const loadActive = useCallback(
    () => load((signal) => kitchenConfigurationApi.getActive({ signal })),
    [load]
  );

  /** Retrieves one configuration: the one a preparation plan was calculated with (WEB11). */
  const loadById = useCallback(
    (id) => load((signal) => kitchenConfigurationApi.getById(id, { signal })),
    [load]
  );

  return {
    activeConfig,
    assemblyLine,
    // Translated here: another language must not load the kitchen again.
    assemblyLineError: assemblyLineError && t(assemblyLineError),
    loading,
    error: error && t(error),
    /** The configuration does not exist: trying again does not help. */
    notFound,
    loadActive,
    loadById,
  };
}
