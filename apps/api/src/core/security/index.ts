import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import type { FastifyInstance } from 'fastify';
import fastifyRateLimit from '@fastify/rate-limit';
import { config } from '@/config.js';
import { globalRateLimit, isHealthPath, isReadyPath } from './rate-limit.js';

export const registerSecurity = async (fastify: FastifyInstance): Promise<void> => {
  await fastify.register(fastifyHelmet, {
    contentSecurityPolicy: config.nodeEnv === 'production',
  });
  await fastify.register(fastifyCors, {
    origin: config.corsOrigins,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  });
  // Registered before the API key hook so unauthenticated floods are throttled too.
  await fastify.register(fastifyRateLimit, {
    ...globalRateLimit,
    allowList: (request) => isHealthPath(request.url),
  });
  fastify.addHook('onRequest', async (request, reply) => {
    if (isHealthPath(request.url) || isReadyPath(request.url)) return;
    if (request.headers['x-api-key'] !== config.apiKey) {
      return reply
        .status(401)
        .send({ code: 'UNAUTHORIZED', message: 'Invalid or missing API key' });
    }
  });
};
