import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

import type { DatabaseSync } from 'node:sqlite';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import type { AppConfig } from '../config.js';
import { createTokenAuth } from '../auth.js';
import { ApiError } from '../errors.js';
import type { ProbeResult } from '../ffprobe.js';
import { parseRange } from '../range.js';
import {
    deleteStoredVideo,
    openVideoStream,
    resolveVideoPath,
    saveUploadedFile,
} from '../storage.js';
import {
    deleteVideo,
    getVideo,
    getVideoRow,
    insertVideo,
    listVideos,
} from '../videoRepository.js';

const ALLOWED_MIME_TYPES = new Map<string, string>([
    ['video/mp4', 'mp4'],
    ['video/webm', 'webm'],
    ['video/quicktime', 'mov'],
]);

export type VideoRoutesDeps = {
    config: AppConfig;
    db: DatabaseSync;
    probeVideo: (filePath: string) => Promise<ProbeResult>;
};

function clampInt(
    value: string | undefined,
    min: number,
    max: number,
    fallback: number,
): number {
    if (value === undefined) return fallback;
    const parsed = Number.parseInt(value, 10);
    if (!Number.isInteger(parsed)) return fallback;
    return Math.min(Math.max(parsed, min), max);
}

async function getUploadedFile(request: FastifyRequest) {
    try {
        return await request.file();
    } catch (error) {
        const code = (error as { code?: string }).code;
        if (code === 'FST_REQ_FILE_TOO_LARGE' || code === 'FST_FILES_LIMIT') {
            throw new ApiError(
                413,
                'file_too_large',
                'Upload exceeds the configured size limit',
            );
        }
        throw error;
    }
}

export function videoRoutes(deps: VideoRoutesDeps) {
    return async function routes(instance: FastifyInstance): Promise<void> {
        instance.addHook('preHandler', createTokenAuth(deps.config.apiToken));

        instance.post('/', async (request, reply) => {
            const part = await getUploadedFile(request);
            if (!part) {
                throw new ApiError(
                    400,
                    'missing_video',
                    'Multipart field "video" is required',
                );
            }
            if (part.fieldname !== 'video') {
                throw new ApiError(
                    400,
                    'missing_video',
                    'Multipart field "video" is required',
                );
            }

            const mimeType = part.mimetype;
            const extension = ALLOWED_MIME_TYPES.get(mimeType);
            if (!extension) {
                throw new ApiError(
                    415,
                    'unsupported_media_type',
                    `Unsupported video type: ${mimeType}`,
                );
            }

            const id = randomUUID();
            const originalName = part.filename || 'video';
            const { storedPath, sizeBytes } = await saveUploadedFile(
                part.file,
                deps.config.dataDir,
                id,
                extension,
            );

            let probe: ProbeResult;
            try {
                probe = await deps.probeVideo(
                    resolveVideoPath(deps.config.dataDir, storedPath),
                );
            } catch (error) {
                await deleteStoredVideo(deps.config.dataDir, storedPath).catch(
                    () => undefined,
                );
                throw error;
            }

            const { durationSeconds } = probe;
            if (
                durationSeconds === null ||
                durationSeconds < deps.config.minDurationSeconds ||
                durationSeconds > deps.config.maxDurationSeconds
            ) {
                await deleteStoredVideo(deps.config.dataDir, storedPath).catch(
                    () => undefined,
                );
                throw new ApiError(
                    422,
                    'invalid_duration',
                    `Video duration must be between ${deps.config.minDurationSeconds}s and ${deps.config.maxDurationSeconds}s`,
                );
            }

            const video = insertVideo(deps.db, {
                id,
                originalName,
                storedPath,
                mimeType,
                sizeBytes,
                durationSeconds,
                width: probe.width,
                height: probe.height,
            });

            return reply
                .code(201)
                .header('Location', `/videos/${video.id}`)
                .send(video);
        });

        instance.get('/', async (request) => {
            const query = request.query as { limit?: string; offset?: string };
            const limit = clampInt(query.limit, 1, 100, 50);
            const offset = clampInt(
                query.offset,
                0,
                Number.MAX_SAFE_INTEGER,
                0,
            );
            return listVideos(deps.db, limit, offset);
        });

        instance.get('/:id', async (request) => {
            const { id } = request.params as { id: string };
            const video = getVideo(deps.db, id);
            if (!video) throw new ApiError(404, 'not_found', 'Video not found');
            return video;
        });

        instance.get('/:id/stream', async (request, reply) => {
            const { id } = request.params as { id: string };
            const row = getVideoRow(deps.db, id);
            if (!row) throw new ApiError(404, 'not_found', 'Video not found');

            const absolutePath = resolveVideoPath(
                deps.config.dataDir,
                row.stored_path,
            );
            let fileStat;
            try {
                fileStat = await stat(absolutePath);
            } catch {
                throw new ApiError(
                    404,
                    'file_missing',
                    'Video file is missing',
                );
            }

            const range = parseRange(request.headers.range, fileStat.size);
            if (range === 'invalid') {
                return reply
                    .code(416)
                    .header('Content-Range', `bytes */${fileStat.size}`)
                    .send();
            }

            reply
                .header('Accept-Ranges', 'bytes')
                .header('Content-Type', row.mime_type);

            if (!range) {
                reply.header('Content-Length', fileStat.size);
                return reply.send(
                    openVideoStream(deps.config.dataDir, row.stored_path),
                );
            }

            return reply
                .code(206)
                .header(
                    'Content-Range',
                    `bytes ${range.start}-${range.end}/${fileStat.size}`,
                )
                .header('Content-Length', range.end - range.start + 1)
                .send(
                    createReadStream(absolutePath, {
                        start: range.start,
                        end: range.end,
                    }),
                );
        });

        instance.delete('/:id', async (request, reply) => {
            const { id } = request.params as { id: string };
            const row = getVideoRow(deps.db, id);
            if (!row) throw new ApiError(404, 'not_found', 'Video not found');

            deleteVideo(deps.db, id);

            await deleteStoredVideo(deps.config.dataDir, row.stored_path).catch(
                (error) => {
                    instance.log.warn(
                        { error, storedPath: row.stored_path },
                        'Video row deleted but file removal failed',
                    );
                },
            );

            return reply.code(204).send();
        });
    };
}
