import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type {
    AppSettings,
    BudgetState,
    BudgetSummary,
    LoadedBudget,
    MenuSyncPayload,
    ThemePreference
} from '../types';

const LS_BUDGETS_KEY = 'budgeter.fallback.budgets';
const LS_SETTINGS_KEY = 'budgeter.fallback.settings';

interface LocalBudgetEntry {
    name: string;
    createdAt: string;
    updatedAt: string;
    data: BudgetState;
}

export function isTauriRuntime(): boolean {
    return typeof window !== 'undefined' && Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
}

function readLocalBudgets(): Record<string, LocalBudgetEntry> {
    try {
        return JSON.parse(localStorage.getItem(LS_BUDGETS_KEY) || '{}') as Record<string, LocalBudgetEntry>;
    } catch {
        return {};
    }
}

function writeLocalBudgets(map: Record<string, LocalBudgetEntry>): void {
    localStorage.setItem(LS_BUDGETS_KEY, JSON.stringify(map));
}

function slugify(name: string): string {
    const slug = (name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
    return slug || 'budget';
}

function summaryFromEntry(id: string, entry: LocalBudgetEntry): BudgetSummary {
    const data = entry.data;
    return {
        id,
        name: entry.name || id,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
        grossMonthly: Number(data?.income?.grossMonthly) || 0,
        expenseCount: Array.isArray(data?.expenses) ? data.expenses.length : 0,
        goalCount: Array.isArray(data?.goals) ? data.goals.length : 0,
        groupCount: Array.isArray(data?.groups) ? data.groups.length : 0,
        filePath: `localStorage://${id}.rmap`
    };
}

export const TauriBridge = {
    isDesktop: isTauriRuntime,

    async getBudgetsDir(): Promise<string> {
        if (isTauriRuntime()) {
            return invoke<string>('get_budgets_dir');
        }
        return 'Browser Local Storage (Dev Preview)';
    },

    async listBudgets(): Promise<BudgetSummary[]> {
        if (isTauriRuntime()) {
            return invoke<BudgetSummary[]>('list_budgets');
        }
        const map = readLocalBudgets();
        return Object.entries(map)
            .map(([id, entry]) => summaryFromEntry(id, entry))
            .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    },

    async loadBudget(id: string): Promise<LoadedBudget> {
        if (isTauriRuntime()) {
            return invoke<LoadedBudget>('load_budget', { id });
        }
        const map = readLocalBudgets();
        const entry = map[id];
        if (!entry) throw new Error('Budget not found.');
        return { id, ...entry };
    },

    async saveBudget({ id = null, name, data }: { id?: string | null; name: string; data: BudgetState }): Promise<BudgetSummary> {
        if (isTauriRuntime()) {
            return invoke<BudgetSummary>('save_budget', { id, name, data });
        }
        const map = readLocalBudgets();
        const now = new Date().toISOString();
        let resolvedId = id;
        if (!resolvedId) {
            const base = slugify(name);
            resolvedId = base;
            let n = 2;
            while (map[resolvedId]) {
                resolvedId = `${base}-${n++}`;
            }
        }
        const existing = map[resolvedId];
        map[resolvedId] = {
            name: name.trim(),
            createdAt: existing?.createdAt || now,
            updatedAt: now,
            data
        };
        writeLocalBudgets(map);
        return summaryFromEntry(resolvedId, map[resolvedId]);
    },

    async renameBudget(id: string, newName: string): Promise<BudgetSummary> {
        if (isTauriRuntime()) {
            return invoke<BudgetSummary>('rename_budget', { id, newName });
        }
        const map = readLocalBudgets();
        const entry = map[id];
        if (!entry) throw new Error('Budget not found.');
        entry.name = newName.trim();
        entry.updatedAt = new Date().toISOString();
        writeLocalBudgets(map);
        return summaryFromEntry(id, entry);
    },

    async duplicateBudget(id: string, newName: string): Promise<BudgetSummary> {
        if (isTauriRuntime()) {
            return invoke<BudgetSummary>('duplicate_budget', { id, newName });
        }
        const loaded = await this.loadBudget(id);
        return this.saveBudget({
            id: null,
            name: (newName && newName.trim()) ? newName.trim() : `${loaded.name} (Copy)`,
            data: JSON.parse(JSON.stringify(loaded.data)) as BudgetState
        });
    },

    async deleteBudget(id: string): Promise<void> {
        if (isTauriRuntime()) {
            return invoke<void>('delete_budget', { id });
        }
        const map = readLocalBudgets();
        delete map[id];
        writeLocalBudgets(map);
    },

    async getAppSettings(): Promise<AppSettings> {
        if (isTauriRuntime()) {
            return invoke<AppSettings>('get_app_settings');
        }
        try {
            const parsed = JSON.parse(localStorage.getItem(LS_SETTINGS_KEY) || '{}') as Partial<AppSettings>;
            const theme: ThemePreference = parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'system'
                ? parsed.theme
                : 'system';
            return { theme, lastBudgetId: parsed.lastBudgetId ?? null };
        } catch {
            return { theme: 'system', lastBudgetId: null };
        }
    },

    async saveAppSettings(settings: AppSettings): Promise<void> {
        if (isTauriRuntime()) {
            return invoke<void>('save_app_settings', { settings });
        }
        localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
    },

    async setWindowTheme(theme: ThemePreference): Promise<void> {
        if (isTauriRuntime()) {
            try {
                await invoke('set_window_theme', { theme });
            } catch {
                // Ignore if window not ready
            }
        }
    },

    async setWindowTitle(title: string): Promise<void> {
        document.title = title;
        if (isTauriRuntime()) {
            try {
                await getCurrentWindow().setTitle(title);
            } catch {
                // Ignore
            }
        }
    },

    async syncMenuState(payload: MenuSyncPayload): Promise<void> {
        if (isTauriRuntime()) {
            try {
                await invoke('sync_menu_state', { payload });
            } catch {
                // Ignore
            }
        }
    },

    async setDirtyState(isDirty: boolean): Promise<void> {
        if (isTauriRuntime()) {
            try {
                await invoke('set_dirty_state', { isDirty });
            } catch {
                // Ignore
            }
        }
    },

    async confirmCloseWindow(): Promise<void> {
        if (isTauriRuntime()) {
            await invoke('confirm_close_window');
        }
    },

    async readClipboardText(): Promise<string> {
        if (isTauriRuntime()) {
            try {
                return await invoke<string>('read_clipboard_text');
            } catch {
                return '';
            }
        }
        try {
            if (navigator.clipboard && navigator.clipboard.readText) {
                return await navigator.clipboard.readText();
            }
        } catch {
            // Clipboard permission denied in browser fallback
        }
        return '';
    },

    async writeClipboardText(text: string): Promise<boolean> {
        if (isTauriRuntime()) {
            try {
                await invoke('write_clipboard_text', { text });
                return true;
            } catch {
                return false;
            }
        }
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch {
            // Ignore
        }
        return false;
    },

    async onMenuAction(handler: (actionId: string) => void): Promise<() => void> {
        if (!isTauriRuntime()) return () => {};
        return listen<string>('menu-action', (event) => {
            if (typeof event.payload === 'string') {
                handler(event.payload);
            }
        });
    },

    async onWindowCloseRequested(handler: () => void): Promise<() => void> {
        if (!isTauriRuntime()) return () => {};
        return listen('window-close-requested', () => handler());
    },

    async getAppVersion(): Promise<string> {
        if (isTauriRuntime()) {
            try {
                return await invoke<string>('get_app_version');
            } catch {
                return '1.0.0';
            }
        }
        return '1.0.0';
    },

    async getScaleFactor(): Promise<number> {
        if (isTauriRuntime()) {
            try {
                const factor = await getCurrentWindow().scaleFactor();
                if (Number.isFinite(factor) && factor > 0) return factor;
            } catch {
                // Fall back to browser devicePixelRatio
            }
        }
        return (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
    },

    async onScaleChanged(handler: (scaleFactor: number) => void): Promise<() => void> {
        if (!isTauriRuntime()) return () => {};
        try {
            return await getCurrentWindow().onScaleChanged(({ payload }) => {
                if (Number.isFinite(payload.scaleFactor) && payload.scaleFactor > 0) {
                    handler(payload.scaleFactor);
                }
            });
        } catch {
            return () => {};
        }
    }
};
