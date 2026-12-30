import type { DatabaseSync } from 'node:sqlite';

import type { Video, VideoRow } from './types.js';

export type NewVideo = {
    id: string;
    originalName: string;
    storedPath: string;
    mimeType: string;
    sizeBytes: number;
    durationSeconds: number | null;
    width: number | null;
    height: number | null;
};

function toVideo(row: VideoRow): Video {
    return {
        id: row.id,
        originalName: row.original_name,
        mimeType: row.mime_type,
        sizeBytes: row.size_bytes,
        durationSeconds: row.duration_seconds,
        width: row.width,
        height: row.height,
        createdAt: row.created_at,
        streamUrl: `/videos/${row.id}/stream`,
    };
}

export function insertVideo(db: DatabaseSync, input: NewVideo): Video {
    const createdAt = new Date().toISOString();

    db.prepare(
        `INSERT INTO videos (
      id, original_name, stored_path, mime_type, size_bytes,
      duration_seconds, width, height, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
        input.id,
        input.originalName,
        input.storedPath,
        input.mimeType,
        input.sizeBytes,
        input.durationSeconds,
        input.width,
        input.height,
        createdAt,
    );

    return toVideo(getVideoRow(db, input.id) as VideoRow);
}

export function listVideos(
    db: DatabaseSync,
    limit: number,
    offset: number,
): { items: Video[]; total: number } {
    const { count } = db
        .prepare('SELECT COUNT(*) AS count FROM videos')
        .get() as { count: number };
    const rows = db
        .prepare(
            'SELECT * FROM videos ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?',
        )
        .all(limit, offset) as unknown as VideoRow[];

    return {
        items: rows.map(toVideo),
        total: count,
    };
}

export function getVideo(db: DatabaseSync, id: string): Video | null {
    const row = getVideoRow(db, id);
    return row ? toVideo(row) : null;
}

export function getVideoRow(db: DatabaseSync, id: string): VideoRow | null {
    const row = db.prepare('SELECT * FROM videos WHERE id = ?').get(id) as
        VideoRow | undefined;
    return row ?? null;
}

export function deleteVideo(db: DatabaseSync, id: string): boolean {
    const result = db.prepare('DELETE FROM videos WHERE id = ?').run(id);
    return result.changes > 0;
}
