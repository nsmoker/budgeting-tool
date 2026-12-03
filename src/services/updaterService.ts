import { check, type Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { isTauriRuntime } from './tauriBridge';

export interface AvailableUpdateInfo {
    version: string;
    currentVersion: string;
    date?: string;
    body?: string;
    raw: Update;
}

export interface DownloadProgress {
    downloaded: number;
    total: number | null;
    percent: number | null;
}

export const UpdaterService = {
    async checkForUpdate(): Promise<AvailableUpdateInfo | null> {
        if (!isTauriRuntime()) {
            throw new Error('In-app updates are only available in the desktop app.');
        }

        const update = await check();
        if (!update) {
            return null;
        }

        return {
            version: update.version,
            currentVersion: update.currentVersion,
            date: update.date,
            body: update.body,
            raw: update
        };
    },

    async downloadAndInstall(
        update: AvailableUpdateInfo,
        onProgress?: (progress: DownloadProgress) => void
    ): Promise<void> {
        let downloaded = 0;
        let total: number | null = null;

        await update.raw.downloadAndInstall((event) => {
            if (event.event === 'Started') {
                total = event.data.contentLength ?? null;
                downloaded = 0;
                onProgress?.({
                    downloaded,
                    total,
                    percent: total && total > 0 ? 0 : null
                });
            } else if (event.event === 'Progress') {
                downloaded += event.data.chunkLength;
                const percent = total && total > 0
                    ? Math.min(100, Math.round((downloaded / total) * 100))
                    : null;
                onProgress?.({ downloaded, total, percent });
            } else if (event.event === 'Finished') {
                onProgress?.({
                    downloaded: total ?? downloaded,
                    total,
                    percent: 100
                });
            }
        });

        await relaunch();
    },

    formatBytes(bytes: number): string {
        if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
        const units = ['B', 'KB', 'MB', 'GB'];
        let val = bytes;
        let idx = 0;
        while (val >= 1024 && idx < units.length - 1) {
            val /= 1024;
            idx++;
        }
        return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
    }
};
