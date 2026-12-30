import { resolve } from 'node:path';

const DEFAULT_DATA_DIR = resolve(process.cwd(), 'data');

export type AppConfig = {
    port: number;
    host: string;
    dataDir: string;
    maxUploadBytes: number;
    minDurationSeconds: number;
    maxDurationSeconds: number;
    corsOrigin: string;
    apiToken: string;
    ffprobePath: string;
};

function parsePositiveInt(value: string | undefined, fallback: number): number {
    if (value === undefined) return fallback;
    const parsed = Number.parseInt(value, 10);
    if (!Number.isInteger(parsed) || parsed <= 0) return fallback;
    return parsed;
}

function parseFloatOrFallback(
    value: string | undefined,
    fallback: number,
): number {
    if (value === undefined) return fallback;
    const parsed = Number.parseFloat(value);
    if (!Number.isFinite(parsed)) return fallback;
    return parsed;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
    const apiToken = env.API_TOKEN;
    if (!apiToken) {
        throw new Error('API_TOKEN environment variable is required');
    }

    return {
        port: parsePositiveInt(env.PORT, 3000),
        host: env.HOST ?? '0.0.0.0',
        dataDir: env.DATA_DIR ? resolve(env.DATA_DIR) : DEFAULT_DATA_DIR,
        maxUploadBytes: parsePositiveInt(
            env.MAX_UPLOAD_BYTES,
            250 * 1024 * 1024,
        ),
        minDurationSeconds: Math.max(
            parseFloatOrFallback(env.MIN_DURATION_SECONDS, 0.5),
            0,
        ),
        maxDurationSeconds: parseFloatOrFallback(env.MAX_DURATION_SECONDS, 120),
        corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173',
        apiToken,
        ffprobePath: env.FFPROBE_PATH ?? 'ffprobe',
    };
}
