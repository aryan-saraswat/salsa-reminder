import { join } from 'node:path';

import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';

import type { AppConfig } from './config.js';
import { openDatabase } from './db.js';
import { ApiError } from './errors.js';
import { probeVideo } from './ffprobe.js';
import { videoRoutes } from './routes/videos.js';
import { ensureStorageDirs } from './storage.js';

export type BuildAppOptions = {
    config: AppConfig;
    logger?: boolean;
    probeVideo?: (filePath: string) => ReturnType<typeof probeVideo>;
};

export async function buildApp(options: BuildAppOptions) {
    const config = options.config;
    const db = openDatabase(join(config.dataDir, 'app.db'));
    await ensureStorageDirs(config.dataDir);

    const app = Fastify({ logger: options.logger ?? true });

    await app.register(cors, { origin: config.corsOrigin });
    await app.register(multipart, {
        limits: {
            fileSize: config.maxUploadBytes,
            files: 1,
        },
    });

    app.setErrorHandler((error, request, reply) => {
        if (error instanceof ApiError) {
            return reply.code(error.statusCode).send({
                error: { code: error.code, message: error.message },
            });
        }

        const code = (error as { code?: string }).code;
        if (
            code === 'FST_REQ_FILE_TOO_LARGE' ||
            code === 'FST_FILES_LIMIT' ||
            code === 'FST_PARTS_LIMIT' ||
            code === 'FST_FIELDS_LIMIT'
        ) {
            return reply.code(413).send({
                error: {
                    code: 'file_too_large',
                    message: 'Upload exceeds the configured size limit',
                },
            });
        }

        if (
            code === 'FST_INVALID_MULTIPART_CONTENT_TYPE' ||
            code === 'FST_MP_PREMATURE_CLOSE' ||
            code === 'FST_PROTO_VIOLATION'
        ) {
            return reply.code(400).send({
                error: {
                    code: 'bad_request',
                    message: 'Invalid multipart request',
                },
            });
        }

        app.log.error(error);
        return reply.code(500).send({
            error: { code: 'internal_error', message: 'Internal server error' },
        });
    });

    app.get('/healthz', async () => ({ status: 'ok' }));

    const probe =
        options.probeVideo ??
        ((filePath: string) => probeVideo(config.ffprobePath, filePath));

    app.register(videoRoutes({ config, db, probeVideo: probe }), {
        prefix: '/videos',
    });

    return app;
}
