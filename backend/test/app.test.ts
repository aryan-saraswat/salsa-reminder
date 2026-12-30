import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../src/app.js';
import type { AppConfig } from '../src/config.js';
import type { ProbeResult } from '../src/ffprobe.js';

const TOKEN = 'secret-token';

function makeConfig(
    dataDir: string,
    overrides: Partial<AppConfig> = {},
): AppConfig {
    return {
        port: 0,
        host: '127.0.0.1',
        dataDir,
        maxUploadBytes: 1024 * 1024,
        minDurationSeconds: 0.5,
        maxDurationSeconds: 120,
        corsOrigin: 'http://localhost:5173',
        apiToken: TOKEN,
        ffprobePath: 'ffprobe',
        ...overrides,
    };
}

function fakeProbe(): Promise<ProbeResult> {
    return Promise.resolve({
        durationSeconds: 20,
        width: 1280,
        height: 720,
        formatName: 'mp4',
    });
}

function multipartBody(
    field: string,
    filename: string,
    mimeType: string,
    content: string | Buffer,
    boundary = 'test-boundary',
): Buffer {
    const header = [
        `--${boundary}`,
        `Content-Disposition: form-data; name="${field}"; filename="${filename}"`,
        `Content-Type: ${mimeType}`,
        '',
        '',
    ].join('\r\n');

    return Buffer.concat([
        Buffer.from(header, 'utf8'),
        Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8'),
        Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'),
    ]);
}

function uploadHeaders(boundary = 'test-boundary') {
    return {
        authorization: `Bearer ${TOKEN}`,
        'content-type': `multipart/form-data; boundary=${boundary}`,
    };
}

describe('video backend', () => {
    let dataDir: string;
    let app: FastifyInstance;

    beforeEach(async () => {
        dataDir = await mkdtemp(join(tmpdir(), 'salsa-video-'));
        app = await buildApp({
            config: makeConfig(dataDir),
            logger: false,
            probeVideo: fakeProbe,
        });
    });

    afterEach(async () => {
        await app.close();
        await rm(dataDir, { recursive: true, force: true });
    });

    it('serves a public health check', async () => {
        const response = await app.inject({ method: 'GET', url: '/healthz' });
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({ status: 'ok' });
    });

    it('rejects requests without a valid token', async () => {
        const response = await app.inject({ method: 'GET', url: '/videos' });
        expect(response.statusCode).toBe(401);
        expect(response.json()).toMatchObject({
            error: { code: 'unauthorized' },
        });
    });

    it('rejects an unsupported media type', async () => {
        const payload = multipartBody(
            'video',
            'move.txt',
            'text/plain',
            'not a video',
        );
        const response = await app.inject({
            method: 'POST',
            url: '/videos',
            headers: uploadHeaders(),
            payload,
        });

        expect(response.statusCode).toBe(415);
        expect(response.json()).toMatchObject({
            error: { code: 'unsupported_media_type' },
        });
    });

    it('rejects a multipart request with no video file', async () => {
        const boundary = 'test-boundary';
        const payload = Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="note"\r\n\r\nhello\r\n--${boundary}--\r\n`,
            'utf8',
        );

        const response = await app.inject({
            method: 'POST',
            url: '/videos',
            headers: uploadHeaders(boundary),
            payload,
        });

        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject({
            error: { code: 'missing_video' },
        });
    });

    it('uploads, lists, streams, and deletes a video', async () => {
        const content = 'hello salsa';
        const payload = multipartBody(
            'video',
            'move.mp4',
            'video/mp4',
            content,
        );

        const upload = await app.inject({
            method: 'POST',
            url: '/videos',
            headers: uploadHeaders(),
            payload,
        });

        expect(upload.statusCode).toBe(201);
        const video = upload.json();
        expect(video.id).toMatch(/^[0-9a-f-]{36}$/);
        expect(video.originalName).toBe('move.mp4');
        expect(video.mimeType).toBe('video/mp4');
        expect(video.durationSeconds).toBe(20);
        expect(video.streamUrl).toBe(`/videos/${video.id}/stream`);
        expect(upload.headers.location).toBe(`/videos/${video.id}`);

        const stored = await readFile(
            join(dataDir, 'uploads', `${video.id}.mp4`),
            'utf8',
        );
        expect(stored).toBe(content);

        const list = await app.inject({
            method: 'GET',
            url: '/videos',
            headers: { authorization: `Bearer ${TOKEN}` },
        });
        expect(list.statusCode).toBe(200);
        expect(list.json()).toEqual({ items: [video], total: 1 });

        const detail = await app.inject({
            method: 'GET',
            url: `/videos/${video.id}`,
            headers: { authorization: `Bearer ${TOKEN}` },
        });
        expect(detail.statusCode).toBe(200);
        expect(detail.json()).toEqual(video);

        const full = await app.inject({
            method: 'GET',
            url: `/videos/${video.id}/stream`,
            headers: { authorization: `Bearer ${TOKEN}` },
        });
        expect(full.statusCode).toBe(200);
        expect(full.body).toBe(content);
        expect(full.headers['accept-ranges']).toBe('bytes');

        const partial = await app.inject({
            method: 'GET',
            url: `/videos/${video.id}/stream`,
            headers: {
                authorization: `Bearer ${TOKEN}`,
                range: 'bytes=0-4',
            },
        });
        expect(partial.statusCode).toBe(206);
        expect(partial.body).toBe('hello');
        expect(partial.headers['content-range']).toBe(
            `bytes 0-4/${content.length}`,
        );

        const suffix = await app.inject({
            method: 'GET',
            url: `/videos/${video.id}/stream`,
            headers: {
                authorization: `Bearer ${TOKEN}`,
                range: 'bytes=-5',
            },
        });
        expect(suffix.statusCode).toBe(206);
        expect(suffix.body).toBe('salsa');

        const invalidRange = await app.inject({
            method: 'GET',
            url: `/videos/${video.id}/stream`,
            headers: {
                authorization: `Bearer ${TOKEN}`,
                range: 'bytes=100-200',
            },
        });
        expect(invalidRange.statusCode).toBe(416);

        const remove = await app.inject({
            method: 'DELETE',
            url: `/videos/${video.id}`,
            headers: { authorization: `Bearer ${TOKEN}` },
        });
        expect(remove.statusCode).toBe(204);

        const missing = await app.inject({
            method: 'GET',
            url: `/videos/${video.id}`,
            headers: { authorization: `Bearer ${TOKEN}` },
        });
        expect(missing.statusCode).toBe(404);
    });

    it('rejects uploads larger than the configured limit', async () => {
        await app.close();

        dataDir = await mkdtemp(join(tmpdir(), 'salsa-video-small-'));
        app = await buildApp({
            config: makeConfig(dataDir, { maxUploadBytes: 8 }),
            logger: false,
            probeVideo: fakeProbe,
        });

        const payload = multipartBody(
            'video',
            'big.mp4',
            'video/mp4',
            'this file is too large',
        );
        const response = await app.inject({
            method: 'POST',
            url: '/videos',
            headers: uploadHeaders(),
            payload,
        });

        expect(response.statusCode).toBe(413);
        expect(response.json()).toMatchObject({
            error: { code: 'file_too_large' },
        });
    });
});
