import { pathToFileURL } from 'node:url';
import { connectDB } from './infrastructure/database.js';
import { errorHandler } from './api/middleware/error-handler.js';
import {
  seedInitialAccount,
  seedInitialPizzaComponentTypes,
  seedInitialKitchenConfigurations,
  seedInitialPrivacyPolicy,
} from './infrastructure/seeder.js';
import { dummyPostalCodeValidator } from './infrastructure/external/postal-code.validator.js';
import { openApiSpecs } from './api/openapi.js';
import { API_PREFIX, SUPPORTED_API_VERSIONS, apiPrefix } from './api/api-versions.js';
import { apiDeprecation } from './api/middleware/api-deprecation.js';
import { createAuthModule } from './api/auth/auth.module.js';
import { passwordHasher } from './infrastructure/security/password-hasher.js';
import { createMongooseHealthProbe } from './infrastructure/system/database-health.probe.js';
import { loadVersionInfo } from './infrastructure/system/version-file.reader.js';
import { noStore } from './api/middleware/no-store.js';
import { createRateLimiter, passThrough } from './api/middleware/rate-limit.js';
import { loadOidcConfig } from './infrastructure/oidc/oidc.config.js';

import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { createRequestLogger } from './api/middleware/request-logger.js';
import swaggerUi from 'swagger-ui-express';
import pkg from '../package.json' with { type: 'json' };

import authRouterFactory from './api/auth/auth.routes.js';
import usersRouterFactory from './api/users/users.routes.js';
import productsRouterFactory from './api/products/products.routes.js';
import allergenRouterFactory from './api/allergen/allergen.routes.js';
import customersRouterFactory from './api/customers/customers.routes.js';
import pizzaComponentTypesRouterFactory from './api/pizza-component-type/pizza-component-type.routes.js';
import sizesRouterFactory from './api/pizza-size/pizza-size.routes.js';
import predefinedPizzaRouterFactory from './api/predefined-pizza/predefined-pizza.routes.js';
import productCategoriesRouterFactory from './api/product-categories/product-categories.routes.js';
import stockRouterFactory from './api/stock/stock.routes.js';
import componentSizeConfigurationRouterFactory from './api/component-size-configuration/component-size-configuration.routes.js';
import productCatalogueRouterFactory from './api/product-catalogue/product-catalogue.route.js';
import aiDataRouterFactory, {
  createDefaultAiDataRepository,
} from './api/ai-data/ai-data.routes.js';
import { toSnapshotKitchenConfiguration } from './application/ai-data/ai-data.service.js';
import kitchenConfigurationRouterFactory from './api/kitchen-configuration/kitchen-configuration.routes.js';
import assemblyLineConfigurationRouterFactory from './api/assembly-line-configuration/assembly-line-configuration.routes.js';
import systemRouterFactory from './api/system/system.routes.js';
import forecastRouterFactory from './api/forecast/forecast.routes.js';
import supplierScenarioRouterFactory from './api/supplier-scenario/supplier-scenario.routes.js';
import sharedResourcesRouterFactory from './api/shared-resources/shared-resources.routes.js';
import privacyPolicyRouterFactory from './api/privacy-policy/privacy-policy.routes.js';
import planningRouterFactory, {
  createDefaultSchedulePlanningService,
} from './api/planning/planning.routes.js';
import preparationExecutionsRouterFactory from './api/preparation-executions/preparation-executions.routes.js';
import executionHistoryRouterFactory from './api/preparation-executions/execution-history.routes.js';
import ordersRouterFactory, { pizzaQueueRouterFactory } from './api/orders/orders.routes.js';
import preparationPlansRouterFactory from './api/preparation-plans/preparation-plans.routes.js';
import planAmendmentsRouterFactory from './api/plan-amendments/plan-amendments.routes.js';
import { toPlanningKitchen } from './application/planning/planning-kitchen.js';
import { createMissingWorkService } from './application/plan-amendment/missing-work.service.js';
import { createPlanAmendmentService } from './application/plan-amendment/plan-amendment.service.js';
import { createPizzaQueueService } from './application/orders/pizza-queue.service.js';
import * as defaultPizzaComponentTypeRepository from './infrastructure/pizza-component-type/pizza-component-type.repository.js';
import { createPreparationExecutionService } from './application/preparation-execution/preparation-execution.service.js';
import { createListExecutions } from './application/preparation-execution/execution-port.js';
import { createActivityProgressService } from './application/preparation-execution/activity-progress.service.js';
import { createExecutionHistoryService } from './application/preparation-execution/execution-history.service.js';
import { createActivationChecks } from './application/preparation-plan/activation-checks.js';
import { createPlanningAlertNotifier } from './application/preparation-plan/planning-alert-notifier.service.js';
import { createPlanningAlertService } from './application/preparation-plan/planning-alert.service.js';
import { createPreparationPlanService } from './application/preparation-plan/preparation-plan.service.js';
import { createAutomaticGenerationService } from './application/preparation-plan/automatic-generation.service.js';
import { createAvailabilityReplanService } from './application/preparation-plan/availability-replan.service.js';
import { createSpecialPizzaSimulationService } from './application/preparation-plan/special-pizza-simulation.service.js';
import { createPlanGenerationService } from './application/preparation-plan/plan-generation.service.js';
import {
  DEFAULT_ALERT_MAX_WAIT_SECONDS,
  DEFAULT_ALERT_MIN_ORDERS,
} from './domain/preparation-plan/planning-alert.domain.js';
import { DEFAULT_START_TOLERANCE_MINUTES } from './domain/preparation-execution/preparation-execution.domain.js';
import { GenerationMode } from './domain/preparation-plan/preparation-plan.domain.js';
import { createEmailService } from './infrastructure/email/email.service.js';
import * as defaultOrderRepository from './infrastructure/orders/order.repository.js';
import { listActiveManagerEmails } from './infrastructure/users/users.repository.js';

const toInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
const toList = (value) =>
  String(value)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/** Minutes to seconds. An invalid value stops the start-up instead of using the default. */
function startToleranceSeconds(value) {
  const minutes = value?.trim() ? Number(value) : DEFAULT_START_TOLERANCE_MINUTES;
  if (!Number.isFinite(minutes) || minutes < 0) {
    throw new Error(
      'Fatal: PREPARATION_START_TOLERANCE_MINUTES must be zero or a positive number.',
    );
  }
  return minutes * 60;
}

function parseTrustProxy(value) {
  if (value === undefined || value === '' || value === 'false') return false;
  if (value === 'true') return true;
  return /^\d+$/.test(value) ? Number(value) : value;
}

/**
 * Reads the runtime configuration from environment variables.
 * See .env.example for the supported variables.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env] - The environment variables object.
 * @returns {{nodeEnv: string, port: number, host: string | undefined, corsOrigins: string[], mongoUri: string}} The parsed configuration object.
 * @throws {Error} If the JWT_SECRET is missing from the environment variables.
 */
export function loadConfig(env = process.env) {
  if (!env.JWT_SECRET) throw new Error('Fatal: JWT_SECRET is missing from environment variables.');

  const nodeEnv = env.NODE_ENV ?? 'development';
  const sameSite = (env.REFRESH_COOKIE_SAMESITE ?? 'strict').toLowerCase();
  const secureCookie = (env.REFRESH_COOKIE_SECURE ?? 'true') !== 'false';
  if (sameSite === 'none' && !secureCookie) {
    throw new Error('Fatal: REFRESH_COOKIE_SAMESITE=none requires REFRESH_COOKIE_SECURE=true.');
  }
  const appBaseUrl = (env.APP_BASE_URL ?? 'http://localhost:4200').replace(/\/+$/, '');

  return {
    nodeEnv,
    port: Number(env.PORT ?? 3000),
    host: env.HOST || undefined,
    corsOrigins: toList(env.CORS_ORIGIN ?? 'http://localhost:4200'),
    mongoUri: env.MONGODB_URI,
    jwtSecret: env.JWT_SECRET,
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    rateLimit: {
      enabled: (env.RATE_LIMIT_ENABLED ?? String(nodeEnv !== 'test')) === 'true',
      authWindowMs: toInt(env.AUTH_RATE_LIMIT_WINDOW_MINUTES, 15) * 60_000,
      authMax: toInt(env.AUTH_RATE_LIMIT_MAX, 10),
      forgotWindowMs: toInt(env.FORGOT_RATE_LIMIT_WINDOW_MINUTES, 60) * 60_000,
      forgotMax: toInt(env.FORGOT_RATE_LIMIT_MAX, 3),
      publicWindowMs: toInt(env.PUBLIC_RATE_LIMIT_WINDOW_MINUTES, 1) * 60_000,
      publicMax: toInt(env.PUBLIC_RATE_LIMIT_MAX, 120),
    },
    cookie: {
      name: env.REFRESH_COOKIE_NAME ?? 'lp_rt',
      secure: secureCookie,
      sameSite,
      path: `${API_PREFIX}/auth`,
    },
    auth: {
      accessTokenTtlSeconds: toInt(env.ACCESS_TOKEN_TTL_MINUTES, 60) * 60,
      refreshTokenTtlMs: toInt(env.REFRESH_TOKEN_TTL_DAYS, 7) * 86_400_000,
      // AA04: a session not used for this long ends (0 = only the absolute expiry).
      sessionIdleTimeoutMs: toInt(env.SESSION_IDLE_TIMEOUT_MINUTES, 30) * 60_000,
      lockoutThreshold: toInt(env.LOGIN_LOCKOUT_THRESHOLD, 3),
      lockoutStepsMs: toList(env.LOGIN_LOCKOUT_STEPS_SECONDS ?? '60,300,1800').map(
        (s) => toInt(s, 60) * 1000,
      ),
      unknownAccountThrottleRetentionMs: toInt(env.LOGIN_THROTTLE_RETENTION_HOURS, 24) * 3_600_000,
      passwordResetTtlMs: toInt(env.PASSWORD_RESET_TTL_MINUTES, 30) * 60_000,
      passwordResetUrl: `${appBaseUrl}/reset-password`,
    },
    invitations: {
      ttlMs: Math.max(1, toInt(env.INVITATION_TTL_HOURS, 72)) * 3_600_000,
      activationUrl: `${appBaseUrl}/activate`,
    },
    aiService: {
      url: env.AI_SERVICE_URL ?? 'http://127.0.0.1:5000',
      apiKey: env.AI_SERVICE_KEY || undefined,
      timeoutMs: toInt(env.AI_SERVICE_TIMEOUT_SECONDS, 15) * 1000,
    },
    preparations: {
      // BCK16: accepted deviation from the planned start.
      startToleranceSeconds: startToleranceSeconds(env.PREPARATION_START_TOLERANCE_MINUTES),
    },
    planningAlert: {
      minOrders: DEFAULT_ALERT_MIN_ORDERS,
      maxWaitSeconds: DEFAULT_ALERT_MAX_WAIT_SECONDS,
    },
    mail: {
      host: env.SMTP_HOST ?? 'localhost',
      port: toInt(env.SMTP_PORT, 1025),
      secure: env.SMTP_SECURE === 'true',
      user: env.SMTP_USER || undefined,
      pass: env.SMTP_PASSWORD || undefined,
      from: env.MAIL_FROM ?? 'LaPrizza <no-reply@laprizza.local>',
    },
    external: loadOidcConfig(env, { apiPrefix: API_PREFIX }),
    orders: {
      // BCK12/AA08: signs the guest order tokens (defaults to the JWT secret).
      guestTokenSecret: env.ORDER_TOKEN_SECRET || env.JWT_SECRET,
    },
  };
}

