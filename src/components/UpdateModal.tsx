import React, { useEffect } from 'react';
import { UpdaterService, type AvailableUpdateInfo, type DownloadProgress } from '../services/updaterService';

export type UpdateModalStatus =
    | 'idle'
    | 'checking'
    | 'up-to-date'
    | 'available'
    | 'downloading'
    | 'installing'
    | 'error';

interface UpdateModalProps {
    isOpen: boolean;
    status: UpdateModalStatus;
    currentVersion: string;
    updateInfo: AvailableUpdateInfo | null;
    progress: DownloadProgress | null;
    errorMessage: string | null;
    isDirty: boolean;
    activeBudgetName: string;
    onClose: () => void;
    onRecheck: () => Promise<void>;
    onInstall: (saveFirst: boolean) => Promise<void>;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
    isOpen,
    status,
    currentVersion,
    updateInfo,
    progress,
    errorMessage,
    isDirty,
    activeBudgetName,
    onClose,
    onRecheck,
    onInstall
}) => {
    const isBusy = status === 'downloading' || status === 'installing';

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !isBusy) {
                onClose();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, isBusy, onClose]);

    if (!isOpen) return null;

    const releaseDateLabel = updateInfo?.date
        ? (() => {
            const d = new Date(updateInfo.date);
            return Number.isNaN(d.getTime())
                ? updateInfo.date
                : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        })()
        : null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
            onClick={(e) => {
                if (e.target === e.currentTarget && !isBusy) onClose();
            }}
        >
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center shadow-md shadow-indigo-500/20 shrink-0">
                            <i className="ph-bold ph-arrows-clockwise text-white text-lg" />
                        </div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Software Update</h2>
                            <span className="h-5 px-2 rounded-full inline-flex items-center text-[10px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                v{currentVersion}
                            </span>
                        </div>
                    </div>
                    {!isBusy && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            title="Close (Esc)"
                        >
                            <i className="ph-bold ph-x text-base" />
                        </button>
                    )}
                </div>

                {/* Body */}
                <div className="p-5 space-y-4">
                    {status === 'checking' && (
                        <div className="py-6 flex flex-col items-center justify-center text-center gap-3">
                            <i className="ph-bold ph-spinner-gap text-3xl text-indigo-600 dark:text-indigo-400 animate-spin" />
                            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                Checking GitHub Releases for a newer version…
                            </div>
                        </div>
                    )}

                    {status === 'up-to-date' && (
                        <div className="space-y-4">
                            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-500/40 p-4 flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-emerald-200 dark:bg-emerald-500/20 border border-emerald-400 dark:border-emerald-400/50 flex items-center justify-center shrink-0">
                                    <i className="ph-fill ph-check-circle text-emerald-600 dark:text-emerald-400 text-xl" />
                                </div>
                                <div>
                                    <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                                        You&apos;re up to date!
                                    </div>
                                    <div className="text-[11px] text-emerald-800/90 dark:text-emerald-300/85">
                                        Budgeting Tool v{currentVersion} is the latest available release.
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => void onRecheck()}
                                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition"
                                >
                                    Check Again
                                </button>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    )}

                    {status === 'available' && updateInfo && (
                        <div className="space-y-4">
                            <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/35 border border-indigo-300 dark:border-indigo-500/40 p-3.5 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <i className="ph-bold ph-sparkle text-indigo-600 dark:text-indigo-400 text-lg" />
                                    <div>
                                        <div className="text-xs font-bold text-indigo-950 dark:text-indigo-100">
                                            Budgeting Tool v{updateInfo.version} is available
                                        </div>
                                        {releaseDateLabel && (
                                            <div className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                                                Released {releaseDateLabel}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <span className="h-6 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-mono font-bold bg-indigo-600 text-white">
                                    v{currentVersion} → v{updateInfo.version}
                                </span>
                            </div>

                            {updateInfo.body && updateInfo.body.trim() && (
                                <div className="space-y-1.5">
                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        Release Notes
                                    </div>
                                    <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                                        {updateInfo.body.trim()}
                                    </div>
                                </div>
                            )}

                            {isDirty && (
                                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-500/40 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                                    <i className="ph-bold ph-warning-circle text-amber-600 dark:text-amber-400 text-base shrink-0" />
                                    <span>
                                        You have unsaved changes in <strong>{activeBudgetName}</strong>. Choose <strong>Save &amp; Update</strong> to keep them before restarting.
                                    </span>
                                </div>
                            )}

                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition"
                                >
                                    Later
                                </button>
                                {isDirty ? (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => void onInstall(false)}
                                            className="px-3.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold transition"
                                        >
                                            Update Without Saving
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => void onInstall(true)}
                                            className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 flex items-center gap-1.5 transition"
                                        >
                                            <i className="ph-bold ph-download-simple" /> Save &amp; Update
                                        </button>
                                    </>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => void onInstall(false)}
                                        className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 flex items-center gap-1.5 transition"
                                    >
                                        <i className="ph-bold ph-download-simple" /> Install &amp; Restart
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {(status === 'downloading' || status === 'installing') && (
                        <div className="py-3 space-y-3">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    {status === 'installing'
                                        ? 'Installing update & restarting…'
                                        : `Downloading v${updateInfo?.version ?? ''}…`}
                                </span>
                                <span className="font-mono text-indigo-700 dark:text-indigo-300 font-bold">
                                    {progress?.percent !== null && progress?.percent !== undefined
                                        ? `${progress.percent}%`
                                        : UpdaterService.formatBytes(progress?.downloaded ?? 0)}
                                </span>
                            </div>

                            <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-200"
                                    style={{ width: `${progress?.percent ?? (status === 'installing' ? 100 : 25)}%` }}
                                />
                            </div>

                            {progress && (
                                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 text-right">
                                    {UpdaterService.formatBytes(progress.downloaded)}
                                    {progress.total ? ` / ${UpdaterService.formatBytes(progress.total)}` : ''}
                                </div>
                            )}
                        </div>
                    )}

                    {status === 'error' && (
                        <div className="space-y-4">
                            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/40 p-3.5 flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200">
                                <i className="ph-bold ph-warning-circle text-rose-600 dark:text-rose-400 text-base shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                    <div className="font-bold">Could not complete update check</div>
                                    <div className="text-[11px] text-rose-800/90 dark:text-rose-300/90 break-words">
                                        {errorMessage || 'Unable to reach GitHub Releases.'}
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => void onRecheck()}
                                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition"
                                >
                                    Retry
                                </button>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
