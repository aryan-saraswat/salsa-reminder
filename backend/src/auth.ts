import { timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

export function createTokenAuth(apiToken: string) {
    return async function tokenAuth(
        request: FastifyRequest,
        reply: FastifyReply,
    ): Promise<FastifyReply | void> {
        const header = request.headers.authorization;
        const supplied = header?.startsWith('Bearer ')
            ? header.slice('Bearer '.length).trim()
            : '';

        const suppliedBuffer = Buffer.from(supplied);
        const expectedBuffer = Buffer.from(apiToken);

        const valid =
            suppliedBuffer.length === expectedBuffer.length &&
            timingSafeEqual(suppliedBuffer, expectedBuffer);

        if (!valid) {
            return reply.code(401).send({
                error: {
                    code: 'unauthorized',
                    message: 'Invalid or missing API token',
                },
            });
        }
    };
}
