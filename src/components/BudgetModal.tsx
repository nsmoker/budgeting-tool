import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BudgetModalMode, BudgetSummary } from '../types';
import { Utils } from '../utils';

interface BudgetModalProps {
    isOpen: boolean;
    mode: BudgetModalMode;
    budgets: BudgetSummary[];
    budgetsDir: string;
    activeBudgetId: string | null;
    activeBudgetName: string;
    isDirty: boolean;
    loading: boolean;
    onClose: () => void;
    onSaveCurrent: () => Promise<void>;
    onSaveAs: (name: string) => Promise<void>;
    onSaveOverwrite: (target: BudgetSummary) => Promise<void>;
    onLoadBudget: (id: string) => Promise<void>;
    onCreateBudget: (name: string, template: 'blank' | 'sample') => Promise<void>;
    onRenameBudget: (id: string, newName: string) => Promise<void>;
    onDuplicateBudget: (id: string) => Promise<void>;
    onDeleteBudget: (id: string) => Promise<void>;
    onTriggerLegacyImport: () => void;
}

type PendingAction =
    | { type: 'load'; id: string; name: string }
    | { type: 'create'; name: string; template: 'blank' | 'sample' };

export const BudgetModal: React.FC<BudgetModalProps> = ({
    isOpen,
    mode,
    budgets,
    budgetsDir,
    activeBudgetId,
    activeBudgetName,
    isDirty,
    loading,
    onClose,
    onSaveCurrent,
    onSaveAs,
    onSaveOverwrite,
    onLoadBudget,
    onCreateBudget,
    onRenameBudget,
    onDuplicateBudget,
    onDeleteBudget,
    onTriggerLegacyImport
}) => {
    const [activeTab, setActiveTab] = useState<'manage' | 'create'>(mode === 'open' ? 'manage' : 'create');
    const [search, setSearch] = useState('');
    const [newName, setNewName] = useState('');
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [renameDraft, setRenameDraft] = useState('');
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [confirmOverwriteId, setConfirmOverwriteId] = useState<string | null>(null);
    const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
    const nameInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setActiveTab(mode === 'open' ? 'manage' : 'create');
        setSearch('');
        setRenamingId(null);
        setConfirmDeleteId(null);
        setConfirmOverwriteId(null);
        setPendingAction(null);
        if (mode === 'save-as') {
            setNewName(`${activeBudgetName} (Copy)`);
        } else if (mode === 'new') {
            setNewName('');
        } else {
            setNewName('');
        }
    }, [isOpen, mode, activeBudgetName]);

    useEffect(() => {
        if (isOpen && activeTab === 'create') {
            const t = setTimeout(() => {
                nameInputRef.current?.focus();
                if (mode === 'save-as') nameInputRef.current?.select();
            }, 30);
            return () => clearTimeout(t);
        }
    }, [isOpen, activeTab, mode]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (pendingAction) {
                    setPendingAction(null);
                } else {
                    onClose();
                }
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, pendingAction, onClose]);

    const filteredBudgets = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return budgets;
        return budgets.filter(b => b.name.toLowerCase().includes(q) || b.id.toLowerCase().includes(q));
    }, [budgets, search]);

    if (!isOpen) return null;

    const executePending = async (saveFirst: boolean) => {
        if (!pendingAction) return;
        const act = pendingAction;
        setPendingAction(null);
        if (saveFirst) {
            await onSaveCurrent();
        }
        if (act.type === 'load') {
            await onLoadBudget(act.id);
        } else {
            await onCreateBudget(act.name, act.template);
        }
    };

    const requestLoad = (b: BudgetSummary) => {
        if (b.id === activeBudgetId && !isDirty) {
            onClose();
            return;
        }
        if (isDirty) {
            setPendingAction({ type: 'load', id: b.id, name: b.name });
        } else {
            void onLoadBudget(b.id);
        }
    };

    const requestCreate = (template: 'blank' | 'sample') => {
        const clean = newName.trim() || (template === 'blank' ? 'New Budget' : 'Sample Budget');
        if (isDirty) {
            setPendingAction({ type: 'create', name: clean, template });
        } else {
            void onCreateBudget(clean, template);
        }
    };

    const handleSaveAsSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const clean = newName.trim();
        if (!clean) return;
        await onSaveAs(clean);
    };

    const commitRename = async (id: string) => {
        const clean = renameDraft.trim();
        if (!clean) {
            setRenamingId(null);
            return;
        }
        await onRenameBudget(id, clean);
        setRenamingId(null);
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
                {/* Modal Header */}
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center shadow-md shadow-indigo-500/20">
                            <i className="ph-bold ph-folders text-white text-lg" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Manage Budgets</h2>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        title="Close (Esc)"
                    >
                        <i className="ph-bold ph-x text-base" />
                    </button>
                </div>

                {/* Current Active Budget Status Strip */}
                <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                        <span className="text-slate-500 dark:text-slate-400">Currently open:</span>
                        <span className="font-bold text-slate-900 dark:text-white truncate">{activeBudgetName}</span>
                        {isDirty ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-[10px] font-bold">
                                Unsaved Changes
                            </span>
                        ) : (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 text-[10px] font-bold">
                                Saved
                            </span>
                        )}
                    </div>
                    {isDirty && (
                        <button
                            type="button"
                            onClick={() => void onSaveCurrent()}
                            className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1 transition"
                        >
                            <i className="ph-bold ph-floppy-disk" /> Save Now
                        </button>
                    )}
                </div>

                {/* Unsaved Changes Confirmation Banner */}
                {pendingAction && (
                    <div className="mx-5 mt-4 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-500/50 p-3.5 space-y-2.5 text-xs">
                        <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                            <i className="ph-bold ph-warning-circle text-amber-600 dark:text-amber-400 text-base shrink-0 mt-0.5" />
                            <div>
                                <div className="font-bold">You have unsaved changes in &quot;{activeBudgetName}&quot;</div>
                                <div className="text-[11px] text-amber-800/90 dark:text-amber-300/90">
                                    {pendingAction.type === 'load'
                                        ? `Save your changes before opening "${pendingAction.name}"?`
                                        : `Save your changes before creating "${pendingAction.name}"?`}
                                </div>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setPendingAction(null)}
                                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => void executePending(false)}
                                className="px-3 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 border border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200 font-semibold transition"
                            >
                                Discard Changes
                            </button>
                            <button
                                type="button"
                                onClick={() => void executePending(true)}
                                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition"
                            >
                                Save &amp; Continue
                            </button>
                        </div>
                    </div>
                )}

                {/* Mode Tabs */}
                <div className="px-5 pt-4 flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setActiveTab('manage')}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                            activeTab === 'manage'
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                    >
                        <i className="ph-bold ph-folder-open" />
                        Saved Budgets ({budgets.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('create')}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                            activeTab === 'create'
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                    >
                        <i className="ph-bold ph-plus-circle" />
                        New / Save As
                    </button>
                </div>

                {/* Modal Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    {activeTab === 'create' ? (
                        <div className="space-y-4">
                            <form onSubmit={(e) => void handleSaveAsSubmit(e)} className="space-y-3">
                                <div>
                                    <label htmlFor="budget-new-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                        Budget Name
                                    </label>
                                    <input
                                        id="budget-new-name"
                                        ref={nameInputRef}
                                        type="text"
                                        value={newName}
                                        onChange={(e) => setNewName(e.target.value)}
                                        placeholder="e.g. 2026 Family Plan, Retirement Scenario..."
                                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none transition"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                                    <button
                                        type="submit"
                                        disabled={!newName.trim()}
                                        className="rounded-xl border border-indigo-400 dark:border-indigo-500/50 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 disabled:opacity-40 disabled:pointer-events-none p-3.5 text-left space-y-1 transition"
                                    >
                                        <div className="text-xs font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                                            <i className="ph-bold ph-floppy-disk-back text-indigo-600 dark:text-indigo-400 text-base" />
                                            Save Current As
                                        </div>
                                        <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80">
                                            Saves your current plan under this new name.
                                        </p>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => requestCreate('blank')}
                                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-800/80 p-3.5 text-left space-y-1 transition"
                                    >
                                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                            <i className="ph-bold ph-file-plus text-emerald-600 dark:text-emerald-400 text-base" />
                                            Start Blank Budget
                                        </div>
                                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                            Clean minimal starter with basic rent &amp; emergency goal.
                                        </p>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => requestCreate('sample')}
                                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-800/80 p-3.5 text-left space-y-1 transition"
                                    >
                                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                            <i className="ph-bold ph-sparkle text-amber-600 dark:text-amber-400 text-base" />
                                            Start From Example
                                        </div>
                                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                            Full sample roadmap with debt bills, 401(k) &amp; steps.
                                        </p>
                                    </button>
                                </div>
                            </form>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {budgets.length > 3 && (
                                <div className="relative">
                                    <i className="ph-bold ph-magnifying-glass absolute left-3 top-2.5 text-slate-400 text-sm" />
                                    <input
                                        type="text"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        placeholder="Filter saved budgets..."
                                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
                                    />
                                </div>
                            )}

                            {loading ? (
                                <div className="py-10 text-center text-xs text-slate-500">Loading budgets...</div>
                            ) : filteredBudgets.length === 0 ? (
                                <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl py-10 px-4 text-center space-y-2">
                                    <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                                        {budgets.length === 0 ? 'No saved budgets yet' : 'No matching budgets'}
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Create a new budget or save your current plan to get started.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('create')}
                                        className="mt-1 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                    >
                                        <i className="ph-bold ph-plus" /> Create Budget
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    {filteredBudgets.map(b => {
                                        const isActive = b.id === activeBudgetId;
                                        const isRenaming = renamingId === b.id;
                                        const isDeleting = confirmDeleteId === b.id;
                                        const isOverwriting = confirmOverwriteId === b.id;

                                        return (
                                            <div
                                                key={b.id}
                                                className={`rounded-xl border p-3.5 transition ${
                                                    isActive
                                                        ? 'border-indigo-400 dark:border-indigo-500/60 bg-indigo-50/60 dark:bg-indigo-950/25'
                                                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-slate-300 dark:hover:border-slate-700'
                                                }`}
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex-1 min-w-[200px]">
                                                        {isRenaming ? (
                                                            <form
                                                                onSubmit={(e) => {
                                                                    e.preventDefault();
                                                                    void commitRename(b.id);
                                                                }}
                                                                className="flex items-center gap-1.5"
                                                            >
                                                                <input
                                                                    type="text"
                                                                    value={renameDraft}
                                                                    onChange={(e) => setRenameDraft(e.target.value)}
                                                                    autoFocus
                                                                    className="flex-1 bg-white dark:bg-slate-900 border border-indigo-400 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900 dark:text-white outline-none"
                                                                />
                                                                <button
                                                                    type="submit"
                                                                    className="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold"
                                                                >
                                                                    Save
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setRenamingId(null)}
                                                                    className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px]"
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </form>
                                                        ) : (
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <span className="text-sm font-bold text-slate-900 dark:text-white">{b.name}</span>
                                                                {isActive && (
                                                                    <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                                                                        Active
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}

                                                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                                                            <span>{Utils.formatCurrency(b.grossMonthly)}/mo gross</span>
                                                            <span>•</span>
                                                            <span className="font-sans">{b.expenseCount} {b.expenseCount === 1 ? 'bill' : 'bills'}</span>
                                                            <span>•</span>
                                                            <span className="font-sans">{b.goalCount} {b.goalCount === 1 ? 'goal' : 'goals'}</span>
                                                            <span>•</span>
                                                            <span className="font-sans">Updated {Utils.formatModifiedDate(b.updatedAt)}</span>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        {!isActive && (
                                                            <button
                                                                type="button"
                                                                onClick={() => requestLoad(b)}
                                                                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
                                                            >
                                                                Load
                                                            </button>
                                                        )}
                                                        {isActive ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => void onSaveCurrent()}
                                                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                                                            >
                                                                Save Here
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setConfirmDeleteId(null);
                                                                    setConfirmOverwriteId(isOverwriting ? null : b.id);
                                                                }}
                                                                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-indigo-400 text-slate-700 dark:text-slate-300 text-xs font-medium transition"
                                                                title="Overwrite this budget file with your current plan"
                                                            >
                                                                Save Over
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setRenamingId(b.id);
                                                                setRenameDraft(b.name);
                                                                setConfirmDeleteId(null);
                                                                setConfirmOverwriteId(null);
                                                            }}
                                                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
                                                            title="Rename Budget"
                                                        >
                                                            <i className="ph-bold ph-pencil-simple text-sm" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => void onDuplicateBudget(b.id)}
                                                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
                                                            title="Duplicate Budget"
                                                        >
                                                            <i className="ph-bold ph-copy text-sm" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setConfirmOverwriteId(null);
                                                                setConfirmDeleteId(isDeleting ? null : b.id);
                                                            }}
                                                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-100/70 dark:hover:bg-rose-950/50 transition"
                                                            title="Delete Budget"
                                                        >
                                                            <i className="ph-bold ph-trash text-sm" />
                                                        </button>
                                                    </div>
                                                </div>

                                                {isOverwriting && (
                                                    <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                                                        <span className="text-amber-800 dark:text-amber-300 font-medium">
                                                            Replace &quot;{b.name}&quot; with your currently open plan?
                                                        </span>
                                                        <div className="flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => setConfirmOverwriteId(null)}
                                                                className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
                                                            >
                                                                Cancel
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setConfirmOverwriteId(null);
                                                                    void onSaveOverwrite(b);
                                                                }}
                                                                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold"
                                                            >
                                                                Overwrite
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}

                                                {isDeleting && (
                                                    <div className="mt-2.5 pt-2.5 border-t border-rose-200 dark:border-rose-900/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                                                        <span className="text-rose-700 dark:text-rose-300 font-medium">
                                                            Permanently delete &quot;{b.name}&quot;?
                                                        </span>
                                                        <div className="flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => setConfirmDeleteId(null)}
                                                                className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
                                                            >
                                                                Cancel
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setConfirmDeleteId(null);
                                                                    void onDeleteBudget(b.id);
                                                                }}
                                                                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                                                            >
                                                                Delete
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Modal Footer */}
                <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-1.5 min-w-0 max-w-md" title={budgetsDir}>
                        <i className="ph-bold ph-hard-drives shrink-0 text-slate-400" />
                        <span className="truncate font-mono">{budgetsDir}</span>
                    </div>
                    <button
                        type="button"
                        onClick={onTriggerLegacyImport}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-indigo-400 text-slate-700 dark:text-slate-300 font-medium inline-flex items-center gap-1 transition shrink-0"
                        title="Import an older .rmap file into your managed budgets folder"
                    >
                        <i className="ph-bold ph-upload-simple" /> Import Legacy .rmap
                    </button>
                </div>
            </div>
        </div>
    );
};
