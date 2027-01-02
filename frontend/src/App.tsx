import {
    BellRing,
    CalendarDays,
    Clock,
    Flame,
    LoaderCircle,
    Upload,
    Video,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';

import {
    getUploadErrorMessage,
    listVideos,
    UploadError,
    uploadVideo,
    type Video as VideoItem,
} from './api';

type NextClass = {
    style: string;
    studio: string;
    time: string;
};

type Step = {
    title: string;
    description: string;
};

type NextClassInfo = {
    dateLabel: string;
    daysLabel: string;
};

type UploadStatus = 'idle' | 'uploading' | 'error';

const nextClass: NextClass = {
    style: 'Salsa Level 2',
    studio: 'Studio Mambo',
    time: '7:30 PM',
};

const steps: Step[] = [
    {
        title: 'Upload a move',
        description: 'Record a move after class and add it to your list.',
    },
    {
        title: 'Get reminded',
        description: 'We nudge you before next week\u2019s class.',
    },
    {
        title: 'Practise before class',
        description: 'Drill it once more so it sticks on the dance floor.',
    },
];

function getNextClassInfo(): NextClassInfo {
    const now = new Date();
    const todayStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
    );
    const daysUntilMonday = (8 - now.getDay()) % 7 || 7;
    const nextMonday = new Date(todayStart);
    nextMonday.setDate(todayStart.getDate() + daysUntilMonday);

    const dateLabel = new Intl.DateTimeFormat('en', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
    }).format(nextMonday);

    return {
        dateLabel,
        daysLabel:
            daysUntilMonday === 1
                ? 'tomorrow'
                : daysUntilMonday === 7
                  ? 'in 1 week'
                  : `in ${daysUntilMonday} days`,
    };
}

