export type Video = {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    durationSeconds: number | null;
    width: number | null;
    height: number | null;
    createdAt: string;
    streamUrl: string;
};

export type VideoList = {
    items: Video[];
    total: number;
};

export class UploadError extends Error {
    readonly code: string;

    constructor(code: string, message: string) {
        super(message);
        this.name = 'UploadError';
        this.code = code;
    }
}

export function getUploadErrorMessage(code: string): string {
    switch (code) {
        case 'file_too_large':
            return 'That video is larger than the 250 MB limit.';
        case 'unsupported_media_type':
            return 'That file type is not supported. Use MP4, WebM, or MOV.';
        case 'invalid_duration':
            return 'Videos must be between 0.5 and 120 seconds long.';
        case 'missing_video':
        case 'bad_request':
            return 'Please choose a video and try again.';
        case 'unauthorized':
            return 'The upload is not authorized. Check the server token.';
        case 'network':
            return 'Could not reach the server. Check the Wi-Fi connection.';
        case 'aborted':
            return 'Upload cancelled.';
        default:
            return 'Something went wrong while uploading. Please try again.';
    }
}

function getErrorCode(request: XMLHttpRequest): string {
    const body = request.response as
        { error?: { code?: string } } | null | undefined;

    if (
        body !== null &&
        body !== undefined &&
        typeof body === 'object' &&
        body.error !== null &&
        body.error !== undefined &&
        typeof body.error.code === 'string'
    ) {
        return body.error.code;
    }

    return 'unknown';
}

export function uploadVideo(
    file: File,
    onProgress: (progress: number) => void,
): Promise<Video> {
    return new Promise((resolve, reject) => {
        const formData = new FormData();
        formData.append('video', file);

        const request = new XMLHttpRequest();
        request.open('POST', '/videos');
        request.responseType = 'json';

        request.upload.addEventListener('progress', (event) => {
            if (event.lengthComputable) {
                onProgress(Math.round((event.loaded / event.total) * 100));
            }
        });

        request.addEventListener('load', () => {
            if (request.status >= 200 && request.status < 300) {
                onProgress(100);
                resolve(request.response as Video);
                return;
            }

            const code = getErrorCode(request);
            reject(new UploadError(code, getUploadErrorMessage(code)));
        });

        request.addEventListener('error', () => {
            reject(
                new UploadError('network', getUploadErrorMessage('network')),
            );
        });

        request.addEventListener('abort', () => {
            reject(
                new UploadError('aborted', getUploadErrorMessage('aborted')),
            );
        });

        request.send(formData);
    });
}

export async function listVideos(): Promise<VideoList> {
    const response = await fetch('/videos');

    if (!response.ok) {
        throw new Error(`Failed to list videos: ${response.status}`);
    }

    return (await response.json()) as VideoList;
}
