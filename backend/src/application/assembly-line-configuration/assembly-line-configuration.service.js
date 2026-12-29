import * as defaultAssemblyLineRepo from '../../infrastructure/assembly-line-configuration/assembly-line-configuration.repository.js';
import * as defaultKitchenRepo from '../../infrastructure/kitchen-configuration/kitchen-configuration.repository.js';
import {
  createAssemblyLineConfigurationData,
  validateAssemblyLineConfigurationContent,
} from '../../domain/assembly-line-configuration/assembly-line-configuration.domain.js';
import {
  ASSEMBLY_LINE_LAYOUT_FIELDS,
  withLayoutVersion,
} from '../../domain/layout/layout-version.domain.js';
import { DomainError } from '../../domain/domain-error.js';
import { AppError } from '../app-error.js';

const NOT_FOUND_MESSAGE = 'Assembly Line configuration not found.';

function toAppError(err) {
  return new AppError(err.message, 400, err.details);
}

/**
 * Maps a persisted assembly line configuration entity into its API DTO.
 */
export function toAssemblyLineConfigurationDto(config) {
  return {
    id: config._id || config.id,
    name: config.name,
    content: config.content,
  };
}

/**
 * Lists all saved assembly line configurations.
 */
export async function listConfigurations(assemblyLineRepo = defaultAssemblyLineRepo) {
  const configs = await assemblyLineRepo.list();
  return configs.map(toAssemblyLineConfigurationDto);
}

/**
 * Retrieves an assembly line configuration by its identifier.
 */
export async function getConfigurationById(id, assemblyLineRepo = defaultAssemblyLineRepo) {
  const config = await assemblyLineRepo.findById(id);
  if (!config) throw new AppError(NOT_FOUND_MESSAGE, 404);
  return toAssemblyLineConfigurationDto(config);
}

/**
 * Validates and creates a new assembly line configuration.
 */
export async function createConfiguration(data, assemblyLineRepo = defaultAssemblyLineRepo) {
  try {
    const validData = createAssemblyLineConfigurationData(data.name, data.content);
    const newConfig = await assemblyLineRepo.create({
      ...validData,
      content: withLayoutVersion(validData.content, null, ASSEMBLY_LINE_LAYOUT_FIELDS),
    });
    return toAssemblyLineConfigurationDto(newConfig);
  } catch (error) {
    if (error instanceof DomainError) throw toAppError(error);
    throw error;
  }
}

/**
 * Content changes are fully validated before being saved, including checking that no
 * referencing kitchen configuration loses 3D elements mapped to operational resources (A7).
 * A concurrent update is refused, so no version of the layout is ever lost (WEB10).
 */
export async function updateConfiguration(
  id,
  updateData,
  assemblyLineRepo = defaultAssemblyLineRepo,
  kitchenRepo = defaultKitchenRepo,
) {
  const config = await assemblyLineRepo.findById(id);
  if (!config) throw new AppError(NOT_FOUND_MESSAGE, 404);
  const dataToSave = {};
  try {
    if (updateData.name !== undefined) {
      if (typeof updateData.name !== 'string' || updateData.name.trim().length === 0) {
        throw new DomainError('Name is required and cannot be empty.');
      }
      dataToSave.name = updateData.name.trim();
    }
    if (updateData.content !== undefined) {
      const validatedContent = validateAssemblyLineConfigurationContent(updateData.content);

      if (typeof kitchenRepo?.findReferencingAssemblyLine === 'function') {
        const nextLineElementIds = new Set((validatedContent.elements ?? []).map((el) => el.id));
        const referencingKitchens = await kitchenRepo.findReferencingAssemblyLine(id);

        for (const kitchen of referencingKitchens) {
          const kitchenElementIds = new Set((kitchen.content?.elements ?? []).map((el) => el.id));
          for (const res of kitchen.content?.operationalResources ?? []) {
            if (
              res.elementId &&
              !kitchenElementIds.has(res.elementId) &&
              !nextLineElementIds.has(res.elementId)
            ) {
              throw new AppError(
                `Cannot remove 3D element '${res.elementId}' referenced by operational resource '${res.id}' in kitchen configuration '${kitchen.name}'.`,
                409,
              );
            }
          }
        }
      }

      dataToSave.content = withLayoutVersion(
        validatedContent,
        config.content,
        ASSEMBLY_LINE_LAYOUT_FIELDS,
      );
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof DomainError) throw toAppError(error);
    throw error;
  }
  const updatedConfig = await assemblyLineRepo.update(id, dataToSave, config.__v);
  if (!updatedConfig) {
    if (!(await assemblyLineRepo.findById(id))) throw new AppError(NOT_FOUND_MESSAGE, 404);
    throw new AppError(
      'Concurrent assembly line configuration update conflict; please retry.',
      409,
      null,
      'ASSEMBLY_LINE_CONFIGURATION_UPDATE_CONFLICT',
    );
  }
  return toAssemblyLineConfigurationDto(updatedConfig);
}

/**
 * Deletes an assembly line configuration if it is not referenced by any kitchen configuration.
 */
export async function removeConfiguration(id, assemblyLineRepo = defaultAssemblyLineRepo) {
  const config = await assemblyLineRepo.findById(id);
  if (!config) throw new AppError(NOT_FOUND_MESSAGE, 404);
  const references = await assemblyLineRepo.countKitchenConfigurationReferences(id);
  if (references > 0) {
    throw new AppError(
      `Cannot delete an assembly line configuration referenced by ${references} kitchen configuration(s).`,
      409,
    );
  }
  await assemblyLineRepo.remove(id);
}

/**
 * Validates assembly line configuration content without persisting changes.
 */
export function validateConfigurationContent(content) {
  try {
    validateAssemblyLineConfigurationContent(content);
    return { valid: true };
  } catch (error) {
    if (error instanceof DomainError) throw toAppError(error);
    throw error;
  }
}
