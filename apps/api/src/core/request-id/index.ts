import type { FastifyInstance } from 'fastify';

export const REQUEST_ID_HEADER = 'x-request-id';

/** Echo the generated request id (it is already in every pino line as `reqId`) so a client report can be matched to a log line. */
export const registerRequestId = (fastify: FastifyInstance): void => {
  fastify.addHook('onSend', async (request, reply) => {
    reply.header(REQUEST_ID_HEADER, request.id);
  });
};
