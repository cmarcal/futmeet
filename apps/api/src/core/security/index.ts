import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import fastifyRateLimit from '@fastify/rate-limit';
import { config } from '@/config.js';
import {
  SESSION_PATH,
  globalRateLimit,
  isHealthPath,
  isReadyPath,
  isSessionPath,
  rateLimitKey,
  sessionRateLimit,
} from './rate-limit.js';
import {
  SESSION_COOKIE,
  buildSetCookie,
  createSessionCookieValue,
  isSecureCookieEnv,
  parseCookies,
  safeEqual,
  verifySessionCookie,
} from './session.js';

const WRITE_METHODS = new Set(['POST', 'PATCH', 'DELETE']);

const hasValidSession = (request: FastifyRequest): boolean => {
  const value = parseCookies(request.headers.cookie)[SESSION_COOKIE];
  return value !== undefined && verifySessionCookie(value, config.sessionSecret) !== null;
};

const hasValidApiKey = (request: FastifyRequest): boolean => {
  const key = request.headers['x-api-key'];
  return typeof key === 'string' && safeEqual(key, config.apiKey);
};

export const registerSecurity = async (fastify: FastifyInstance): Promise<void> => {
  await fastify.register(fastifyHelmet, {
    contentSecurityPolicy: config.nodeEnv === 'production',
  });
  await fastify.register(fastifyCors, {
    origin: config.corsOrigins,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
    maxAge: 600,
  });
  // Registered before the auth hook so unauthenticated floods are throttled too.
  await fastify.register(fastifyRateLimit, {
    ...globalRateLimit,
    keyGenerator: rateLimitKey,
    allowList: (request) => isHealthPath(request.url),
  });

  fastify.post(
    SESSION_PATH,
    { config: { rateLimit: sessionRateLimit } },
    async (_request, reply) => {
      const value = createSessionCookieValue(config.sessionSecret, config.sessionTtlSeconds);
      return reply
        .header(
          'set-cookie',
          buildSetCookie(value, config.sessionTtlSeconds, isSecureCookieEnv(config.nodeEnv))
        )
        .status(204)
        .send();
    }
  );

  // Defense in depth next to SameSite=Lax. Requests without Origin (curl, server-to-server) pass.
  fastify.addHook('onRequest', async (request, reply) => {
    const origin = request.headers.origin;
    if (!origin || !WRITE_METHODS.has(request.method)) return;
    if (config.corsOrigins.includes(origin)) return;
    return reply.status(403).send({ code: 'FORBIDDEN_ORIGIN', message: 'Origin not allowed' });
  });

  fastify.addHook('onRequest', async (request, reply) => {
    if (isHealthPath(request.url) || isReadyPath(request.url) || isSessionPath(request.url)) return;
    if (hasValidSession(request) || hasValidApiKey(request)) return;
    return reply
      .status(401)
      .send({ code: 'UNAUTHORIZED', message: 'Invalid or missing session or API key' });
  });
};
