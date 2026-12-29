import { MAX_POLICY_LENGTH } from '../../domain/privacy-policy/privacy-policy.domain.js';

const json = (schema) => ({ 'application/json': { schema } });
const error = (description) => ({
  description,
  content: json({ $ref: '#/components/schemas/Error' }),
});

const version = { type: 'integer', minimum: 1, example: 1 };
const publishedAt = { type: 'string', format: 'date-time' };
const text = {
  type: 'string',
  minLength: 1,
  maxLength: MAX_POLICY_LENGTH,
  description: 'Markdown text.',
};
const content = {
  type: 'object',
  required: ['en', 'pt'],
  properties: { en: text, pt: text },
};
const policy = {
  type: 'object',
  required: ['version', 'publishedAt', 'content'],
  properties: { version, publishedAt, content },
};

export const privacyPolicyPaths = {
  '/privacy-policy': {
    get: {
      tags: ['Privacy Policy'],
      summary: 'Current Privacy Policy (public)',
      responses: {
        200: { description: 'Latest published version', content: json(policy) },
        404: error('No version published yet'),
        429: error('Too many anonymous requests'),
      },
    },
  },
  '/privacy-policy/versions': {
    get: {
      tags: ['Privacy Policy'],
      summary: 'Published versions, newest first (public)',
      responses: {
        200: {
          description: 'Success',
          content: json({
            type: 'array',
            items: {
              type: 'object',
              required: ['version', 'publishedAt'],
              properties: { version, publishedAt },
            },
          }),
        },
        429: error('Too many anonymous requests'),
      },
    },
    post: {
      tags: ['Privacy Policy'],
      summary: 'Publish a new version (MANAGER)',
      description:
        'Published versions are never changed. basedOnVersion is the version the publisher was editing (0 for the first one): when a newer version exists, or the request is repeated, the answer is 409.',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['basedOnVersion', 'content'],
          properties: { basedOnVersion: { type: 'integer', minimum: 0, example: 0 }, content },
        }),
      },
      responses: {
        201: { description: 'Published', content: json(policy) },
        400: error('Validation failed'),
        401: error('Unauthorized'),
        403: error('Forbidden'),
        409: error('PRIVACY_POLICY_VERSION_CONFLICT'),
      },
    },
  },
  '/privacy-policy/versions/{version}': {
    get: {
      tags: ['Privacy Policy'],
      summary: 'One published version (public)',
      parameters: [{ name: 'version', in: 'path', required: true, schema: version }],
      responses: {
        200: { description: 'Success', content: json(policy) },
        400: error('Invalid version'),
        404: error('Version not found'),
        429: error('Too many anonymous requests'),
      },
    },
  },
};
