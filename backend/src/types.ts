export type VideoRow = {
    id: string;
    original_name: string;
    stored_path: string;
    mime_type: string;
    size_bytes: number;
    duration_seconds: number | null;
    width: number | null;
    height: number | null;
    created_at: string;
};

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
