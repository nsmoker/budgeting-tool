import type { EffectiveTheme, ThemePreference } from '../types';
import { TauriBridge } from './tauriBridge';

const LS_THEME_KEY = 'budgeter.theme';

type ThemeListener = (payload: { preference: ThemePreference; effective: EffectiveTheme }) => void;

export const ThemeService = {
    preference: 'system' as ThemePreference,
    _mediaQuery: null as MediaQueryList | null,
    _listeners: new Set<ThemeListener>(),
    _initialized: false,

    init(initialPreference: ThemePreference = 'system'): void {
        this.preference = this._normalize(initialPreference);
        if (!this._initialized && typeof window !== 'undefined' && window.matchMedia) {
            this._initialized = true;
            this._mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
            const onOsChange = () => {
                if (this.preference === 'system') {
                    this._applyDomClass();
                    this._notify();
                }
            };
            if (this._mediaQuery.addEventListener) {
                this._mediaQuery.addEventListener('change', onOsChange);
            }
        }
        this._applyDomClass();
        void this._syncStorageAndWindow(false);
        this._notify();
    },

    _normalize(pref: unknown): ThemePreference {
        return pref === 'light' || pref === 'dark' || pref === 'system' ? pref : 'system';
    },

    isDark(): boolean {
        if (this.preference === 'dark') return true;
        if (this.preference === 'light') return false;
        return Boolean(this._mediaQuery ? this._mediaQuery.matches : true);
    },

    getPreference(): ThemePreference {
        return this.preference;
    },

    setPreference(pref: ThemePreference, { persist = true }: { persist?: boolean } = {}): void {
        const next = this._normalize(pref);
        this.preference = next;
        this._applyDomClass();
        void this._syncStorageAndWindow(persist);
        this._notify();
    },

    subscribe(fn: ThemeListener): () => void {
        this._listeners.add(fn);
        return () => this._listeners.delete(fn);
    },

    _applyDomClass(): void {
        const dark = this.isDark();
        if (typeof document !== 'undefined') {
            document.documentElement.classList.toggle('dark', dark);
        }
    },

    async _syncStorageAndWindow(persistSettings: boolean): Promise<void> {
        try {
            localStorage.setItem(LS_THEME_KEY, this.preference);
        } catch {
            // Ignore
        }
        await TauriBridge.setWindowTheme(this.preference);
        if (persistSettings) {
            try {
                const existing = await TauriBridge.getAppSettings();
                await TauriBridge.saveAppSettings({
                    ...existing,
                    theme: this.preference
                });
            } catch {
                // Ignore
            }
        }
    },

    _notify(): void {
        const effective: EffectiveTheme = this.isDark() ? 'dark' : 'light';
        this._listeners.forEach(fn => fn({ preference: this.preference, effective }));
    }
};
