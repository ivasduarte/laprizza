import { DomainError } from '../domain-error.js';

/** Languages every published version must have (the languages of the web application). */
export const POLICY_LANGUAGES = Object.freeze(['en', 'pt']);
export const MAX_POLICY_LENGTH = 40_000;

/** Another version was published after the one the publisher was editing. */
export const POLICY_VERSION_CONFLICT = 'PRIVACY_POLICY_VERSION_CONFLICT';

/**
 * Builds the next version of the Privacy Policy (GDP04). Versions are numbered 1, 2, 3...
 *
 * @param {Object} params
 * @param {number} params.currentVersion - Latest published version, 0 when there is none.
 * @param {number} params.basedOnVersion - Version the publisher was editing, 0 for the first one.
 * @param {{en: string, pt: string}} params.content - Markdown text per language.
 * @param {string} params.publishedBy - User id of the authorized publisher.
 * @param {Date} params.publishedAt
 */
export function nextPolicyVersion({
  currentVersion,
  basedOnVersion,
  content,
  publishedBy,
  publishedAt,
}) {
  if (!publishedBy) throw new DomainError('Invalid Privacy Policy: the publisher is required.');

  const texts = {};
  for (const language of POLICY_LANGUAGES) {
    const text = typeof content?.[language] === 'string' ? content[language].trim() : '';
    if (!text) throw new DomainError(`Invalid Privacy Policy: the "${language}" text is required.`);
    if (text.length > MAX_POLICY_LENGTH) {
      throw new DomainError(`Invalid Privacy Policy: the "${language}" text is too long.`);
    }
    texts[language] = text;
  }

  if (basedOnVersion !== currentVersion) {
    throw new DomainError(
      `The Privacy Policy is now at version ${currentVersion}; review it before publishing.`,
      POLICY_VERSION_CONFLICT,
    );
  }
  return { version: currentVersion + 1, content: texts, publishedBy, publishedAt };
}
