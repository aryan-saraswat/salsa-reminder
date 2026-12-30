export type ByteRange = { start: number; end: number };

export function parseRange(
    header: string | undefined,
    size: number,
): ByteRange | 'invalid' | undefined {
    if (!header) return undefined;
    if (!header.startsWith('bytes=')) return 'invalid';

    const specs = header.slice('bytes='.length).split(',');
    if (specs.length !== 1) return 'invalid';

    const [startPart, endPart = ''] = specs[0].split('-');

    if (startPart === '') {
        const suffixLength = Number.parseInt(endPart, 10);
        if (!Number.isInteger(suffixLength) || suffixLength <= 0 || size <= 0)
            return 'invalid';
        const start = Math.max(size - suffixLength, 0);
        return { start, end: size - 1 };
    }

    const start = Number.parseInt(startPart, 10);
    if (!Number.isInteger(start) || start < 0 || start >= size)
        return 'invalid';

    const end = endPart === '' ? size - 1 : Number.parseInt(endPart, 10);
    if (!Number.isInteger(end) || end < start) return 'invalid';

    return { start, end: Math.min(end, size - 1) };
}
