import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { ApiError } from './errors.js';

const execFileAsync = promisify(execFile);

export type ProbeResult = {
    durationSeconds: number | null;
    width: number | null;
    height: number | null;
    formatName: string | null;
};

export async function probeVideo(
    ffprobePath: string,
    filePath: string,
): Promise<ProbeResult> {
    try {
        const { stdout } = await execFileAsync(
            ffprobePath,
            [
                '-v',
                'error',
                '-print_format',
                'json',
                '-show_format',
                '-show_streams',
                filePath,
            ],
            { maxBuffer: 10 * 1024 * 1024 },
        );

        const data = JSON.parse(stdout) as {
            format?: { duration?: string; format_name?: string };
            streams?: Array<{
                codec_type?: string;
                duration?: string;
                width?: number;
                height?: number;
            }>;
        };

        const videoStream = data.streams?.find(
            (stream) => stream.codec_type === 'video',
        );
        if (!videoStream) {
            throw new ApiError(
                422,
                'invalid_video',
                'Uploaded file does not contain a video stream',
            );
        }

        const rawDuration = data.format?.duration ?? videoStream.duration;
        const durationSeconds = rawDuration
            ? Number.parseFloat(rawDuration)
            : Number.NaN;

        return {
            durationSeconds: Number.isFinite(durationSeconds)
                ? durationSeconds
                : null,
            width: videoStream.width ?? null,
            height: videoStream.height ?? null,
            formatName: data.format?.format_name ?? null,
        };
    } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(
            422,
            'invalid_video',
            'Uploaded file is not a valid video',
        );
    }
}
