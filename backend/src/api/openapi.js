import pkg from '../../package.json' with { type: 'json' };
import {
  API_VERSIONS,
  CURRENT_API_VERSION,
  SUPPORTED_API_VERSIONS,
  apiPrefix,
} from './api-versions.js';
import { planningPaths } from './planning/planning.openapi.js';
import { ordersPaths } from './orders/orders.openapi.js';
import {
  preparationExecutionsPaths,
  preparationExecutionsSchemas,
} from './preparation-executions/preparation-executions.openapi.js';
import { preparationPlansPaths } from './preparation-plans/preparation-plans.openapi.js';
import {
  executionHistoryPaths,
  executionHistorySchemas,
} from './preparation-executions/execution-history.openapi.js';
import { planAmendmentsPaths } from './plan-amendments/plan-amendments.openapi.js';
import { privacyPolicyPaths } from './privacy-policy/privacy-policy.openapi.js';
import { externalAuthPaths } from './auth/external-auth.openapi.js';
import { activationPaths } from './auth/activation.openapi.js';
import { usersPaths, adminUserSchema } from './users/users.openapi.js';

const errorResponse = (description) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});

const objectIdPathParam = (name) => ({
  name,
  in: 'path',
  required: true,
  schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
});
const productIdParam = objectIdPathParam('productId');
const sizeIdParam = objectIdPathParam('sizeId');
const idParam = objectIdPathParam('id');

const assemblyLineConfigurationResponse = (description) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/AssemblyLineConfiguration' } },
  },
});
const sharedResourceNameParam = {
  name: 'name',
  in: 'path',
  required: true,
  description:
    'File name: letters (accents allowed), numbers, spaces, dots, hyphens or underscores (max. 100 characters), starting with a letter or number. Allowed extensions: .pdf, .md, .txt, .docx, .xlsx, .png, .jpg.',
  schema: { type: 'string', maxLength: 100 },
};

/**
 * Version-independent part of the OpenAPI description: endpoints, request bodies,
 * responses and schemas. `buildOpenApiSpec` adds the per-version metadata.
 */