function App() {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [videos, setVideos] = useState<VideoItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [uploadStatus, setUploadStatus] = useState<UploadStatus>('idle');
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const classInfo = getNextClassInfo();

    useEffect(() => {
        let cancelled = false;

        async function loadVideos() {
            setIsLoading(true);
            setLoadError(null);

            try {
                const result = await listVideos();
                if (!cancelled) {
                    setVideos(result.items);
                }
            } catch {
                if (!cancelled) {
                    setLoadError('We could not load your practice list.');
                }
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        }

        void loadVideos();

        return () => {
            cancelled = true;
        };
    }, []);

    function handleUploadClick() {
        fileInputRef.current?.click();
    }

    async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
        const input = event.currentTarget;
        const file = input.files?.[0];

        if (!file) {
            return;
        }

        setUploadStatus('uploading');
        setUploadProgress(0);
        setUploadError(null);
        setLoadError(null);

        try {
            await uploadVideo(file, setUploadProgress);
            setUploadStatus('idle');

            try {
                const result = await listVideos();
                setVideos(result.items);
                setLoadError(null);
            } catch {
                setLoadError(
                    'Video uploaded, but we could not refresh the list.',
                );
            }
        } catch (error) {
            const code = error instanceof UploadError ? error.code : 'unknown';
            setUploadError(getUploadErrorMessage(code));
            setUploadStatus('error');
        } finally {
            input.value = '';
        }
    }

    return (
        <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 pb-[calc(env(safe-area-inset-bottom)+32px)] pt-8 sm:pt-12">
            <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={handleFileChange}
            />
            <header>
                <div className="flex items-center gap-2.5">
                    <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-white shadow-card">
                        <Flame className="size-5" aria-hidden="true" />
                    </span>
                    <span className="font-display text-lg font-bold tracking-tight">
                        Salsa Reminder
                    </span>
                </div>
                <h1 className="mt-6 text-3xl font-extrabold leading-tight tracking-tight">
                    Welcome, dancer
                </h1>
                <p className="mt-2 max-w-sm text-base leading-relaxed text-muted">
                    Upload a move after class and we&apos;ll remind you to
                    practise it before next week.
                </p>
            </header>

            <section
                aria-labelledby="next-class-heading"
                className="rounded-3xl border border-line bg-surface p-5 shadow-card"
            >
                <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted">
                        Next class
                    </p>
                    <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
                        {classInfo.daysLabel}
                    </span>
                </div>

                <div className="mt-4 flex items-start gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-ink/5 text-ink">
                        <CalendarDays className="size-5" aria-hidden="true" />
                    </span>
                    <div>
                        <h2
                            id="next-class-heading"
                            className="text-xl font-bold leading-snug tracking-tight"
                        >
                            {nextClass.style}
                        </h2>
                        <p className="mt-1 text-sm text-muted">
                            {nextClass.studio}
                        </p>
                    </div>
                </div>

                <p className="mt-4 flex items-center gap-2 border-t border-line pt-4 text-sm font-medium text-muted">
                    <Clock className="size-4" aria-hidden="true" />
                    {classInfo.dateLabel} &middot; {nextClass.time}
                </p>
            </section>

            <section aria-labelledby="practice-list-heading">
                <div className="flex items-center justify-between gap-3">
                    <h2
                        id="practice-list-heading"
                        className="text-xl font-bold tracking-tight"
                    >
                        Your practice list
                    </h2>
                    <span className="rounded-full bg-ink/5 px-2.5 py-1 text-xs font-semibold text-muted">
                        {videos.length} {videos.length === 1 ? 'move' : 'moves'}
                    </span>
                </div>

                {videos.length > 0 && (
                    <ul className="mt-4 flex flex-col gap-3">
                        {videos.map((video) => (
                            <li
                                key={video.id}
                                className="overflow-hidden rounded-3xl border border-line bg-surface shadow-card"
                            >
                                <video
                                    controls
                                    preload="metadata"
                                    src={video.streamUrl}
                                    className="aspect-video w-full bg-ink/5"
                                />
                                <div className="p-4">
                                    <p className="font-semibold">
                                        {video.originalName}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}

                {isLoading && videos.length === 0 && (
                    <div className="mt-4 rounded-3xl border border-line bg-surface px-6 py-10 text-center shadow-card">
                        <p className="text-sm text-muted">
                            Loading your moves...
                        </p>
                    </div>
                )}

                {!isLoading && loadError !== null && videos.length === 0 && (
                    <div className="mt-4 rounded-3xl border border-line bg-surface px-6 py-10 text-center shadow-card">
                        <p className="text-sm text-muted">{loadError}</p>
                    </div>
                )}

                {!isLoading && loadError === null && videos.length === 0 && (
                    <div className="mt-4 flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface px-6 py-10 text-center shadow-card">
                        <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <Video className="size-7" aria-hidden="true" />
                        </span>
                        <h3 className="mt-4 text-lg font-bold tracking-tight">
                            No moves yet
                        </h3>
                        <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted">
                            Upload a video of a salsa move to start your
                            practice list.
                        </p>
                    </div>
                )}

                <button
                    type="button"
                    onClick={handleUploadClick}
                    disabled={uploadStatus === 'uploading'}
                    className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-4 text-base font-bold text-white shadow-card transition hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {uploadStatus === 'uploading' ? (
                        <>
                            <LoaderCircle
                                className="size-5 animate-spin"
                                aria-hidden="true"
                            />
                            Uploading {uploadProgress}%
                        </>
                    ) : (
                        <>
                            <Upload className="size-5" aria-hidden="true" />
                            {videos.length === 0
                                ? 'Upload your first move'
                                : 'Upload another move'}
                        </>
                    )}
                </button>

                {uploadError !== null && (
                    <p
                        role="alert"
                        className="mt-3 text-center text-sm font-medium text-primary"
                    >
                        {uploadError}
                    </p>
                )}

                {loadError !== null && videos.length > 0 && (
                    <p className="mt-3 text-center text-sm text-muted">
                        {loadError}
                    </p>
                )}
            </section>

            <section aria-labelledby="how-it-works-heading">
                <h2
                    id="how-it-works-heading"
                    className="text-xl font-bold tracking-tight"
                >
                    How it works
                </h2>
                <ol className="mt-4 flex flex-col gap-3">
                    {steps.map((step, index) => (
                        <li
                            key={step.title}
                            className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card"
                        >
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                                {index + 1}
                            </span>
                            <div>
                                <p className="font-semibold">{step.title}</p>
                                <p className="mt-0.5 text-sm leading-relaxed text-muted">
                                    {step.description}
                                </p>
                            </div>
                        </li>
                    ))}
                </ol>
            </section>

            <p className="flex items-center justify-center gap-2 pt-1 text-center text-xs leading-relaxed text-muted">
                <BellRing className="size-3.5 shrink-0" aria-hidden="true" />
                Reminders will appear here before next week&apos;s class.
            </p>
        </main>
    );
}

export default App;
