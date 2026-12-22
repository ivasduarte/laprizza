import * as kitchenConfigService from '../../application/kitchen-configuration/kitchen-configuration.service.js';

export const list = async (req, res, next, kitchenRepo) => {
  try {
    const configs = await kitchenConfigService.listConfigurations(kitchenRepo);
    res.status(200).json(configs);
  } catch (err) {
    next(err);
  }
};

export const create = async (
  req,
  res,
  next,
  kitchenRepo,
  assemblyLineRepo,
  pizzaComponentTypeRepo,
  pizzaSizeRepo,
) => {
  try {
    const newConfig = await kitchenConfigService.createConfiguration(
      req.body,
      kitchenRepo,
      assemblyLineRepo,
      pizzaComponentTypeRepo,
      pizzaSizeRepo,
    );
    res.status(201).json(newConfig);
  } catch (err) {
    next(err);
  }
};

export const validate = async (
  req,
  res,
  next,
  assemblyLineRepo,
  pizzaComponentTypeRepo,
  pizzaSizeRepo,
) => {
  try {
    const result = await kitchenConfigService.validateConfigurationContent(
      req.body.content,
      assemblyLineRepo,
      pizzaComponentTypeRepo,
      pizzaSizeRepo,
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const getActive = async (req, res, next, kitchenRepo) => {
  try {
    const config = await kitchenConfigService.getActiveConfiguration(kitchenRepo);
    res.status(200).json(config);
  } catch (err) {
    next(err);
  }
};

export const getById = async (req, res, next, kitchenRepo) => {
  try {
    const config = await kitchenConfigService.getConfigurationById(req.params.id, kitchenRepo);
    res.status(200).json(config);
  } catch (err) {
    next(err);
  }
};

export const update = async (
  req,
  res,
  next,
  kitchenRepo,
  assemblyLineRepo,
  pizzaComponentTypeRepo,
  pizzaSizeRepo,
) => {
  try {
    const config = await kitchenConfigService.updateConfiguration(
      req.params.id,
      req.body,
      kitchenRepo,
      assemblyLineRepo,
      pizzaComponentTypeRepo,
      pizzaSizeRepo,
    );
    res.status(200).json(config);
  } catch (err) {
    next(err);
  }
};

export const recordAvailabilityChange = async (
  req,
  res,
  next,
  kitchenRepo,
  onAvailabilityChanged = null,
) => {
  try {
    // The authenticated principal (auth.middleware -> authenticateAccessToken) exposes `userId`.
    const actorId = req.user?.userId ? String(req.user.userId) : null;
    const correlationId = req.id || req.headers?.['x-correlation-id'] || null;
    const config = await kitchenConfigService.recordResourceAvailabilityChange(
      req.params.id,
      req.body,
      actorId,
      kitchenRepo,
      correlationId,
    );
    res.status(201).json(config);
    if (onAvailabilityChanged) {
      const overrides = config.content?.resourceAvailabilityOverrides ?? [];
      void onAvailabilityChanged({
        kitchenConfiguration: config,
        change: overrides[overrides.length - 1] ?? null,
        correlationId,
      });
    }
  } catch (err) {
    next(err);
  }
};

export const remove = async (req, res, next, kitchenRepo) => {
  try {
    await kitchenConfigService.removeConfiguration(req.params.id, kitchenRepo);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const activate = async (req, res, next, kitchenRepo) => {
  try {
    const config = await kitchenConfigService.activateConfiguration(req.params.id, kitchenRepo);
    res.status(200).json(config);
  } catch (err) {
    next(err);
  }
};