const baseSpec = {
  openapi: '3.0.3',
  paths: {
    '/health': {
      get: {
        summary: 'Service health check',
        responses: {
          200: {
            description: 'The service is running',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'ok' },
                    version: { type: 'string', example: pkg.version },
                    timestamp: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
          503: {
            description: 'The database is not reachable',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'unavailable' },
                    version: { type: 'string', example: pkg.version },
                    timestamp: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/version': {
      get: {
        summary: 'Deployed version',
        description:
          'Commit of the running release, read from VERSION.json at startup. sha and shortSha are "unknown" when the file does not exist.',
        responses: {
          200: {
            description: 'The deployed version',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/VersionInfo' } },
            },
          },
        },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Authenticate user',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['identifier', 'password'],
                properties: { identifier: { type: 'string' }, password: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { token: { type: 'string' } } },
              },
            },
          },
          400: { description: 'Validation error' },
          401: { description: 'Invalid credentials' },
        },
      },
    },
    '/auth/me': {
      get: {
        summary: 'Current user (roles and permissions are read from the database on every request)',
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: 'The authenticated user. Never cached (Cache-Control: no-store).',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SessionUser' } },
            },
          },
          401: errorResponse(
            'No valid session: TOKEN_MISSING, TOKEN_INVALID, TOKEN_EXPIRED or SESSION_REVOKED',
          ),
        },
      },
    },
    '/auth/guest-permissions': {
      get: {
        summary: 'Permissions of a visitor without a session (public)',
        responses: {
          200: {
            description: 'Guest permissions (may be cached for 5 minutes)',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['permissions'],
                  properties: { permissions: { type: 'array', items: { type: 'string' } } },
                },
              },
            },
          },
        },
      },
    },
    ...externalAuthPaths,
    ...activationPaths,
    ...usersPaths,
    '/customers': {
      get: {
        summary: 'List customers (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'search',
            in: 'query',
            required: false,
            description: 'Case-insensitive partial match on name, email or phone number.',
            schema: { type: 'string', maxLength: 100 },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Customer' } },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        summary: 'Create customer (MANAGER only)',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'phoneNumber', 'address'],
                properties: {
                  name: {
                    type: 'string',
                    minLength: 3,
                    maxLength: 50,
                    description:
                      'WEB04: letters only (any alphabet, accents), words separated by one space, apostrophe or hyphen.',
                  },
                  email: { type: 'string', format: 'email' },
                  phoneNumber: {
                    type: 'string',
                    description:
                      'Portuguese phone number in any common format. Stored as 9 national digits and must be unique.',
                    example: '+351 912 345 678',
                  },
                  address: { $ref: '#/components/schemas/Address' },
                  dietaryRestrictions: {
                    type: 'array',
                    uniqueItems: true,
                    items: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Customer' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          409: errorResponse('Email or phone number already in use'),
        },
      },
    },
    '/customers/{id}': {
      get: {
        summary: 'Get customer by ID (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Customer' } },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Customer not found'),
        },
      },
      patch: {
        summary: 'Update customer (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                minProperties: 1,
                properties: {
                  name: {
                    type: 'string',
                    minLength: 3,
                    maxLength: 50,
                    description:
                      'WEB04: letters only (any alphabet, accents), words separated by one space, apostrophe or hyphen.',
                  },
                  email: { type: 'string', format: 'email' },
                  phoneNumber: { type: 'string', example: '+351 912 345 678' },
                  address: { $ref: '#/components/schemas/Address' },
                  dietaryRestrictions: {
                    type: 'array',
                    uniqueItems: true,
                    items: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  },
                  isActive: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Customer' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Customer not found'),
          409: errorResponse('Email or phone number already in use'),
        },
      },
    },
    '/customers/me': {
      get: {
        summary: "The authenticated customer's own record (the id comes from the session only)",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: 'Own customer record. Never cached (Cache-Control: no-store).',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Customer' } } },
          },
          401: errorResponse('No valid session'),
          403: errorResponse('Missing permission customers:read:own (FORBIDDEN)'),
          404: errorResponse('No customer linked to this account (CUSTOMER_PROFILE_NOT_FOUND)'),
        },
      },
      post: {
        summary:
          'Create the own customer record of a Customer account that has none (self-service)',
        description:
          'The e-mail is the one of the account (an email in the body is ignored) and the record is linked to the account. ' +
          'The phone number is required: it is only asked here, never at login. Allowed once per account.',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'phoneNumber', 'address'],
                properties: {
                  name: { type: 'string', example: 'Ana Costa' },
                  phoneNumber: { type: 'string', example: '912345678' },
                  address: { $ref: '#/components/schemas/Address' },
                  dietaryRestrictions: {
                    type: 'array',
                    items: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                    description: 'Allergen ids',
                  },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Customer record created and linked to the account. Never cached.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Customer' } } },
          },
          400: errorResponse('Validation failed, invalid address or PHONE_INVALID'),
          401: errorResponse('No valid session'),
          403: errorResponse('Missing permission customers:write:own (FORBIDDEN)'),
          409: errorResponse(
            'CUSTOMER_PROFILE_EXISTS (already linked), CUSTOMER_EMAIL_IN_USE (a record already uses the e-mail of the account) or PHONE_IN_USE',
          ),
        },
      },
      patch: {
        summary: 'Update the own phone number and/or address (self-service)',
        description:
          'The record is the one linked to the session (an id in the request is never used). ' +
          'Only phoneNumber and address are accepted: any other field answers 400. The address is replaced as a whole.',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                minProperties: 1,
                additionalProperties: false,
                properties: {
                  phoneNumber: { type: 'string', example: '912345678' },
                  address: { $ref: '#/components/schemas/Address' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Updated own customer record. Never cached.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Customer' } } },
          },
          400: errorResponse('Validation failed, invalid address or PHONE_INVALID'),
          401: errorResponse('No valid session'),
          403: errorResponse('Missing permission customers:write:own (FORBIDDEN)'),
          404: errorResponse(
            'No active customer linked to this account (CUSTOMER_PROFILE_NOT_FOUND)',
          ),
          409: errorResponse('PHONE_IN_USE (another customer uses this phone number)'),
        },
      },
    },
    '/pizza-size': {
      get: {
        summary: 'List pizza sizes (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'search',
            in: 'query',
            required: false,
            description: 'Case-insensitive partial match on name.',
            schema: { type: 'string', maxLength: 100 },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/PizzaSize' } },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        summary: 'Create pizza size (MANAGER only)',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: {
                    type: 'string',
                    minLength: 3,
                    maxLength: 50,
                    description:
                      'WEB04: letters only (any alphabet, accents), words separated by one space, apostrophe or hyphen.',
                  },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/PizzaSize' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          409: errorResponse('Name already in use'),
        },
      },
    },
    '/pizza-size/{id}': {
      get: {
        summary: 'Get pizza size by ID (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/PizzaSize' } },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Pizza Size not found'),
        },
      },
      patch: {
        summary: 'Update pizza size (MANAGER only)',
        description:
          'Setting isActive to false is refused while the pizza size is used in size configurations of any product. Remove them first.',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                minProperties: 1,
                properties: {
                  name: {
                    type: 'string',
                    minLength: 3,
                    maxLength: 50,
                    description:
                      'WEB04: letters only (any alphabet, accents), words separated by one space, apostrophe or hyphen.',
                  },
                  isActive: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/PizzaSize' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Pizza Size not found'),
          409: errorResponse(
            'Name already in use, or the pizza size has size configurations and cannot be removed',
          ),
        },
      },
    },
    '/product-categories': {
      get: {
        summary: 'List or search product categories (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'name',
            in: 'query',
            required: false,
            description:
              'Exact name, ignoring case and accents. A partial or blank name returns an empty list. Without this parameter, only active categories are returned.',
            schema: { type: 'string' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/ProductCategory' } },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        summary: 'Create product category (MANAGER only)',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: { name: { type: 'string', example: 'Beverages' } },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ProductCategory' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          409: errorResponse('An active category already has this name.'),
        },
      },
    },
    '/product-categories/{id}': {
      get: {
        summary: 'Get product category by ID (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ProductCategory' } },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product category not found'),
        },
      },
      put: {
        summary: 'Update product category name (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: { name: { type: 'string', example: 'Soft Drinks' } },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ProductCategory' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product category not found'),
          409: errorResponse('Name already in use'),
        },
      },
      delete: {
        summary: 'Remove product category (MANAGER only)',
        description: 'A category referenced by products cannot be removed.',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          204: { description: 'Removed' },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product category not found'),
          409: errorResponse('Category is referenced by active products'),
        },
      },
    },
    '/allergens': {
      get: {
        summary: 'List allergens (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'name',
            in: 'query',
            required: false,
            description: 'Case-insensitive partial match on name.',
            schema: { type: 'string' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Allergen' } },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        summary: 'Create allergen (MANAGER only)',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: { name: { type: 'string', minLength: 1, example: 'Gluten' } },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Allergen' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          409: errorResponse('Allergen name already in use'),
        },
      },
    },
    '/allergens/name/{name}': {
      get: {
        summary: 'Get allergen by exact name, case-insensitive (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Allergen' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Allergen not found'),
        },
      },
    },
    '/allergens/{id}': {
      get: {
        summary: 'Get allergen by ID (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Allergen' } },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Allergen not found'),
        },
      },
      put: {
        summary: 'Deactivate allergen (MANAGER only). Only { "isActive": false } is accepted.',
        description:
          'Logical removal. An allergen referenced by existing products or customers cannot be deactivated.',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['isActive'],
                properties: { isActive: { type: 'boolean', enum: [false] } },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Deactivated',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Allergen' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Allergen not found'),
          409: errorResponse('Allergen is referenced by existing products ou customers'),
        },
      },
    },
    '/predefined-pizzas': {
      get: {
        summary: 'List predefined pizzas (MANAGER and EMPLOYEE)',
        description: 'Only active predefined pizzas are returned.',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'name',
            in: 'query',
            required: false,
            description: 'Case-insensitive partial match on the name of the represented product.',
            schema: { type: 'string' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/PredefinedPizza' } },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        summary: 'Create predefined pizza (MANAGER only)',
        description:
          'The pizza is represented by an active sellable product. The default configuration only accepts active pizza components without repetitions, respecting the minimum/maximum of each pizza component type. Every size needs a component size configuration for every component. Optional sizePrices give the menu price of the pizza for some or all of its sizes (ADR-0062); a size without one is priced as the sum of its component prices (ADR-0060).',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['productId', 'sizeIds', 'componentIds'],
                properties: {
                  productId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  sizeIds: {
                    type: 'array',
                    minItems: 1,
                    items: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  },
                  componentIds: {
                    type: 'array',
                    minItems: 1,
                    items: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  },
                  sizePrices: { $ref: '#/components/schemas/PredefinedPizzaSizePrices' },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/PredefinedPizza' } },
            },
          },
          400: errorResponse('Validation error or broken business rule'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          409: errorResponse('A predefined pizza already exists for this product'),
        },
      },
    },
    '/predefined-pizzas/name/{name}': {
      get: {
        summary:
          'Get predefined pizza by exact product name, case-insensitive (MANAGER and EMPLOYEE)',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/PredefinedPizzaDetails' },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Predefined pizza not found'),
        },
      },
    },
    '/predefined-pizzas/{id}': {
      get: {
        summary: 'Get predefined pizza and its default configuration by ID (MANAGER and EMPLOYEE)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/PredefinedPizzaDetails' },
              },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Predefined pizza not found'),
        },
      },
      put: {
        summary: 'Update or deactivate predefined pizza (MANAGER only)',
        description:
          'Accepts sizeIds, componentIds, sizePrices and/or { "isActive": false }. When sizes or components change, the full validation of the creation is repeated. sizePrices replaces all the size prices; when only sizeIds change, the prices of the sizes no longer offered are dropped. Reactivation is not supported.',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                minProperties: 1,
                properties: {
                  sizeIds: {
                    type: 'array',
                    minItems: 1,
                    items: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  },
                  componentIds: {
                    type: 'array',
                    minItems: 1,
                    items: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  },
                  sizePrices: { $ref: '#/components/schemas/PredefinedPizzaSizePrices' },
                  isActive: { type: 'boolean', enum: [false] },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Updated',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/PredefinedPizza' } },
            },
          },
          400: errorResponse('Validation error or broken business rule'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Predefined pizza not found'),
        },
      },
    },
    '/pizza-component-type': {
      get: {
        summary: 'List or search pizza component types (MANAGER only)',
        description:
          'Without the name parameter, only active types are returned, sorted by assembly order. With it, removed (inactive) types can also be found.',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'name',
            in: 'query',
            required: false,
            description:
              'Exact name, ignoring case and accents. A partial or blank name returns an empty list.',
            schema: { type: 'string' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/PizzaComponentType' },
                },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        summary: 'Create pizza component type (MANAGER only)',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'assemblyOrder', 'minQuantity'],
                properties: {
                  name: { type: 'string', example: 'Cheese' },
                  assemblyOrder: { type: 'integer', minimum: 1, example: 3 },
                  minQuantity: { type: 'integer', minimum: 0, example: 0 },
                  maxQuantity: { type: 'integer', minimum: 1, nullable: true, example: 1 },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/PizzaComponentType' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          409: errorResponse('Name or assembly order already in use'),
        },
      },
    },
    '/pizza-component-type/{id}': {
      get: {
        summary: 'Get pizza component type by ID (MANAGER only)',
        description: 'Removed (inactive) types are also returned, with isActive = false.',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/PizzaComponentType' } },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Pizza component type not found'),
        },
      },
      put: {
        summary: 'Update pizza component type (MANAGER only)',
        description:
          'Replaces name, assembly order and quantity limits. Not applicable to removed types. The default types (isSystem = true) cannot be changed.',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'assemblyOrder', 'minQuantity'],
                properties: {
                  name: { type: 'string', example: 'Cheese' },
                  assemblyOrder: { type: 'integer', minimum: 1, example: 3 },
                  minQuantity: { type: 'integer', minimum: 0, example: 0 },
                  maxQuantity: { type: 'integer', minimum: 1, nullable: true, example: 1 },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/PizzaComponentType' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Pizza component type not found'),
          409: errorResponse('Name or assembly order already in use, or default type'),
        },
      },
      delete: {
        summary: 'Remove pizza component type (MANAGER only)',
        description:
          'Logical removal (isActive = false). Default types (isSystem = true) and types referenced by products cannot be removed.',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          204: { description: 'Removed' },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Pizza component type not found or already removed'),
          409: errorResponse(
            'Pizza component type is referenced by products, or is a default type',
          ),
        },
      },
    },
    '/products/{productId}/size-configurations': {
      get: {
        summary: 'List the size configurations of a product (MANAGER, EMPLOYEE)',
        security: [{ BearerAuth: [] }],
        parameters: [productIdParam],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/ComponentSizeConfiguration' },
                },
              },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product not found'),
        },
      },
      post: {
        summary: 'Create a size configuration (MANAGER only)',
        description:
          'Defines the price of a pizza component for a pizza size. Only pizza components can have size configurations, and each size can be configured once per product. stockUnitsConsumed is mandatory for stock controlled products and must be null or omitted otherwise.',
        security: [{ BearerAuth: [] }],
        parameters: [productIdParam],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['pizzaSizeId', 'price'],
                properties: {
                  pizzaSizeId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  price: { type: 'number', minimum: 0, example: 1.5 },
                  stockUnitsConsumed: { type: 'integer', minimum: 1, nullable: true, example: 2 },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Created',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ComponentSizeConfiguration' },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product or pizza size not found, or inactive'),
          409: errorResponse('The pizza size is already configured for this product'),
        },
      },
    },
    '/products/{productId}/size-configurations/{sizeId}': {
      get: {
        summary: 'Get a size configuration (MANAGER, EMPLOYEE)',
        security: [{ BearerAuth: [] }],
        parameters: [productIdParam, sizeIdParam],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ComponentSizeConfiguration' },
              },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product or size configuration not found'),
        },
      },
      put: {
        summary: 'Update a size configuration (MANAGER only)',
        description:
          'Replaces price and stockUnitsConsumed. The pizza size cannot be changed: remove the configuration and create a new one.',
        security: [{ BearerAuth: [] }],
        parameters: [productIdParam, sizeIdParam],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['price'],
                properties: {
                  price: { type: 'number', minimum: 0, example: 2 },
                  stockUnitsConsumed: { type: 'integer', minimum: 1, nullable: true, example: 3 },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ComponentSizeConfiguration' },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product, pizza size or size configuration not found'),
        },
      },
      delete: {
        summary: 'Remove a size configuration (MANAGER only)',
        description: 'Physical removal. Returns the removed configuration.',
        security: [{ BearerAuth: [] }],
        parameters: [productIdParam, sizeIdParam],
        responses: {
          200: {
            description: 'Removed',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ComponentSizeConfiguration' },
              },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product or size configuration not found'),
        },
      },
    },
    '/products': {
      get: {
        summary: 'List products',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'search',
            in: 'query',
            required: false,
            description: 'Case-insensitive partial match on name or description.',
            schema: { type: 'string', maxLength: 100 },
          },
          {
            name: 'categoryId',
            in: 'query',
            required: false,
            description: 'Filter by category ID.',
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
          {
            name: 'sellable',
            in: 'query',
            required: false,
            description: 'Filter by sellable status',
            schema: { type: 'boolean' },
          },
          {
            name: 'isActive',
            in: 'query',
            required: false,
            description: 'Filter by active status.',
            schema: { type: 'boolean' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Product' } },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
        },
      },
      post: {
        summary: 'Create product (MANAGER only)',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'description', 'sellable', 'stockControlled', 'categoryId'],
                properties: {
                  name: { type: 'string', minLength: 1, maxLength: 100 },
                  description: { type: 'string' },
                  price: { type: 'number', minimum: 0 },
                  sellable: { type: 'boolean' },
                  stockControlled: { type: 'boolean' },
                  categoryId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  pizzaComponentTypeId: {
                    type: 'string',
                    pattern: '^[0-9a-fA-F]{24}$',
                    nullable: true,
                  },
                  allergenIds: {
                    type: 'array',
                    uniqueItems: true,
                    items: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Product' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Referenced entity not found'),
        },
      },
    },
    '/products/{id}': {
      get: {
        summary: 'Get product by ID',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Product' } },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          404: errorResponse('Product not found'),
        },
      },
      patch: {
        summary: 'Update product (MANAGER only)',
        description:
          'Setting isActive to false is refused while the product has size configurations. Remove them first.',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                minProperties: 1,
                properties: {
                  name: { type: 'string', minLength: 1, maxLength: 100 },
                  description: { type: 'string' },
                  price: { type: 'number', minimum: 0 },
                  sellable: { type: 'boolean' },
                  stockControlled: { type: 'boolean' },
                  categoryId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  pizzaComponentTypeId: {
                    type: 'string',
                    pattern: '^[0-9a-fA-F]{24}$',
                    nullable: true,
                  },
                  allergenIds: {
                    type: 'array',
                    uniqueItems: true,
                    items: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                  },
                  isActive: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Product' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product or referenced entity not found'),
          409: errorResponse(
            'Name already in use, or the product has size configurations and cannot be removed',
          ),
        },
      },
    },
    '/catalogue': {
      get: {
        summary: 'List products in the catalogue (CUSTOMER, MANAGER, EMPLOYEE)',
        description: 'Returns only active and sellable products, formatted for the catalogue.',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'search',
            in: 'query',
            required: false,
            description: 'Case-insensitive partial match on name or description.',
            schema: { type: 'string', maxLength: 100 },
          },
          {
            name: 'categoryId',
            in: 'query',
            required: false,
            description: 'Filter by category ID.',
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/CatalogueItem' } },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/catalogue/{id}': {
      get: {
        summary: 'Get catalogue item by ID (CUSTOMER, MANAGER, EMPLOYEE)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/CatalogueItem' } },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product not found in the catalogue'),
        },
      },
    },
    '/stock': {
      get: {
        summary: 'List stock (MANAGER and EMPLOYEE)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'search',
            in: 'query',
            required: false,
            description: 'Case-insensitive partial match on product name.',
            schema: { type: 'string', maxLength: 100 },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Stock' } },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/stock/{productId}': {
      get: {
        summary: 'Get stock by Product ID (MANAGER and EMPLOYEE)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'productId',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Stock' } },
            },
          },
          400: errorResponse('Invalid Product ID or Product is not stock controlled'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product not found'),
        },
      },
      patch: {
        summary: 'Adjust stock quantity (MANAGER and EMPLOYEE)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'productId',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['amount', 'operation'],
                properties: {
                  amount: {
                    type: 'integer',
                    minimum: 0,
                    maximum: 100000,
                    description:
                      'increase/decrease: units to move (> 0). set: the counted quantity (>= 0) that replaces the current one (WEB04).',
                  },
                  operation: {
                    type: 'string',
                    enum: ['increase', 'decrease', 'set'],
                    description:
                      'Type of adjustment. The result must stay between 0 and 100000 units.',
                  },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Stock' } },
            },
          },
          400: errorResponse(
            'VALIDATION_FAILED, not stock controlled, STOCK_NEGATIVE (below 0) or STOCK_ABOVE_MAXIMUM (above 100000)',
          ),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Product not found'),
        },
      },
    },
    '/ai-data/snapshot': {
      get: {
        summary: 'Obter snapshot de dados para o motor de IA (MANAGER only)',
        description:
          'Devolve o estado atual do catálogo (produtos, stock, pizzas predefinidas e tamanhos) unificado para alimentar o motor Prolog de escalonamento.',
        tags: ['AI Scheduling'], // Isto cria uma secção dedicada no Swagger UI
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'scenarioId',
            in: 'query',
            schema: { type: 'string', pattern: '^[A-Z0-9-]{1,64}$' },
            description: 'AI scenario code; requires stockMode.',
          },
          {
            name: 'stockMode',
            in: 'query',
            schema: { type: 'string', enum: ['live', 'scenario'] },
          },
          {
            name: 'forecastId',
            in: 'query',
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
            description: 'Saved forecast version to include. Default: the most recent active one.',
          },
          {
            name: 'supplierScenarioId',
            in: 'query',
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
            description:
              'Saved supplier scenario version to include. Default: the most recent active one.',
          },
          {
            name: 'kitchenConfigurationId',
            in: 'query',
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
            description:
              'Saved kitchen configuration ID to load for historical/replanning runs (BCK13). Default: the active kitchen configuration.',
          },
          {
            name: 'resourceConfigVersion',
            in: 'query',
            schema: { type: 'integer', minimum: 1 },
            description:
              'Historical operational resource & preparation definition version to select from the kitchen configuration (BCK13). Default: latest version.',
          },
          {
            name: 'ruleVersion',
            in: 'query',
            schema: { type: 'integer', minimum: 1 },
            description:
              'Historical preparation rule version to select from the kitchen configuration (BCK13.5). Default: latest version.',
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    products: {
                      type: 'array',
                      items: {
                        type: 'object',
                        required: ['id', 'name', 'sellable', 'stockControlled', 'isPizzaComponent'],
                        properties: {
                          id: { type: 'string', example: '65231abcd345678901234567' },
                          name: { type: 'string', example: 'Pizza Dough' },
                          sellable: { type: 'boolean' },
                          stockControlled: { type: 'boolean' },
                          isPizzaComponent: { type: 'boolean' },
                          pizzaComponentTypeId: {
                            type: 'string',
                            pattern: '^[0-9a-fA-F]{24}$',
                          },
                          componentCategory: {
                            type: 'string',
                            enum: ['BASE_DOUGH', 'BASE_SAUCE', 'CHEESE', 'TOPPING'],
                            example: 'BASE_DOUGH',
                          },
                        },
                      },
                    },
                    stock: { type: 'array', items: { $ref: '#/components/schemas/Stock' } },
                    sizes: { type: 'array', items: { $ref: '#/components/schemas/PizzaSize' } },
                    predefinedPizzas: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/PredefinedPizza' },
                    },
                    kitchenConfiguration: {
                      $ref: '#/components/schemas/SnapshotKitchenConfiguration',
                    },
                  },
                },
              },
            },
          },
          400: errorResponse(
            'Invalid query, or scenario without its own stock (SCENARIO_WITHOUT_STOCK)',
          ),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse(
            'Referenced entity or version not found (AI_SCENARIO_NOT_FOUND, FORECAST_NOT_FOUND, SUPPLIER_SCENARIO_NOT_FOUND, KITCHEN_CONFIGURATION_NOT_FOUND, RESOURCE_CONFIG_VERSION_NOT_FOUND, PREPARATION_RULE_VERSION_NOT_FOUND)',
          ),
        },
      },
    },
    '/ai-data/products/export': {
      get: {
        summary: 'Export the products needed for supplier planning as JSON (MANAGER only)',
        description:
          'Raw materials, purchased aggregates and directly sold stock-controlled products, with identifiers, names and the abstract stock unit. Produced aggregates are not exported. sellingPriceEur is optional and its absence never excludes a product.',
        tags: ['AI Scheduling'],
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    exportedAt: { type: 'string', format: 'date-time' },
                    products: {
                      type: 'array',
                      items: {
                        type: 'object',
                        required: ['id', 'name', 'kind', 'stockUnit'],
                        properties: {
                          id: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                          name: { type: 'string' },
                          kind: {
                            type: 'string',
                            enum: ['rawMaterial', 'purchasedAggregate', 'directSale'],
                          },
                          stockUnit: { type: 'string', example: 'abstract stock unit' },
                          sellable: { type: 'boolean' },
                          sellingPriceEur: { type: 'number', minimum: 0 },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    ...planningPaths,
    ...ordersPaths,
    ...preparationExecutionsPaths,
    ...executionHistoryPaths,
    ...preparationPlansPaths,
    ...planAmendmentsPaths,
    ...privacyPolicyPaths,
    '/kitchen-configurations': {
      get: {
        summary: 'List kitchen configurations (MANAGER)',
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/KitchenConfiguration' },
                },
              },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        summary: 'Create kitchen configuration (MANAGER)',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'content'],
                properties: { name: { type: 'string' }, content: { type: 'object' } },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/KitchenConfiguration' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/kitchen-configurations/active': {
      get: {
        summary: 'Get active kitchen configuration (MANAGER)',
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/KitchenConfiguration' } },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('No active configuration found'),
        },
      },
    },
    '/kitchen-configurations/{id}/activate': {
      patch: {
        summary: 'Activate a kitchen configuration atomically (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/KitchenConfiguration' } },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Configuration not found'),
        },
      },
    },
    '/kitchen-configurations/{id}/availability-changes': {
      post: {
        summary:
          'Record an authorized resource availability change or blocking interval (MANAGER only)',
        description:
          'Appends an immutable availability override or blocking interval (e.g., maintenance, employee absence, partial oven slot outage) to the kitchen configuration, preserving historical records for replanning and auditability (BCK13.4).',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['resourceId', 'available', 'reason'],
                properties: {
                  resourceId: { type: 'string', minLength: 1, example: 'oven-01' },
                  available: { type: 'boolean', example: false },
                  effectiveCapacity: {
                    type: 'integer',
                    minimum: 0,
                    nullable: true,
                    example: 2,
                    description:
                      'Optional partial slot capacity during the override window (0 to resource capacity). Defaults to 0 when available is false.',
                  },
                  reason: { type: 'string', minLength: 1, example: 'Scheduled oven maintenance' },
                  effectiveAt: { type: 'string', format: 'date-time', nullable: true },
                  startAt: { type: 'string', format: 'date-time', nullable: true },
                  endAt: { type: 'string', format: 'date-time', nullable: true },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Availability record appended',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/KitchenConfiguration' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Configuration not found'),
          409: errorResponse(
            'Concurrent availability update conflict (AVAILABILITY_UPDATE_CONFLICT)',
          ),
        },
      },
    },
    '/kitchen-configurations/validate': {
      post: {
        summary: 'Validate kitchen configuration (MANAGER only)',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['content'],
                properties: { content: { type: 'object' } },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { valid: { type: 'boolean' } } },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/kitchen-configurations/{id}': {
      get: {
        summary: 'Get kitchen configuration by ID (MANAGER)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/KitchenConfiguration' } },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Configuration not found'),
        },
      },
      patch: {
        summary: 'Update kitchen configuration (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                minProperties: 1,
                properties: { name: { type: 'string' }, content: { type: 'object' } },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/KitchenConfiguration' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Configuration not found'),
          409: errorResponse(
            'Concurrent kitchen configuration update conflict (KITCHEN_CONFIGURATION_UPDATE_CONFLICT)',
          ),
        },
      },
      delete: {
        summary: 'Delete kitchen configuration (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
        ],
        responses: {
          204: { description: 'Removed' },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Configuration not found'),
          409: errorResponse('Cannot delete the active kitchen configuration'),
        },
      },
    },
    '/assembly-line-configurations': {
      get: {
        summary: 'List assembly line configurations (MANAGER)',
        description: 'Library of line definitions, sorted by creation date, most recent first.',
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/AssemblyLineConfiguration' },
                },
              },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        summary: 'Create assembly line configuration (MANAGER only)',
        description:
          'Adds a line definition to the library. Lines have no active state: a kitchen configuration places one through content.assemblyLine. Unknown body properties are ignored. The content is validated against the assembly line schema and the domain rules (unique element ids, asset references must be absolute http(s) URLs or root-relative paths).',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AssemblyLineConfigurationInput' },
            },
          },
        },
        responses: {
          201: assemblyLineConfigurationResponse('Created'),
          400: errorResponse('Validation error or invalid content'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/assembly-line-configurations/validate': {
      post: {
        summary: 'Validate assembly line configuration content (MANAGER only)',
        description: 'Validates the content without saving it.',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['content'],
                properties: {
                  content: { $ref: '#/components/schemas/AssemblyLineConfigurationContent' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'The content is valid',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { valid: { type: 'boolean', example: true } },
                },
              },
            },
          },
          400: errorResponse('Invalid content. details lists each violation with its path'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
    },
    '/assembly-line-configurations/{id}': {
      get: {
        summary: 'Get assembly line configuration by ID (MANAGER)',
        security: [{ BearerAuth: [] }],
        parameters: [idParam],
        responses: {
          200: assemblyLineConfigurationResponse('Success'),
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Assembly line configuration not found'),
        },
      },
      patch: {
        summary: 'Update assembly line configuration (MANAGER only)',
        description:
          'Partial update of name and/or content. The content, when sent, is replaced as a whole and fully validated before being saved, so kitchen configurations that reference the line never receive an invalid definition.',
        security: [{ BearerAuth: [] }],
        parameters: [idParam],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                minProperties: 1,
                properties: {
                  name: { type: 'string', minLength: 1, example: 'Line A - Rev. 2' },
                  content: { $ref: '#/components/schemas/AssemblyLineConfigurationContent' },
                },
              },
            },
          },
        },
        responses: {
          200: assemblyLineConfigurationResponse('Success'),
          400: errorResponse('Validation error or invalid content'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Assembly line configuration not found'),
        },
      },
      delete: {
        summary: 'Delete assembly line configuration (MANAGER only)',
        description:
          'Physical removal. A line referenced by any kitchen configuration (content.assemblyLine.configurationId) cannot be deleted.',
        security: [{ BearerAuth: [] }],
        parameters: [idParam],
        responses: {
          204: { description: 'Removed' },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Assembly line configuration not found'),
          409: errorResponse('The line is referenced by one or more kitchen configurations'),
        },
      },
    },
    '/forecasts': {
      get: {
        summary: 'List daily forecasts (MANAGER only)',
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Forecast' } },
              },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden (only MANAGER)'),
        },
      },
      post: {
        summary: 'Create daily forecast (MANAGER only)',
        description:
          'Forecasts are immutable. Saving a name that already exists creates its next version (version is assigned by the back end), so earlier results keep their meaning. Rejects (400, details[].type): dateOutside, dateInvalid, periodInvalid, productUnknown, sizeRequired, sizeIncompatible, duplicate, noEntries. Omitted date/product/size entries mean zero consumption.',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/ForecastInput' } },
          },
        },
        responses: {
          201: {
            description: 'Created',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Forecast' } } },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          409: errorResponse('Version already exists (concurrent save): retry'),
        },
      },
    },
    '/forecasts/{id}': {
      get: {
        summary: 'Get a forecast (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [idParam],
        responses: {
          200: {
            description: 'Success',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Forecast' } } },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden (only MANAGER)'),
          404: errorResponse('Forecast not found'),
        },
      },
      put: {
        summary: 'Deactivate a forecast (MANAGER only): the "delete" of the SPA',
        description:
          'Only {"isActive": false} is accepted. Results already calculated keep the version they used.',
        security: [{ BearerAuth: [] }],
        parameters: [idParam],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['isActive'],
                properties: { isActive: { type: 'boolean', enum: [false] } },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Deactivated',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Forecast' } } },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          404: errorResponse('Forecast not found'),
        },
      },
    },
    '/supplier-scenarios': {
      get: {
        summary: 'List supplier scenarios (MANAGER only)',
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/SupplierScenario' } },
              },
            },
          },
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden (only MANAGER)'),
        },
      },
      post: {
        summary: 'Create supplier scenario (MANAGER only)',
        description:
          'Immutable and versioned like forecasts. Offers are always stored as simulated (manual or LLM-prepared). A supplier without name uses its id. Rejects (400, details[].type): productUnknown, productDuplicate, supplierIdDuplicate, offerSupplierUnknown, offerDuplicate, and missing or invalid priceEur, stockUnits (positive integer) or leadTimeDays. The previous scenario is kept untouched.',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/SupplierScenarioInput' } },
          },
        },
        responses: {
          201: {
            description: 'Created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SupplierScenario' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          409: errorResponse('Version already exists (concurrent save): retry'),
        },
      },
    },
    '/supplier-scenarios/validate': {
      post: {
        summary: 'Validate a supplier scenario without saving it (MANAGER only)',
        description:
          'Dry-run of POST /supplier-scenarios (WEB07 inspect before confirming): same Joi and business rules, nothing is stored. 200 returns the version the scenario would get if confirmed now.',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/SupplierScenarioInput' } },
          },
        },
        responses: {
          200: {
            description: 'Valid',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['valid', 'nextVersion'],
                  properties: {
                    valid: { type: 'boolean', enum: [true] },
                    nextVersion: { type: 'integer', minimum: 1 },
                  },
                },
              },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden (only MANAGER)'),
        },
      },
    },
    '/supplier-scenarios/{id}': {
      get: {
        summary: 'Get a supplier scenario (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [idParam],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SupplierScenario' } },
            },
          },
          400: errorResponse('Invalid ID'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden (only MANAGER)'),
          404: errorResponse('Supplier scenario not found'),
        },
      },
      put: {
        summary: 'Deactivate a supplier scenario (MANAGER only)',
        description: 'Only {"isActive": false} is accepted.',
        security: [{ BearerAuth: [] }],
        parameters: [idParam],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['isActive'],
                properties: { isActive: { type: 'boolean', enum: [false] } },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Deactivated',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SupplierScenario' } },
            },
          },
          400: errorResponse('Validation error'),
          401: errorResponse('Unauthorized'),
          404: errorResponse('Supplier scenario not found'),
        },
      },
    },
    '/shared-resources': {
      get: {
        summary: 'List shared resources (MANAGER, EMPLOYEE and CUSTOMER)',
        description:
          'Files in the shared folder (SHARED_DIR on the server). Every access is recorded in the security log.',
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/SharedResource' } },
              },
            },
          },
          401: errorResponse('Unauthorized'),
        },
      },
    },
    '/shared-resources/{name}': {
      get: {
        summary: 'Download a shared resource (MANAGER, EMPLOYEE and CUSTOMER)',
        security: [{ BearerAuth: [] }],
        parameters: [sharedResourceNameParam],
        responses: {
          200: {
            description: 'The file content',
            content: {
              'application/octet-stream': { schema: { type: 'string', format: 'binary' } },
            },
          },
          400: errorResponse('Invalid file name or file type'),
          401: errorResponse('Unauthorized'),
          404: errorResponse('Resource not found'),
        },
      },
      put: {
        summary: 'Create or replace a shared resource (MANAGER only)',
        description:
          'The request body is the raw file (Content-Type: application/octet-stream), up to 10 MB. Returns 201 when the file is new and 200 when an existing file was replaced.',
        security: [{ BearerAuth: [] }],
        parameters: [sharedResourceNameParam],
        requestBody: {
          required: true,
          content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
        },
        responses: {
          200: {
            description: 'Replaced',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SharedResource' } },
            },
          },
          201: {
            description: 'Created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SharedResource' } },
            },
          },
          400: errorResponse('Invalid file name, file type or empty body'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          413: errorResponse('File larger than 10 MB'),
        },
      },
      delete: {
        summary: 'Delete a shared resource (MANAGER only)',
        security: [{ BearerAuth: [] }],
        parameters: [sharedResourceNameParam],
        responses: {
          204: { description: 'Removed' },
          400: errorResponse('Invalid file name or file type'),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          404: errorResponse('Resource not found'),
        },
      },
    },
  },
  components: {
    securitySchemes: {
      BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      AdminUser: adminUserSchema,
      ...preparationExecutionsSchemas,
      ...executionHistorySchemas,
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              status: { type: 'integer', example: 400 },
              code: { type: 'string', example: 'BAD_REQUEST' },
              message: { type: 'string', example: 'Validation failed' },
              details: { type: 'array', items: { type: 'string' } },
            },
          },
        },
      },
      SessionUser: {
        type: 'object',
        required: ['id', 'email', 'status', 'roles', 'permissions', 'customerId'],
        properties: {
          id: { type: 'string' },
          email: { type: 'string', format: 'email' },
          status: { type: 'string', enum: ['active', 'inactive', 'disabled'] },
          roles: {
            type: 'array',
            items: { type: 'string', enum: ['MANAGER', 'EMPLOYEE', 'CUSTOMER'] },
          },
          permissions: { type: 'array', items: { type: 'string' } },
          customerId: { type: 'string', nullable: true },
        },
      },
      Address: {
        type: 'object',
        required: ['street', 'houseNumber', 'postalCode', 'city', 'district'],
        properties: {
          street: { type: 'string', maxLength: 100 },
          houseNumber: { type: 'string', maxLength: 10 },
          complement: { type: 'string', maxLength: 100 },
          postalCode: { type: 'string', pattern: '^\\d{4}-\\d{3}$', example: '4460-123' },
          city: {
            type: 'string',
            maxLength: 60,
            description: 'Letters; spaces, apostrophes, hyphens or dots between words.',
          },
          district: {
            type: 'string',
            maxLength: 40,
            description: 'Letters; spaces, apostrophes, hyphens or dots between words.',
          },
        },
      },
      Allergen: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65231abcd345678901234567' },
          name: { type: 'string', example: 'Gluten' },
          isActive: { type: 'boolean' },
        },
      },
      Customer: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65231abcd345678901234567' },
          name: { type: 'string' },
          email: { type: 'string', format: 'email' },
          phoneNumber: { type: 'string', example: '912345678' },
          address: { $ref: '#/components/schemas/Address' },
          dietaryRestrictions: { type: 'array', items: { type: 'string' } },
          isActive: { type: 'boolean' },
        },
      },
      PizzaSize: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '96427abcd2569873265480325' },
          name: { type: 'string', example: 'Medium' },
          isActive: { type: 'boolean' },
        },
      },
      ProductCategory: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65231abcd345678901234567' },
          name: { type: 'string', example: 'Beverages' },
          isActive: { type: 'boolean' },
        },
      },
      PizzaComponentType: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65231abcd345678901234567' },
          name: { type: 'string', example: 'Cheese' },
          assemblyOrder: { type: 'integer', example: 3 },
          minQuantity: { type: 'integer', example: 0 },
          maxQuantity: { type: 'integer', nullable: true, example: 1 },
          isActive: { type: 'boolean' },
          isSystem: {
            type: 'boolean',
            description: 'True for the default types, which cannot be changed or removed.',
          },
        },
      },
      ComponentSizeConfiguration: {
        type: 'object',
        properties: {
          productId: { type: 'string', example: '65231abcd345678901234567' },
          pizzaSizeId: { type: 'string', example: '65231abcd345678901234568' },
          price: { type: 'number', example: 1.5 },
          stockUnitsConsumed: { type: 'integer', nullable: true, example: 2 },
        },
      },
      Product: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65231abcd345678901234567' },
          name: { type: 'string', example: 'Pepperoni Pizza' },
          description: { type: 'string', example: 'Delicious classic pepperoni pizza' },
          price: { type: 'number', example: 12.5 },
          sellable: { type: 'boolean' },
          stockControlled: { type: 'boolean' },
          categoryId: { type: 'string', example: '65231abcd345678901234567' },
          pizzaComponentTypeId: { type: 'string', nullable: true, example: null },
          allergenIds: { type: 'array', items: { type: 'string' } },
          isActive: { type: 'boolean' },
          isPizzaComponent: { type: 'boolean' },
        },
      },
      CatalogueItem: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65231abcd345678901234567' },
          name: { type: 'string', example: 'Pizza Margherita' },
          description: { type: 'string', example: 'Classic tomato and mozzarella' },
          price: { type: 'number', example: 9.5 },
          category: {
            type: 'object',
            nullable: true,
            properties: {
              id: { type: 'string', example: '65231abcd345678901234567' },
              name: { type: 'string', example: 'Pizzas' },
            },
          },
          allergens: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', example: '65231abcd345678901234568' },
                name: { type: 'string', example: 'Dairy' },
              },
            },
          },
          availableSizes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                pizzaSizeId: { type: 'string', example: '65231abcd345678901234569' },
                price: { type: 'number', example: 12.0 },
              },
            },
          },
        },
      },
      Stock: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '76342abcd345678901234568' },
          productId: { type: 'string', example: '65231abcd345678901234567' },
          product: { $ref: '#/components/schemas/Product' },
          quantity: {
            type: 'integer',
            minimum: 0,
            example: 25,
            description: 'Non-negative integer representing the abstract stock units.',
          },
        },
      },
      PredefinedPizza: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65231abcd345678901234567' },
          productId: { type: 'string', example: '65231abcd345678901234567' },
          sizeIds: { type: 'array', items: { type: 'string' } },
          sizePrices: { $ref: '#/components/schemas/PredefinedPizzaSizePrices' },
          componentIds: { type: 'array', items: { type: 'string' } },
          isActive: { type: 'boolean' },
        },
      },
      PredefinedPizzaSizePrices: {
        type: 'array',
        description:
          'ADR-0062: menu price of the pizza per size (at most one per offered size). Orders and the order menu use it for predefined items; a size without an entry costs the sum of its component prices.',
        items: {
          type: 'object',
          required: ['pizzaSizeId', 'price'],
          properties: {
            pizzaSizeId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
            price: { type: 'number', minimum: 0, multipleOf: 0.01, example: 10.2 },
          },
        },
      },
      PredefinedPizzaDetails: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65231abcd345678901234567' },
          product: { $ref: '#/components/schemas/Product' },
          sizes: { type: 'array', items: { $ref: '#/components/schemas/PizzaSize' } },
          components: { type: 'array', items: { $ref: '#/components/schemas/PizzaComponentType' } },
          isActive: { type: 'boolean' },
        },
      },
      KitchenConfiguration: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65231abcd345678901234567' },
          name: { type: 'string', example: 'Standard Layout' },
          isActive: { type: 'boolean' },
          content: {
            type: 'object',
            description: 'JSON object defining the kitchen dimensions, walls and elements.',
            required: ['dimensions', 'elements', 'walls'],
            properties: {
              dimensions: {
                type: 'object',
                description:
                  'Kitchen size in metres: each value greater than 0; width and length at most 50, height at most 5.',
                required: ['width', 'length', 'height'],
                properties: {
                  width: {
                    type: 'number',
                    minimum: 0,
                    exclusiveMinimum: true,
                    maximum: 50,
                    example: 10,
                  },
                  length: {
                    type: 'number',
                    minimum: 0,
                    exclusiveMinimum: true,
                    maximum: 50,
                    example: 15,
                  },
                  height: {
                    type: 'number',
                    minimum: 0,
                    exclusiveMinimum: true,
                    maximum: 5,
                    example: 3,
                  },
                },
              },
              walls: {
                type: 'array',
                minItems: 1,
                description:
                  'Required. Kitchen walls (VIS04): straight segments seen from above (centre line from start to end), built in 3D with their thickness and height. Both ends on the kitchen floor or at most half the thickness outside it (so the inner face can follow the floor edge), at most as high as the kitchen, unique ids and textured material.',
                items: {
                  type: 'object',
                  required: ['id', 'start', 'end', 'thickness', 'height'],
                  additionalProperties: false,
                  properties: {
                    id: { type: 'string', example: 'wall-back' },
                    start: { $ref: '#/components/schemas/FloorPoint' },
                    end: { $ref: '#/components/schemas/FloorPoint' },
                    thickness: {
                      type: 'number',
                      minimum: 0,
                      exclusiveMinimum: true,
                      maximum: 1,
                      example: 0.2,
                    },
                    height: { type: 'number', minimum: 0, exclusiveMinimum: true, example: 3 },
                    material: { $ref: '#/components/schemas/Material' },
                  },
                },
              },
              floor: {
                type: 'object',
                description: 'Kitchen floor (VIS04).',
                additionalProperties: false,
                properties: { material: { $ref: '#/components/schemas/Material' } },
              },
              assemblyLine: { $ref: '#/components/schemas/KitchenAssemblyLinePlacement' },
              layoutVersion: {
                type: 'integer',
                minimum: 1,
                readOnly: true,
                description: 'Version of the layout; it grows when the layout changes (WEB10).',
              },
              layoutHistory: {
                type: 'array',
                readOnly: true,
                description: 'Immutable layout of every version (WEB10).',
                items: { $ref: '#/components/schemas/KitchenLayoutSnapshot' },
              },
              resourceConfigVersion: {
                type: 'integer',
                minimum: 1,
                readOnly: true,
                description:
                  'Monotonically increasing version of operationalResources and preparationDefinitions (BCK13).',
              },
              resourceConfigHistory: {
                type: 'array',
                readOnly: true,
                description:
                  'Immutable historical snapshots of operationalResources and preparationDefinitions (BCK13).',
                items: { $ref: '#/components/schemas/ResourceConfigSnapshot' },
              },
              operationalResources: {
                type: 'array',
                description:
                  'Operational resources linked to this kitchen configuration (BCK13): assembly employees and ovens with pizza slots (finishing employees are excluded).',
                items: { $ref: '#/components/schemas/OperationalResource' },
              },
              preparationDefinitions: {
                type: 'array',
                description:
                  'Preparation activity definitions and precedence constraints (BCK13.2).',
                items: { $ref: '#/components/schemas/PreparationDefinition' },
              },
              preparationRuleVersions: {
                type: 'array',
                description:
                  'Immutable versioned history of preparation and duration rules by pizza size (BCK13.3).',
                items: { $ref: '#/components/schemas/PreparationRuleVersion' },
              },
              resourceAvailabilityOverrides: {
                type: 'array',
                description:
                  'Immutable history of authorized resource availability changes and blocking intervals (BCK13.4).',
                items: { $ref: '#/components/schemas/ResourceAvailabilityOverride' },
              },
            },
          },
        },
      },
      FloorPoint: {
        type: 'object',
        description:
          'Point on the kitchen floor (metres, kitchen frame: origin at the floor centre).',
        required: ['x', 'z'],
        additionalProperties: false,
        properties: {
          x: { type: 'number', example: -5 },
          z: { type: 'number', example: -7.5 },
        },
      },
      KitchenAssemblyLinePlacement: {
        type: 'object',
        description:
          'Optional. Places an assembly line configuration in the kitchen (VIS03), as a back-end reference resolved by id (WEB06).',
        required: ['configurationId', 'position', 'rotation'],
        additionalProperties: false,
        properties: {
          configurationId: {
            type: 'string',
            pattern: '^[0-9a-fA-F]{24}$',
            example: '6650f1c2a9b3e4d5f6a7b8c9',
          },
          position: { $ref: '#/components/schemas/Vector3' },
          rotation: { $ref: '#/components/schemas/Vector3' },
        },
      },
      OperationalResource: {
        type: 'object',
        description:
          'Operational scheduling resource (BCK13). Finishing employees are excluded from this scheduling model.',
        required: ['id', 'type', 'capacity', 'availability', 'elementId'],
        additionalProperties: false,
        properties: {
          id: { type: 'string', minLength: 1, example: 'oven-01' },
          type: {
            type: 'string',
            enum: ['ASSEMBLY_EMPLOYEE', 'OVEN'],
            example: 'OVEN',
          },
          capacity: {
            type: 'integer',
            minimum: 1,
            description: '1 for ASSEMBLY_EMPLOYEE; number of pizza slots (>= 1) for OVEN.',
            example: 4,
          },
          availability: { type: 'boolean', example: true },
          elementId: {
            type: 'string',
            minLength: 1,
            description:
              'Mandatory mapping to an element id in content.elements or in the placed assembly line configuration.',
            example: 'oven-01',
          },
        },
      },
      PreparationDefinition: {
        type: 'object',
        required: ['id', 'name', 'stage', 'requiredResourceType'],
        properties: {
          id: { type: 'string', example: 'prep-dough' },
          name: { type: 'string', example: 'Dough Stretching' },
          stage: { type: 'string', enum: ['ASSEMBLY', 'COOKING'], example: 'ASSEMBLY' },
          requiredResourceType: {
            type: 'string',
            enum: ['ASSEMBLY_EMPLOYEE', 'OVEN'],
            example: 'ASSEMBLY_EMPLOYEE',
          },
          resourceIds: {
            type: 'array',
            items: { type: 'string' },
            example: ['emp-1'],
          },
          componentTypeIds: {
            type: 'array',
            items: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          },
          dependsOn: {
            type: 'array',
            items: { type: 'string' },
            example: [],
          },
        },
      },
      KitchenLayoutSnapshot: {
        type: 'object',
        description: 'Layout of a kitchen in one of its versions (WEB10).',
        required: ['version', 'recordedAt', 'dimensions', 'elements'],
        properties: {
          version: { type: 'integer', minimum: 1, example: 1 },
          recordedAt: { type: 'string', format: 'date-time' },
          dimensions: { type: 'object' },
          walls: { type: 'array', items: { type: 'object' } },
          floor: { type: 'object' },
          elements: { type: 'array', items: { type: 'object' } },
          assemblyLine: { $ref: '#/components/schemas/KitchenAssemblyLinePlacement' },
        },
      },
      ResourceConfigSnapshot: {
        type: 'object',
        required: ['version', 'recordedAt', 'operationalResources', 'preparationDefinitions'],
        additionalProperties: false,
        properties: {
          version: { type: 'integer', minimum: 1, example: 1 },
          recordedAt: { type: 'string', format: 'date-time' },
          operationalResources: {
            type: 'array',
            items: { $ref: '#/components/schemas/OperationalResource' },
          },
          preparationDefinitions: {
            type: 'array',
            items: { $ref: '#/components/schemas/PreparationDefinition' },
          },
        },
      },
      SizePreparationRule: {
        type: 'object',
        required: ['pizzaSizeId', 'assemblyRule', 'cookingRule'],
        properties: {
          pizzaSizeId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
          assemblyRule: {
            type: 'object',
            required: [
              'doughBaseSeconds',
              'doughPerUnitSeconds',
              'sauceBaseSeconds',
              'saucePerDoughUnitSeconds',
              'perToppingOrCheeseEntrySeconds',
            ],
            properties: {
              doughBaseSeconds: { type: 'integer', minimum: 0, example: 20 },
              doughPerUnitSeconds: { type: 'integer', minimum: 0, example: 5 },
              sauceBaseSeconds: { type: 'integer', minimum: 0, example: 10 },
              saucePerDoughUnitSeconds: { type: 'integer', minimum: 0, example: 3 },
              perToppingOrCheeseEntrySeconds: { type: 'integer', minimum: 0, example: 3 },
            },
          },
          cookingRule: {
            type: 'object',
            description:
              'AI07: cooking = baseDurationSeconds + perDoughUnitSeconds * (doughUnits - 1) + perToppingEntrySeconds * toppingEntries.',
            required: ['baseDurationSeconds', 'perDoughUnitSeconds', 'perToppingEntrySeconds'],
            properties: {
              baseDurationSeconds: {
                type: 'integer',
                minimum: 0,
                example: 60,
                description: 'Cooking time with one dough unit and no topping entries.',
              },
              perDoughUnitSeconds: {
                type: 'integer',
                minimum: 0,
                example: 10,
                description: 'Seconds per additional dough unit above one.',
              },
              perToppingEntrySeconds: {
                type: 'integer',
                minimum: 0,
                example: 5,
                description: 'Seconds per topping BOM entry (sauce and cheese add nothing).',
              },
            },
          },
        },
      },
      PreparationRuleVersion: {
        type: 'object',
        required: ['version', 'effectiveFrom', 'sizeRules'],
        additionalProperties: false,
        properties: {
          version: { type: 'integer', minimum: 1, example: 1 },
          effectiveFrom: { type: 'string', format: 'date-time' },
          notes: { type: 'string', example: 'Initial spring menu timing rules' },
          sizeRules: {
            type: 'array',
            minItems: 1,
            items: { $ref: '#/components/schemas/SizePreparationRule' },
          },
        },
      },
      ResourceAvailabilityOverride: {
        type: 'object',
        required: ['id', 'resourceId', 'available', 'reason'],
        additionalProperties: false,
        properties: {
          id: { type: 'string', minLength: 1, example: 'avail-9f2c1b0a' },
          resourceId: { type: 'string', minLength: 1, example: 'oven-01' },
          available: { type: 'boolean', example: false },
          effectiveCapacity: {
            type: 'integer',
            minimum: 0,
            nullable: true,
            example: 2,
          },
          reason: { type: 'string', minLength: 1, example: 'Oven maintenance' },
          effectiveAt: { type: 'string', format: 'date-time', nullable: true },
          startAt: { type: 'string', format: 'date-time', nullable: true },
          endAt: { type: 'string', format: 'date-time', nullable: true },
          recordedBy: { type: 'string', nullable: true },
          recordedAt: { type: 'string', format: 'date-time', nullable: true },
          correlationId: { type: 'string', nullable: true },
        },
      },
      SnapshotKitchenConfiguration: {
        type: 'object',
        nullable: true,
        description:
          'Kitchen operational resources, preparation definitions, versioned size/BOM/assembly/cooking rules, and availability constraints exposed to the AI scheduling service (BCK13.5).',
        properties: {
          id: { type: 'string', example: '65231abcd345678901234567' },
          name: { type: 'string', example: 'Main Kitchen' },
          resourceConfigVersion: { type: 'integer', minimum: 1, example: 1 },
          operationalResources: {
            type: 'array',
            items: { $ref: '#/components/schemas/OperationalResource' },
          },
          preparationDefinitions: {
            type: 'array',
            items: { $ref: '#/components/schemas/PreparationDefinition' },
          },
          activeRuleVersion: {
            allOf: [{ $ref: '#/components/schemas/PreparationRuleVersion' }],
            nullable: true,
          },
          preparationRuleVersions: {
            type: 'array',
            items: { $ref: '#/components/schemas/PreparationRuleVersion' },
          },
          resourceAvailabilityOverrides: {
            type: 'array',
            items: { $ref: '#/components/schemas/ResourceAvailabilityOverride' },
          },
        },
      },
      Vector3: {
        type: 'object',
        required: ['x', 'y', 'z'],
        properties: {
          x: { type: 'number', example: 0 },
          y: { type: 'number', example: 0 },
          z: { type: 'number', example: 0 },
        },
      },
      PositiveVector3: {
        type: 'object',
        required: ['x', 'y', 'z'],
        properties: {
          x: { type: 'number', minimum: 0, exclusiveMinimum: true, example: 1 },
          y: { type: 'number', minimum: 0, exclusiveMinimum: true, example: 1 },
          z: { type: 'number', minimum: 0, exclusiveMinimum: true, example: 1 },
        },
      },
      AssemblyLineElement: {
        type: 'object',
        required: ['id', 'type', 'position', 'rotation', 'scale'],
        properties: {
          id: {
            type: 'string',
            minLength: 1,
            description: 'Unique within the configuration.',
            example: 'arm-01',
          },
          type: {
            type: 'string',
            description:
              'VIS03 components: counter, receiving-platform, crust-dispenser (overhead crust supply), conveyor-belt, robotic-arm, wood-fired-oven. The generic types are kept for compatibility.',
            enum: [
              'counter',
              'receiving-platform',
              'crust-dispenser',
              'conveyor-belt',
              'robotic-arm',
              'wood-fired-oven',
              'equipment',
              'assembly-line',
              'decoration',
              'tool',
            ],
            example: 'robotic-arm',
          },
          model: {
            type: 'string',
            description:
              'Optional (kitchen decoration/tool elements). Procedural kitchen furniture built at the size given by scale (metres), standing on y = 0 with its front towards +z.',
            enum: ['work-table', 'fridge', 'shelves', 'cabinet', 'ingredient-bins', 'dough-trays'],
            example: 'fridge',
          },
          modelReference: {
            type: 'string',
            format: 'uri-reference',
            description:
              'Optional imported 3D model: absolute http(s) URL or root-relative path (ADR-0026). Protocol-relative (//) and other schemes are rejected. When absent, the element is created procedurally from its type (VIS03).',
            example: '/assets/models/conveyor.gltf',
          },
          position: { $ref: '#/components/schemas/Vector3' },
          rotation: { $ref: '#/components/schemas/Vector3' },
          scale: { $ref: '#/components/schemas/PositiveVector3' },
          material: { $ref: '#/components/schemas/Material' },
        },
      },
      Material: {
        type: 'object',
        description:
          'Textures and material properties of a 3D object (VIS04). Texture maps are absolute http(s) URLs or root-relative paths (ADR-0026). A textured material needs a colorMap and at least one of roughnessMap, bumpMap or normalMap.',
        additionalProperties: false,
        properties: {
          color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', example: '#c0c0c0' },
          colorMap: {
            type: 'string',
            format: 'uri-reference',
            example: '/textures/red_brick/diffuse.jpg',
          },
          roughnessMap: {
            type: 'string',
            format: 'uri-reference',
            example: '/textures/red_brick/rough.jpg',
          },
          bumpMap: { type: 'string', format: 'uri-reference' },
          normalMap: {
            type: 'string',
            format: 'uri-reference',
            example: '/textures/red_brick/normal.jpg',
          },
          roughness: { type: 'number', minimum: 0, maximum: 1, example: 0.8 },
          metalness: { type: 'number', minimum: 0, maximum: 1, example: 0 },
          repeat: {
            type: 'object',
            description: 'How many times the textures repeat across the surface.',
            required: ['x', 'y'],
            additionalProperties: false,
            properties: {
              x: { type: 'number', minimum: 0, exclusiveMinimum: true, example: 2 },
              y: { type: 'number', minimum: 0, exclusiveMinimum: true, example: 1 },
            },
          },
        },
      },
      AssemblyLineConfigurationContent: {
        type: 'object',
        description:
          'Line definition in its own local coordinate system (origin at the line origin). dimensions is the footprint of the line; element transforms are relative to the line origin.',
        required: ['dimensions', 'elements'],
        properties: {
          dimensions: {
            type: 'object',
            required: ['width', 'length', 'height'],
            properties: {
              width: { type: 'number', minimum: 0, exclusiveMinimum: true, example: 12 },
              length: { type: 'number', minimum: 0, exclusiveMinimum: true, example: 30 },
              height: { type: 'number', minimum: 0, exclusiveMinimum: true, example: 4 },
            },
          },
          elements: { type: 'array', items: { $ref: '#/components/schemas/AssemblyLineElement' } },
          layoutVersion: {
            type: 'integer',
            minimum: 1,
            readOnly: true,
            description: 'Version of the layout; it grows when the layout changes (WEB10).',
          },
          layoutHistory: {
            type: 'array',
            readOnly: true,
            description: 'Immutable layout of every version (WEB10).',
            items: { $ref: '#/components/schemas/AssemblyLineLayoutSnapshot' },
          },
        },
      },
      AssemblyLineLayoutSnapshot: {
        type: 'object',
        description: 'Layout of an assembly line in one of its versions (WEB10).',
        required: ['version', 'recordedAt', 'dimensions', 'elements'],
        properties: {
          version: { type: 'integer', minimum: 1, example: 1 },
          recordedAt: { type: 'string', format: 'date-time' },
          dimensions: { type: 'object' },
          elements: { type: 'array', items: { type: 'object' } },
        },
      },
      AssemblyLineConfigurationInput: {
        type: 'object',
        required: ['name', 'content'],
        properties: {
          name: { type: 'string', minLength: 1, example: 'Line A' },
          content: { $ref: '#/components/schemas/AssemblyLineConfigurationContent' },
        },
      },
      AssemblyLineConfiguration: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65231abcd345678901234567' },
          name: { type: 'string', example: 'Line A' },
          content: { $ref: '#/components/schemas/AssemblyLineConfigurationContent' },
        },
      },
      VersionInfo: {
        type: 'object',
        required: ['sha', 'shortSha'],
        properties: {
          sha: { type: 'string', example: 'd455e69a1b2c3d4e5f60718293a4b5c6d7e8f901' },
          shortSha: { type: 'string', example: 'd455e69' },
          branch: { type: 'string', example: 'main' },
          commitDate: { type: 'string', format: 'date-time' },
          deployedAt: { type: 'string', format: 'date-time' },
        },
      },
      ForecastInput: {
        type: 'object',
        required: ['name', 'startDate', 'endDate', 'entries'],
        properties: {
          name: { type: 'string' },
          startDate: { type: 'string', format: 'date' },
          endDate: { type: 'string', format: 'date' },
          entries: {
            type: 'array',
            items: {
              type: 'object',
              required: ['date', 'productId', 'quantity'],
              properties: {
                date: { type: 'string', format: 'date' },
                productId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                sizeId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$', nullable: true },
                quantity: { type: 'integer', minimum: 0 },
              },
            },
          },
        },
      },
      Forecast: {
        allOf: [
          { $ref: '#/components/schemas/ForecastInput' },
          {
            type: 'object',
            properties: {
              id: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
              version: { type: 'integer', minimum: 1, readOnly: true },
              isActive: { type: 'boolean' },
            },
          },
        ],
      },
      SupplierScenarioInput: {
        type: 'object',
        required: ['name', 'suppliers', 'products'],
        properties: {
          name: { type: 'string' },
          suppliers: {
            type: 'array',
            items: {
              type: 'object',
              required: ['id'],
              properties: { id: { type: 'string' }, name: { type: 'string' } },
            },
          },
          products: {
            type: 'array',
            items: {
              type: 'object',
              required: ['productId', 'offers'],
              properties: {
                productId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
                offers: {
                  type: 'array',
                  items: {
                    type: 'object',
                    required: ['supplierId', 'priceEur', 'stockUnits', 'leadTimeDays'],
                    properties: {
                      supplierId: { type: 'string' },
                      priceEur: { type: 'number', minimum: 0 },
                      stockUnits: { type: 'integer', minimum: 1 },
                      leadTimeDays: { type: 'integer', minimum: 0 },
                      supplyLimit: { type: 'integer', minimum: 0 },
                    },
                  },
                },
              },
            },
          },
        },
      },
      SupplierScenario: {
        allOf: [
          { $ref: '#/components/schemas/SupplierScenarioInput' },
          {
            type: 'object',
            properties: {
              id: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
              version: { type: 'integer', minimum: 1, readOnly: true },
              simulated: {
                type: 'boolean',
                readOnly: true,
                description: 'Always true: offers are manual or LLM-prepared.',
              },
              isActive: { type: 'boolean' },
            },
          },
        ],
      },
      SharedResource: {
        type: 'object',
        properties: {
          name: { type: 'string', example: 'operations-manual.pdf' },
          size: { type: 'integer', description: 'Size in bytes.', example: 48213 },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
};

const HTTP_METHODS = new Set(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace']);

/** Marks every operation as deprecated (Swagger UI shows them struck through). */
const deprecateOperations = (paths) =>
  Object.fromEntries(
    Object.entries(paths).map(([path, item]) => [
      path,
      Object.fromEntries(
        Object.entries(item).map(([key, value]) =>
          HTTP_METHODS.has(key) ? [key, { ...value, deprecated: true }] : [key, value],
        ),
      ),
    ]),
  );

/**
 * Builds the OpenAPI document of one API version.
 *
 * @param {string} [version=CURRENT_API_VERSION] - API version key (e.g. 'v2').
 * @returns {Object} OpenAPI 3.0.3 document.
 * @throws {Error} If the version is not supported.
 */
export function buildOpenApiSpec(version = CURRENT_API_VERSION) {
  const info = API_VERSIONS[version];
  if (!info) throw new Error(`Unsupported API version: ${version}`);

  const deprecated = info.status === 'deprecated';
  const description = deprecated
    ? `**Deprecated.** Use ${apiPrefix(info.successor)} instead. Application version ${pkg.version}.`
    : `Current API version. Application version ${pkg.version}.`;

  return {
    openapi: baseSpec.openapi,
    info: { title: `LaPrizza API (${version})`, version: info.specVersion, description },
    servers: [{ url: apiPrefix(version) }],
    paths: deprecated ? deprecateOperations(baseSpec.paths) : baseSpec.paths,
    components: baseSpec.components,
  };
}

/** OpenAPI document of every supported version, keyed by version. */
export const openApiSpecs = Object.freeze(
  Object.fromEntries(SUPPORTED_API_VERSIONS.map((version) => [version, buildOpenApiSpec(version)])),
);

/** OpenAPI document of the current version. */
export const openApiSpec = openApiSpecs[CURRENT_API_VERSION];
