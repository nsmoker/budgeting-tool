import React from 'react';
import type { ThemePreference } from '../types';

interface HeaderProps {
    activeBudgetName: string;
    activeBudgetId: string | null;
    isDirty: boolean;
    canUndo: boolean;
    canRedo: boolean;
    themePreference: ThemePreference;
    availableUpdateVersion: string | null;
    onSave: () => void;
    onOpenBudgets: () => void;
    onOpenUpdateModal: () => void;
    onUndo: () => void;
    onRedo: () => void;
    onDistributeEvenly: () => void;
    onSetTheme: (pref: ThemePreference) => void;
}

export const Header: React.FC<HeaderProps> = ({
    activeBudgetName,
    activeBudgetId,
    isDirty,
    canUndo,
    canRedo,
    themePreference,
    availableUpdateVersion,
    onSave,
    onOpenBudgets,
    onOpenUpdateModal,
    onUndo,
    onRedo,
    onDistributeEvenly,
    onSetTheme
}) => {
    const canSave = isDirty || !activeBudgetId;

    const themeBtnClass = (pref: ThemePreference) =>
        themePreference === pref
            ? 'px-2 py-1 rounded-md font-semibold flex items-center gap-1 transition bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-sm'
            : 'px-2 py-1 rounded-md font-medium flex items-center gap-1 transition text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white';

    return (
        <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 transition-colors">
            <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-indigo-500/20 shrink-0">
                        <i className="ph-bold ph-mountains text-white text-xl" />
                    </div>
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                            Budgeting Tool
                        </h1>
                        <button
                            type="button"
                            onClick={onOpenBudgets}
                            className="h-6 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-semibold leading-none whitespace-nowrap bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-500/35 transition max-w-[220px]"
                            title="Switch, create, or manage saved budgets (Cmd/Ctrl+O)"
                        >
                            <i className="ph-bold ph-folder-open text-indigo-600 dark:text-indigo-400 text-xs shrink-0" />
                            <span className="truncate">{activeBudgetName || 'My Budget'}</span>
                            {isDirty && (
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" title="Unsaved changes" />
                            )}
                        </button>
                        <span className="h-6 px-2.5 rounded-full hidden md:inline-flex items-center text-[11px] font-medium leading-none whitespace-nowrap bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                            Estimation Tool Only
                        </span>
                        {availableUpdateVersion && (
                            <button
                                type="button"
                                onClick={onOpenUpdateModal}
                                className="h-6 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-semibold leading-none whitespace-nowrap bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-500/40 transition"
                                title="A newer version is ready to install"
                            >
                                <i className="ph-bold ph-arrow-circle-up text-xs" />
                                <span>Update v{availableUpdateVersion}</span>
                            </button>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {/* Save & Load/Manage Budgets Controls */}
                    <button
                        type="button"
                        onClick={onSave}
                        disabled={!canSave}
                        className={canSave
                            ? 'px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-600/20 transition'
                            : 'px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30 text-xs font-semibold flex items-center gap-1.5 opacity-80 transition'}
                        title="Save current budget (Cmd/Ctrl+S)"
                    >
                        <i className={canSave ? 'ph-bold ph-floppy-disk' : 'ph-bold ph-check'} />
                        <span>{canSave ? 'Save' : 'Saved'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={onOpenBudgets}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
                        title="Load, Save As, or Create budgets (Cmd/Ctrl+O)"
                    >
                        <i className="ph-bold ph-folders text-indigo-600 dark:text-indigo-400" />
                        <span>Budgets</span>
                    </button>

                    <div className="h-5 w-px bg-slate-300 dark:bg-slate-800 mx-0.5 hidden sm:block" />

                    {/* Undo / Redo */}
                    <div className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-0.5">
                        <button
                            type="button"
                            onClick={onUndo}
                            disabled={!canUndo}
                            className="px-2.5 py-1 rounded-md hover:bg-white dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none text-slate-700 dark:text-slate-300 text-xs font-medium flex items-center gap-1 transition"
                            title="Undo (Cmd/Ctrl+Z)"
                        >
                            <i className="ph-bold ph-arrow-u-up-left text-indigo-600 dark:text-indigo-400" />
                            <span className="hidden sm:inline">Undo</span>
                        </button>
                        <div className="w-px h-4 bg-slate-300 dark:bg-slate-700" />
                        <button
                            type="button"
                            onClick={onRedo}
                            disabled={!canRedo}
                            className="px-2.5 py-1 rounded-md hover:bg-white dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none text-slate-700 dark:text-slate-300 text-xs font-medium flex items-center gap-1 transition"
                            title="Redo (Cmd/Ctrl+Shift+Z)"
                        >
                            <i className="ph-bold ph-arrow-u-up-right text-indigo-600 dark:text-indigo-400" />
                            <span className="hidden sm:inline">Redo</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={onDistributeEvenly}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 transition"
                        title="Split extra monthly money equally between goals inside each step"
                    >
                        <i className="ph ph-scales text-emerald-600 dark:text-emerald-400" />
                        <span className="hidden lg:inline">Split Evenly Within Steps</span>
                        <span className="lg:hidden">Split Evenly</span>
                    </button>

                    <div className="h-5 w-px bg-slate-300 dark:bg-slate-800 mx-0.5 hidden sm:block" />

                    {/* 3-Way Theme Control (Auto/System | Light | Dark) */}
                    <div
                        role="group"
                        aria-label="Theme preference"
                        className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-0.5 text-xs"
                    >
                        <button
                            type="button"
                            onClick={() => onSetTheme('system')}
                            aria-pressed={themePreference === 'system'}
                            className={themeBtnClass('system')}
                            title="Follow OS / System Theme"
                        >
                            <i className="ph-bold ph-desktop" />
                            <span className="hidden xl:inline">Auto</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => onSetTheme('light')}
                            aria-pressed={themePreference === 'light'}
                            className={themeBtnClass('light')}
                            title="Always Light Theme"
                        >
                            <i className="ph-bold ph-sun" />
                            <span className="hidden xl:inline">Light</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => onSetTheme('dark')}
                            aria-pressed={themePreference === 'dark'}
                            className={themeBtnClass('dark')}
                            title="Always Dark Theme"
                        >
                            <i className="ph-bold ph-moon" />
                            <span className="hidden xl:inline">Dark</span>
                        </button>
                    </div>
                </div>
            </div>
        </header>
    );
};
