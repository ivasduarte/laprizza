import { layoutVersionOf } from '../../domain/layout/layout-version.domain.js';
import * as defaultAssemblyLineRepository from '../../infrastructure/assembly-line-configuration/assembly-line-configuration.repository.js';
import { toSnapshotKitchenConfiguration } from '../ai-data/ai-data.service.js';

/**
 * WEB10: the kitchen a plan is calculated with, and the versions of its layout and of its assembly
 * line, so the viewer can show the plan in that same layout. They do not change the calculation.
 *
 * @param {object|null} document - The stored kitchen configuration.
 * @param {{findById: (id: string) => Promise<object|null>}} [assemblyLineRepository]
 * @returns {Promise<object|null>} assemblyLineVersion is null when the kitchen has no line.
 */
export async function toPlanningKitchen(
  document,
  assemblyLineRepository = defaultAssemblyLineRepository,
) {
  if (!document) return null;
  const lineId = document.content?.assemblyLine?.configurationId;
  const line = lineId ? await assemblyLineRepository.findById(lineId) : null;
  return {
    ...toSnapshotKitchenConfiguration(document),
    layoutVersion: layoutVersionOf(document.content),
    assemblyLineVersion: line ? layoutVersionOf(line.content) : null,
  };
}
