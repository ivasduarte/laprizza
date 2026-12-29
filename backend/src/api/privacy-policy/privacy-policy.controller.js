import * as service from '../../application/privacy-policy/privacy-policy.service.js';

export const getCurrent = async (_req, res, next, repository) => {
  try {
    res.status(200).json(await service.getCurrentPolicy(repository));
  } catch (error) {
    next(error);
  }
};

export const list = async (_req, res, next, repository) => {
  try {
    res.status(200).json(await service.listPolicyVersions(repository));
  } catch (error) {
    next(error);
  }
};

export const getByVersion = async (req, res, next, repository) => {
  try {
    const version = Number(req.params.version);
    res.status(200).json(await service.getPolicyVersion(version, repository));
  } catch (error) {
    next(error);
  }
};

export const publish = async (req, res, next, repository) => {
  // Refused attempts (401/403) are already recorded by the authorization middleware.
  const audit = (details) =>
    req.app?.locals?.securityLogger?.log('PRIVACY_POLICY_PUBLICATION', {
      userId: req.user?.userId,
      basedOnVersion: req.body.basedOnVersion,
      ...details,
    });
  try {
    const policy = await service.publishPolicy(
      { ...req.body, publishedBy: req.user.userId },
      repository,
    );
    audit({ version: policy.version, result: 'OK' });
    res.status(201).json(policy);
  } catch (error) {
    audit({ result: `ERROR_${error.status ?? 500}` });
    next(error);
  }
};
