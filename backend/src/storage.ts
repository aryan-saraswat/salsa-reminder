import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { ApiError } from './errors.js';

type UploadStream = Readable & { truncated?: boolean };

export async function ensureStorageDirs(dataDir: string): Promise<void> {
    await mkdir(join(dataDir, 'tmp'), { recursive: true });
    await mkdir(join(dataDir, 'uploads'), { recursive: true });
}

export async function saveUploadedFile(
    source: UploadStream,
    dataDir: string,
    id: string,
    extension: string,
): Promise<{ storedPath: string; sizeBytes: number }> {
    await ensureStorageDirs(dataDir);

    const tmpPath = join(dataDir, 'tmp', `${id}.part`);
    const finalPath = join(dataDir, 'uploads', `${id}.${extension}`);

    try {
        await pipeline(source, createWriteStream(tmpPath));

        if (source.truncated) {
            throw new ApiError(
                413,
                'file_too_large',
                'Upload exceeds the configured size limit',
            );
        }

        const fileStat = await stat(tmpPath);
        await rename(tmpPath, finalPath);

        return {
            storedPath: `uploads/${id}.${extension}`,
            sizeBytes: fileStat.size,
        };
    } catch (error) {
        await unlink(tmpPath).catch(() => undefined);
        throw error;
    }
}

export function openVideoStream(dataDir: string, storedPath: string): Readable {
    return createReadStream(join(dataDir, storedPath));
}

export function resolveVideoPath(dataDir: string, storedPath: string): string {
    return join(dataDir, storedPath);
}

export async function deleteStoredVideo(
    dataDir: string,
    storedPath: string,
): Promise<void> {
    await unlink(resolveVideoPath(dataDir, storedPath));
}
