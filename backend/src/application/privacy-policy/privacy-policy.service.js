import * as defaultRepository from '../../infrastructure/privacy-policy/privacy-policy.repository.js';
import {
  POLICY_VERSION_CONFLICT,
  nextPolicyVersion,
} from '../../domain/privacy-policy/privacy-policy.domain.js';
import { DomainError } from '../../domain/domain-error.js';
import { AppError } from '../app-error.js';

const DUPLICATE_KEY_ERROR_CODE = 11000;

// The publisher is kept in the database and in the audit log, never shown to the public.
const toSummaryDto = ({ version, publishedAt }) => ({ version, publishedAt });
const toPolicyDto = (policy) => ({
  ...toSummaryDto(policy),
  content: { en: policy.content.en, pt: policy.content.pt },
});

const notFound = (message) => new AppError(message, 404, null, 'PRIVACY_POLICY_NOT_FOUND');
const conflict = (message) => new AppError(message, 409, null, POLICY_VERSION_CONFLICT);

export async function getCurrentPolicy(repository = defaultRepository) {
  const policy = await repository.findLatest();
  if (!policy) throw notFound('No Privacy Policy has been published yet.');
  return toPolicyDto(policy);
}

export async function getPolicyVersion(version, repository = defaultRepository) {
  const policy = await repository.findByVersion(version);
  if (!policy) throw notFound('Privacy Policy version not found.');
  return toPolicyDto(policy);
}

export async function listPolicyVersions(repository = defaultRepository) {
  return (await repository.listVersions()).map(toSummaryDto);
}

export async function publishPolicy(
  { basedOnVersion, content, publishedBy },
  repository = defaultRepository,
) {
  const current = await repository.findLatest();
  try {
    const next = nextPolicyVersion({
      currentVersion: current?.version ?? 0,
      basedOnVersion,
      content,
      publishedBy,
      publishedAt: new Date(),
    });
    return toPolicyDto(await repository.insert(next));
  } catch (err) {
    if (err instanceof DomainError) {
      throw err.code === POLICY_VERSION_CONFLICT
        ? conflict(err.message)
        : new AppError(err.message, 400);
    }
    if (err.code === DUPLICATE_KEY_ERROR_CODE) {
      throw conflict(
        'Another version was published at the same time; review it before publishing.',
      );
    }
    throw err;
  }
}