/**
 * Middleware to handle requests to non-existent routes.
 * Creates a 404 error and passes it to the next error handler.
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} _res - The Express response object (unused).
 * @param {import('express').NextFunction} next - The Express next middleware function.
 */
function notFoundHandler(req, _res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.path}`);
  error.status = 404;
  error.expose = true;
  next(error);
}

/**
 * Bootstraps the Express application, configures middleware, and registers all API routes.
 * @param {Object} [config=loadConfig()] - The application configuration object.
 * @param {Object} [repos={}] - The repository dependencies to inject into the routes.
 * @param {Object} [repos.usersRepository] - The users repository instance (optional).
 * @param {Object} [repos.customersRepository] - The customers repository instance (optional).
 * @param {Object} [repos.sizeRepository] - The pizza size repository instance (optional).
 * @param {Object} [repos.productCategoriesRepository] - The product categories repository instance (optional).
 * @param {Object} [repos.productsRepository] - The products repository instance (optional).
 * @param {Object} [repos.allergenRepository] - The allergens repository instance (optional).
 * @param {Object} [repos.pizzaComponentTypesRepository] - The pizza component types repository instance (optional).
 * @param {Object} [repos.postalCodeValidator] - The postal code validator instance (optional).
 * @returns {import('express').Application} The configured Express application instance.
 */
export function createApp(config = loadConfig(), repos = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  if (config.nodeEnv !== 'test') {
    app.use(createRequestLogger(config.nodeEnv));
  }
  app.use(cors({ origin: config.corsOrigins, credentials: true, exposedHeaders: ['Retry-After'] }));
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api', noStore);

  const auth = createAuthModule(config, repos);
  app.locals.authenticate = auth.authenticate; // used by requirePermission/requireAuthenticated
  app.locals.securityLogger = auth.securityLogger;

  const api = express.Router();

  api.use(
    systemRouterFactory({
      databaseHealthProbe: repos.databaseHealthProbe ?? createMongooseHealthProbe(),
      appVersion: pkg.version,
      versionInfo: repos.versionInfo ?? loadVersionInfo(),
    }),
  );

  const publicLimiter = config.rateLimit.enabled
    ? createRateLimiter({
        name: 'public',
        windowMs: config.rateLimit.publicWindowMs,
        limit: config.rateLimit.publicMax,
        securityLogger: auth.securityLogger,
        skip: (req) => Boolean(req.headers.authorization),
      })
    : passThrough;
  // Only the public catalogue is open to Guests (allergen management is MANAGER only).
  api.use('/catalogue', publicLimiter);
  // BCK12: Guests also quote and submit orders.
  api.use('/orders', publicLimiter);
  // GDP04: the Privacy Policy is public.
  api.use('/privacy-policy', publicLimiter);

  api.use('/auth', authRouterFactory(auth));
  api.use('/users', usersRouterFactory({ usersService: auth.usersService }));
  api.use(
    '/products/:productId/size-configurations',
    componentSizeConfigurationRouterFactory({
      productsRepository: repos.productsRepository,
      sizeRepository: repos.sizeRepository,
    }),
  );
  const isTesting = Object.keys(repos).length > 0;
  api.use(
    '/products',
    productsRouterFactory(
      isTesting
        ? {
            productsRepository: repos.productsRepository,
            categoriesRepository: repos.productCategoriesRepository || repos.categoriesRepository,
            allergensRepository: repos.allergenRepository || repos.allergensRepository,
            pizzaComponentTypesRepository:
              repos.pizzaComponentTypesRepository || repos.pizzaComponentTypeRepository,
            stockRepository: repos.stockRepository,
            predefinedPizzaRepository: repos.predefinedPizzaRepository,
          }
        : undefined,
    ),
  );
  api.use(
    '/stock',
    stockRouterFactory(
      isTesting
        ? {
            stockRepository: repos.stockRepository,
            productsRepository: repos.productsRepository,
          }
        : undefined,
    ),
  );
  api.use('/allergens', allergenRouterFactory(repos.allergenRepository));
  api.use(
    '/pizza-component-type',
    pizzaComponentTypesRouterFactory(repos.pizzaComponentTypesRepository, repos.productsRepository),
  );
  api.use('/pizza-size', sizesRouterFactory(repos.sizeRepository, repos.productsRepository));
  api.use(
    '/predefined-pizzas',
    predefinedPizzaRouterFactory(
      isTesting
        ? {
            predefinedPizzaRepository: repos.predefinedPizzaRepository,
            productsRepository: repos.productsRepository,
          }
        : undefined,
    ),
  );
  api.use(
    '/product-categories',
    productCategoriesRouterFactory(repos.productCategoriesRepository, repos.productsRepository),
  );
  api.use(
    '/customers',
    customersRouterFactory(
      repos.customersRepository,
      repos.postalCodeValidator ?? dummyPostalCodeValidator,
      repos.usersRepository,
    ),
  );
  api.use(
    '/catalogue',
    productCatalogueRouterFactory(
      isTesting ? { productsRepository: repos.productsRepository } : undefined,
    ),
  );
  api.use(
    '/ai-data',
    aiDataRouterFactory(isTesting ? { aiDataRepository: repos.aiDataRepository } : undefined),
  );
  api.use(
    '/kitchen-configurations',
    kitchenConfigurationRouterFactory(
      repos.kitchenConfigurationRepository || repos.kitchenRepository,
      repos.assemblyLineConfigurationRepository || repos.assemblyLineRepository,
      repos.pizzaComponentTypesRepository || repos.pizzaComponentTypeRepository,
      repos.sizeRepository || repos.pizzaSizesRepository || repos.pizzaSizeRepository,
      (params) => app.locals.availabilityReplanService?.onAvailabilityChanged(params),
    ),
  );
  api.use(
    '/assembly-line-configurations',
    assemblyLineConfigurationRouterFactory(
      repos.assemblyLineConfigurationRepository || repos.assemblyLineRepository,
    ),
  );
  api.use('/forecasts', forecastRouterFactory(repos.forecastRepository, repos.aiDataRepository));

  api.use(
    '/supplier-scenarios',
    supplierScenarioRouterFactory(repos.supplierScenarioRepository, repos.aiDataRepository),
  );
  api.use('/shared-resources', sharedResourcesRouterFactory(repos.sharedResourcesStorage));
  api.use('/privacy-policy', privacyPolicyRouterFactory(repos.privacyPolicyRepository));
  const scheduleDeps = {
    orderRepository: repos.orderRepository,
    pizzaComponentTypeRepository:
      repos.pizzaComponentTypesRepository || repos.pizzaComponentTypeRepository,
    aiServiceClient: repos.aiServiceClient,
    aiDataRepository: repos.aiDataRepository,
    assemblyLineRepository:
      repos.assemblyLineConfigurationRepository || repos.assemblyLineRepository || undefined,
    aiServiceConfig: config.aiService,
  };
  const schedulePlanningService =
    repos.schedulePlanningService ?? createDefaultSchedulePlanningService(scheduleDeps);
  api.use(
    '/planning',
    planningRouterFactory({
      ...scheduleDeps,
      planningService: repos.planningService,
      schedulePlanningService,
      planningRunRepository: repos.planningRunRepository,
    }),
  );
  const orderRepos = {
    orderRepository: repos.orderRepository,
    deliveryMarkerRepository: repos.deliveryMarkerRepository,
    counterRepository: repos.counterRepository,
    orderCatalogueRepository: repos.orderCatalogueRepository,
  };
  api.use(
    '/orders',
    ordersRouterFactory({
      ...orderRepos,
      orderService: repos.orderService,
      guestTokenSecret: config.orders.guestTokenSecret,
    }),
  );
  api.use(
    '/pizza-queue',
    pizzaQueueRouterFactory({
      orderRepository: repos.orderRepository,
      pizzaComponentTypeRepository:
        repos.pizzaComponentTypesRepository || repos.pizzaComponentTypeRepository,
    }),
  );
  const planGenerationService =
    repos.planGenerationService ??
    createPlanGenerationService({
      schedulePlanningService,
      planRepository: repos.preparationPlanRepository,
      controlRepository: repos.activePlanControlRepository,
    });
  // AI08 / VIS10: a special pizza simulated against the active plan; nothing is stored.
  const specialPizzaSimulationService =
    repos.specialPizzaSimulationService ??
    createSpecialPizzaSimulationService({
      simulatePlan: (params) => planGenerationService.simulatePlan(params),
      catalogueRepository: repos.orderCatalogueRepository,
      pizzaComponentTypeRepository: scheduleDeps.pizzaComponentTypeRepository,
    });
  const aiDataRepository = repos.aiDataRepository ?? createDefaultAiDataRepository();
  // Planning, activation, amendments and missing work see the real progress of started pizzas.
  const listExecutions = createListExecutions({ orderRepository: repos.orderRepository });
  const loadKitchenConfiguration = async () =>
    toSnapshotKitchenConfiguration(await aiDataRepository.getActiveKitchenConfiguration());
  const executionHistoryService =
    repos.executionHistoryService ??
    createExecutionHistoryService({
      orderRepository: repos.orderRepository,
      planRepository: repos.preparationPlanRepository,
      markerRepository: repos.deliveryMarkerRepository,
    });
  api.use('/preparation-executions', executionHistoryRouterFactory({ executionHistoryService }));
  api.use(
    '/pizza-queue',
    preparationExecutionsRouterFactory({
      executionHistoryService,
      preparationExecutionService:
        repos.preparationExecutionService ??
        createPreparationExecutionService({
          loadKitchenConfiguration,
          startToleranceSeconds: config.preparations.startToleranceSeconds,
          orderRepository: repos.orderRepository,
          planRepository: repos.preparationPlanRepository,
          controlRepository: repos.activePlanControlRepository,
        }),
      activityProgressService:
        repos.activityProgressService ??
        createActivityProgressService({
          loadKitchenConfiguration,
          orderRepository: repos.orderRepository,
          planRepository: repos.preparationPlanRepository,
          controlRepository: repos.activePlanControlRepository,
        }),
    }),
  );
  const activationChecks = createActivationChecks({
    listExecutions,
    loadKitchenConfiguration,
    orderRepository: repos.orderRepository ?? defaultOrderRepository,
  });
  const planningAlertService =
    repos.planningAlertService ??
    createPlanningAlertService({
      orderRepository: repos.orderRepository,
      controlRepository: repos.activePlanControlRepository,
      planRepository: repos.preparationPlanRepository,
      ...config.planningAlert,
    });
  // Started only by the server (see the end of this file), never by the tests.
  app.locals.planningAlertNotifier = createPlanningAlertNotifier({
    planningAlertService,
    listManagerEmails: repos.listManagerEmails ?? listActiveManagerEmails,
    emailService: repos.emailService ?? createEmailService(config.mail),
    noticeRepository: repos.planningAlertNoticeRepository,
  });
  const automaticGenerationService =
    repos.automaticGenerationService ??
    createAutomaticGenerationService({
      generatePlan: ({ correlationId, signal }) =>
        planGenerationService.generatePlan({
          generationMode: GenerationMode.AUTOMATIC,
          correlationId,
          signal,
        }),
      hasWaitingOrders: planningAlertService.hasWaitingOrders,
      generationRepository: repos.planGenerationRepository,
    });
  app.locals.automaticGenerationService = automaticGenerationService;
  // AI08: a resource of the active kitchen changed its availability: propose a revised plan.
  app.locals.availabilityReplanService =
    repos.availabilityReplanService ??
    createAvailabilityReplanService({
      generatePlan: (params) => planGenerationService.generatePlan(params),
      listManagerEmails: repos.listManagerEmails ?? listActiveManagerEmails,
      emailService: repos.emailService ?? createEmailService(config.mail),
      controlRepository: repos.activePlanControlRepository,
    });
  const preparationPlanService =
    repos.preparationPlanService ??
    createPreparationPlanService({
      planRepository: repos.preparationPlanRepository,
      controlRepository: repos.activePlanControlRepository,
      activationChecks,
    });
  // BCK15: mounted before the BCK14 router, so its paths are never read as a plan id.
  api.use(
    '/preparation-plans',
    planAmendmentsRouterFactory({
      missingWorkService:
        repos.missingWorkService ??
        createMissingWorkService({
          listExecutions,
          loadKitchenConfiguration,
          pizzaQueueService: createPizzaQueueService({
            orderRepository: repos.orderRepository ?? defaultOrderRepository,
            pizzaComponentTypeRepository:
              scheduleDeps.pizzaComponentTypeRepository ?? defaultPizzaComponentTypeRepository,
          }),
          planRepository: repos.preparationPlanRepository,
          controlRepository: repos.activePlanControlRepository,
        }),
      planAmendmentService:
        repos.planAmendmentService ??
        createPlanAmendmentService({
          // The revision is calculated with the kitchen as it would be with the changes.
          generateRevision: ({ kitchenDocument, ...params }) =>
            createPlanGenerationService({
              schedulePlanningService: createDefaultSchedulePlanningService({
                ...scheduleDeps,
                aiDataRepository,
                loadKitchenConfiguration: async () =>
                  toPlanningKitchen(kitchenDocument, scheduleDeps.assemblyLineRepository),
              }),
              planRepository: repos.preparationPlanRepository,
              controlRepository: repos.activePlanControlRepository,
            }).generatePlan({ generationMode: GenerationMode.MANUAL, ...params }),
          preparationPlanService,
          loadKitchenDocument: () => aiDataRepository.getActiveKitchenConfiguration(),
          listExecutions,
          planRepository: repos.preparationPlanRepository,
          controlRepository: repos.activePlanControlRepository,
          amendmentRepository: repos.planAmendmentRepository,
          orderRepository: repos.orderRepository,
        }),
    }),
  );
  api.use(
    '/preparation-plans',
    preparationPlansRouterFactory({
      preparationPlanService,
      automaticGenerationService,
      planGenerationService,
      planningAlertService,
      specialPizzaSimulationService,
    }),
  );
  // Every version shares the same router (and the same rate-limit state);
  // only the OpenAPI document and the deprecation headers differ.
  for (const version of SUPPORTED_API_VERSIONS) {
    const spec = openApiSpecs[version];
    const versioned = express.Router();
    versioned.use(apiDeprecation(version));
    versioned.get('/openapi.json', (_req, res) => res.json(spec));
    versioned.use('/docs', swaggerUi.serveFiles(spec), swaggerUi.setup(spec));
    versioned.use(api);
    app.use(apiPrefix(version), versioned);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

export async function startAutomaticGeneration(service, logger = console) {
  try {
    return await service.start();
  } catch (err) {
    logger.error('Automatic plan generation: could not check interrupted generations.', err);
    return null;
  }
}

export async function reconcilePreparationPlans(
  service = createPreparationPlanService(),
  logger = console,
) {
  try {
    return await service.reconcileWithControl();
  } catch (err) {
    logger.error('Preparation plans: could not reconcile the plan states at start-up.', err);
    return null;
  }
}

// Start the server only when this file is run directly (not when imported by tests)
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const config = loadConfig();
    if (!config.aiService.apiKey) {
      console.warn('AI_SERVICE_KEY is not set: the /planning endpoints will answer 503.');
    }
    await connectDB(config.mongoUri);
    await passwordHasher.warmUp();
    await seedInitialAccount();
    await seedInitialPizzaComponentTypes();
    await seedInitialKitchenConfigurations();
    await seedInitialPrivacyPolicy();
    await reconcilePreparationPlans();

    const app = createApp(config);
    await startAutomaticGeneration(app.locals.automaticGenerationService);
    app.locals.planningAlertNotifier.start();
    app.listen(config.port, config.host, () => {
      console.log(
        `LaPrizza API listening on http://${config.host ?? 'localhost'}:${config.port}${API_PREFIX}`,
      );
    });
  } catch (err) {
    console.error('Failed to start server: ', err.message);
    process.exit(1); // Aborts immediately
  }
}
