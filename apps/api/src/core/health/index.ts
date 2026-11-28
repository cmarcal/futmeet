import type { FastifyInstance } from 'fastify';
import type { DbPool } from '@core/framework/postgres/index.js';

/** /health is liveness (process is up); /ready is readiness (database reachable). */
export const registerHealthRoutes = (fastify: FastifyInstance, db: DbPool): void => {
  fastify.get('/health', async () => ({ status: 'ok' }));

  fastify.get('/ready', async (request, reply) => {
    try {
      await db.query('SELECT 1');
      return { status: 'ready' };
    } catch (err) {
      request.log.error({ err }, 'Readiness check failed: database unreachable');
      return reply.status(503).send({ status: 'unavailable' });
    }
  });
};
