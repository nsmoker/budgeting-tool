import { useCallback, useEffect, useRef, useState } from 'react';
import { BLANK_STATE, DEFAULT_STATE } from '../constants';
import { FinanceEngine } from '../finance';
import { ClipboardService } from '../services/clipboardService';
import { TauriBridge } from '../services/tauriBridge';
import { ThemeService } from '../services/themeService';
import { ToastService } from '../services/toastService';
import { UpdaterService, type AvailableUpdateInfo, type DownloadProgress } from '../services/updaterService';
import { BudgetStore } from '../store';
import type { UpdateModalStatus } from '../components/UpdateModal';
import type {
    BudgetModalMode,
    BudgetSummary,
    EffectiveTheme,
    ExpenseItem,
    GoalItem,
    IncomeConfig,
    SelectedNode,
    ThemePreference
} from '../types';
import { Utils } from '../utils';
import type { ContextMenuState } from '../components/ContextMenu';
import { useDragDrop } from './useDragDrop';

export function useBudgetApp() {
    const storeRef = useRef<BudgetStore | null>(null);
    if (!storeRef.current) {
        storeRef.current = new BudgetStore(DEFAULT_STATE);
    }
    const store = storeRef.current;

    const [, setTick] = useState(0);
    const [themePreference, setThemePreference] = useState<ThemePreference>(() => ThemeService.getPreference());
    const [effectiveTheme, setEffectiveTheme] = useState<EffectiveTheme>(() => ThemeService.isDark() ? 'dark' : 'light');

    const [modalOpen, setModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState<BudgetModalMode>('open');
    const [budgets, setBudgets] = useState<BudgetSummary[]>([]);
    const [budgetsDir, setBudgetsDir] = useState('');
    const [budgetsLoading, setBudgetsLoading] = useState(false);
    const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

    // Software updater state
    const [appVersion, setAppVersion] = useState('1.0.0');
    const [updateModalOpen, setUpdateModalOpen] = useState(false);
    const [updateStatus, setUpdateStatus] = useState<UpdateModalStatus>('idle');
    const [updateInfo, setUpdateInfo] = useState<AvailableUpdateInfo | null>(null);
    const [updateProgress, setUpdateProgress] = useState<DownloadProgress | null>(null);
    const [updateError, setUpdateError] = useState<string | null>(null);

    const legacyImportInputRef = useRef<HTMLInputElement | null>(null);
    const dropPreview = useDragDrop(store);

    // Subscribe to BudgetStore updates & sync native window / menu state
    useEffect(() => {
        const syncNativeChrome = () => {
            const name = store.activeBudgetName || 'Budgeting Tool';
            void TauriBridge.setWindowTitle(`${name}${store.isDirty ? ' •' : ''} — Budgeting Tool`);
            void TauriBridge.setDirtyState(store.isDirty);
            void TauriBridge.syncMenuState({
                canUndo: store.canUndo() || modalOpen,
                canRedo: store.canRedo() || modalOpen,
                hasSelection: !modalOpen && Boolean(store.getSelectedNode()),
                canSave: true,
                theme: ThemeService.getPreference()
            });
        };

        const unsubStore = store.subscribe(() => {
            setTick(t => t + 1);
            syncNativeChrome();
        });

        const unsubTheme = ThemeService.subscribe(({ preference, effective }) => {
            setThemePreference(preference);
            setEffectiveTheme(effective);
            syncNativeChrome();
        });

        syncNativeChrome();
        return () => {
            unsubStore();
            unsubTheme();
        };
    }, [store, modalOpen]);

    const persistLastBudgetId = useCallback(async (id: string | null) => {
        try {
            const current = await TauriBridge.getAppSettings();
            await TauriBridge.saveAppSettings({ ...current, lastBudgetId: id });
        } catch {
            // Ignore
        }
    }, []);

    const refreshBudgetsList = useCallback(async () => {
        setBudgetsLoading(true);
        try {
            const [list, dir] = await Promise.all([
                TauriBridge.listBudgets(),
                TauriBridge.getBudgetsDir()
            ]);
            setBudgets(list);
            setBudgetsDir(dir);
            return list;
        } catch (err) {
            ToastService.show(err instanceof Error ? err.message : 'Failed to list saved budgets', 'error');
            return [];
        } finally {
            setBudgetsLoading(false);
        }
    }, []);

    const openBudgetsModal = useCallback(async (mode: BudgetModalMode = 'open') => {
        setModalMode(mode);
        setModalOpen(true);
        await refreshBudgetsList();
    }, [refreshBudgetsList]);

    const handleSaveCurrent = useCallback(async () => {
        try {
            const summary = await TauriBridge.saveBudget({
                id: store.activeBudgetId,
                name: store.activeBudgetName || 'My Budget',
                data: store.getSerializableState()
            });
            store.markSaved({ id: summary.id, name: summary.name });
            await persistLastBudgetId(summary.id);
            ToastService.show(`Saved "${summary.name}"`, 'success');
            if (modalOpen) await refreshBudgetsList();
        } catch (err) {
            ToastService.show(err instanceof Error ? err.message : 'Failed to save budget', 'error');
        }
    }, [store, persistLastBudgetId, modalOpen, refreshBudgetsList]);

    const handleSaveAs = useCallback(async (name: string) => {
        try {
            const summary = await TauriBridge.saveBudget({
                id: null,
                name,
                data: store.getSerializableState()
            });
            store.markSaved({ id: summary.id, name: summary.name });
            await persistLastBudgetId(summary.id);
            await refreshBudgetsList();
            setModalOpen(false);
            ToastService.show(`Saved new budget "${summary.name}"`, 'success');
        } catch (err) {
            ToastService.show(err instanceof Error ? err.message : 'Failed to save budget', 'error');
        }
    }, [store, persistLastBudgetId, refreshBudgetsList]);

    const handleSaveOverwrite = useCallback(async (target: BudgetSummary) => {
        try {
            const summary = await TauriBridge.saveBudget({
                id: target.id,
                name: target.name,
                data: store.getSerializableState()
            });
            store.markSaved({ id: summary.id, name: summary.name });
            await persistLastBudgetId(summary.id);
            await refreshBudgetsList();
            setModalOpen(false);
            ToastService.show(`Saved over "${summary.name}"`, 'success');
        } catch (err) {
            ToastService.show(err instanceof Error ? err.message : 'Failed to save budget', 'error');
        }
    }, [store, persistLastBudgetId, refreshBudgetsList]);

    const handleLoadBudget = useCallback(async (id: string) => {
        try {
            const loaded = await TauriBridge.loadBudget(id);
            store.replaceState(loaded.data, {
                meta: { id: loaded.id, name: loaded.name },
                resetHistory: true,
                markClean: true,
                source: 'load'
            });
            await persistLastBudgetId(loaded.id);
            setModalOpen(false);
            ToastService.show(`Loaded "${loaded.name}"`, 'success');
        } catch (err) {
            ToastService.show(err instanceof Error ? err.message : 'Failed to load budget', 'error');
        }
    }, [store, persistLastBudgetId]);

    const handleCreateBudget = useCallback(async (name: string, template: 'blank' | 'sample') => {
        try {
            const baseState = Utils.deepClone(template === 'blank' ? BLANK_STATE : DEFAULT_STATE);
            const summary = await TauriBridge.saveBudget({
                id: null,
                name,
                data: baseState
            });
            store.replaceState(baseState, {
                meta: { id: summary.id, name: summary.name },
                resetHistory: true,
                markClean: true,
                source: 'new'
            });
            await persistLastBudgetId(summary.id);
            await refreshBudgetsList();
            setModalOpen(false);
            ToastService.show(`Created "${summary.name}"`, 'success');
        } catch (err) {
            ToastService.show(err instanceof Error ? err.message : 'Failed to create budget', 'error');
        }
    }, [store, persistLastBudgetId, refreshBudgetsList]);

    const handleRenameBudget = useCallback(async (id: string, newName: string) => {
        try {
            const updated = await TauriBridge.renameBudget(id, newName);
            if (store.activeBudgetId === id) {
                store.setActiveBudgetMeta({ id: updated.id, name: updated.name }, { markClean: !store.isDirty });
                await persistLastBudgetId(updated.id);
            }
            await refreshBudgetsList();
            ToastService.show(`Renamed budget to "${updated.name}"`, 'success');
        } catch (err) {
            ToastService.show(err instanceof Error ? err.message : 'Failed to rename budget', 'error');
        }
    }, [store, persistLastBudgetId, refreshBudgetsList]);

    const handleDuplicateBudget = useCallback(async (id: string) => {
        try {
            const copy = await TauriBridge.duplicateBudget(id, '');
            await refreshBudgetsList();
            ToastService.show(`Duplicated as "${copy.name}"`, 'success');
        } catch (err) {
            ToastService.show(err instanceof Error ? err.message : 'Failed to duplicate budget', 'error');
        }
    }, [refreshBudgetsList]);

    const handleDeleteBudget = useCallback(async (id: string) => {
        try {
            await TauriBridge.deleteBudget(id);
            if (store.activeBudgetId === id) {
                store.setActiveBudgetMeta({ id: null, name: `${store.activeBudgetName} (Unsaved)` });
                await persistLastBudgetId(null);
            }
            await refreshBudgetsList();
            ToastService.show('Deleted budget', 'info');
        } catch (err) {
            ToastService.show(err instanceof Error ? err.message : 'Failed to delete budget', 'error');
        }
    }, [store, persistLastBudgetId, refreshBudgetsList]);

    const handleLegacyImportFile = useCallback(async (file: File) => {
        if (file.size > 2 * 1024 * 1024) {
            ToastService.show('That file is too large to be a roadmap.', 'error');
            return;
        }
        try {
            const text = await file.text();
            const parsed = JSON.parse(text) as Record<string, unknown>;
            if (!parsed || typeof parsed !== 'object' || !parsed.income || typeof parsed.income !== 'object') {
                throw new Error('Invalid Budgeting Tool roadmap file.');
            }
            const baseName = file.name.replace(/\.(rmap|json)$/i, '').trim() || 'Imported Budget';
            store.replaceState(parsed, {
                meta: { id: null, name: baseName },
                resetHistory: false,
                markClean: false,
                source: 'import'
            });
            const saved = await TauriBridge.saveBudget({
                id: null,
                name: baseName,
                data: store.getSerializableState()
            });
            store.markSaved({ id: saved.id, name: saved.name });
            await persistLastBudgetId(saved.id);
            await refreshBudgetsList();
            setModalOpen(false);
            ToastService.show(`Imported "${saved.name}" into your managed budgets`, 'success');
        } catch (err) {
            ToastService.show(
                err instanceof SyntaxError
                    ? 'That file is not valid JSON, so it cannot be a roadmap.'
                    : (err instanceof Error ? err.message : 'Failed to read roadmap file'),
                'error'
            );
        }
    }, [store, persistLastBudgetId, refreshBudgetsList]);

    // Bootstrap persisted settings & managed budgets on mount
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const settings = await TauriBridge.getAppSettings();
                if (cancelled) return;
                ThemeService.init(settings.theme || 'system');

                const dir = await TauriBridge.getBudgetsDir();
                const list = await TauriBridge.listBudgets();
                if (cancelled) return;
                setBudgetsDir(dir);
                setBudgets(list);

                if (list.length === 0) {
                    // First launch: seed a managed sample budget automatically
                    const seeded = await TauriBridge.saveBudget({
                        id: null,
                        name: 'My First Budget',
                        data: Utils.deepClone(DEFAULT_STATE)
                    });
                    if (cancelled) return;
                    store.replaceState(DEFAULT_STATE, {
                        meta: { id: seeded.id, name: seeded.name },
                        resetHistory: true,
                        markClean: true,
                        source: 'init'
                    });
                    await persistLastBudgetId(seeded.id);
                    setBudgets([seeded]);
                    return;
                }

                const preferred = (settings.lastBudgetId && list.find(b => b.id === settings.lastBudgetId)) || list[0];
                const loaded = await TauriBridge.loadBudget(preferred.id);
                if (cancelled) return;
                store.replaceState(loaded.data, {
                    meta: { id: loaded.id, name: loaded.name },
                    resetHistory: true,
                    markClean: true,
                    source: 'init'
                });
            } catch {
                ThemeService.init('system');
            }
        })();
        return () => { cancelled = true; };
    }, [store, persistLastBudgetId]);

    // Domain Actions
    const handleUndo = useCallback(() => {
        if (modalOpen) {
            const active = document.activeElement;
            if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
                document.execCommand('undo');
                return;
            }
        }
        if (store.undo()) {
            ToastService.show('Undid last change', 'info');
        }
    }, [store, modalOpen]);

    const handleRedo = useCallback(() => {
        if (modalOpen) {
            const active = document.activeElement;
            if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
                document.execCommand('redo');
                return;
            }
        }
        if (store.redo()) {
            ToastService.show('Redid change', 'info');
        }
    }, [store, modalOpen]);

    const handleDistributeEvenly = useCallback(() => {
        store.mutate(s => {
            s.groups.forEach(group => {
                const cg = FinanceEngine.simulatePlan(s).computedGroups.find(g => g.id === group.id);
                if (!cg) return;
                const activeGoals = s.goals.filter(g => g.groupId === cg.id && !FinanceEngine.isGoalCompleted(g));
                if (activeGoals.length > 0) {
                    // Exact IEEE-754 double-precision equal split (no forced cent/dollar rounding)
                    const share = cg.stepAvailableCashflow / activeGoals.length;
                    activeGoals.forEach(g => {
                        g.allocation = Math.max(0, share);
                    });
                }
            });
        }, { forceSync: true });
        ToastService.show('Split monthly cashflow evenly inside each step', 'success');
    }, [store]);

    const handleDistributeStepEvenly = useCallback((groupId: string) => {
        const metrics = store.getMetrics();
        const cg = metrics.computedGroups.find(g => g.id === groupId);
        if (!cg) return;
        store.mutate(s => {
            const activeGoals = s.goals.filter(g => g.groupId === groupId && !FinanceEngine.isGoalCompleted(g));
            if (activeGoals.length > 0) {
                const share = cg.stepAvailableCashflow / activeGoals.length;
                activeGoals.forEach(g => {
                    g.allocation = Math.max(0, share);
                });
            }
        }, { forceSync: true });
        if (cg.stepAvailableCashflow <= 0) {
            ToastService.show(`Set goal payments in ${cg.name} to $0/mo`, 'info');
        } else {
            ToastService.show(`Split ${Utils.formatCurrency(cg.stepAvailableCashflow)}/mo evenly across ${cg.name}`, 'success');
        }
    }, [store]);

    const handleAddExpense = useCallback(() => {
        const newId = Utils.makeId('exp');
        store.mutate(s => {
            s.expenses.push({
                id: newId,
                type: 'bill',
                name: 'New Monthly Bill',
                category: 'Recurring',
                amount: 100
            });
        });
        store.selectNode({ kind: 'expense', id: newId });
    }, [store]);

    const handleAddDebtExpense = useCallback(() => {
        const newId = Utils.makeId('exp');
        store.mutate(s => {
            s.expenses.push({
                id: newId,
                type: 'debt',
                name: 'New Debt Bill',
                category: 'Auto / Debt',
                amount: 300,
                initialPrincipal: 10000,
                principal: 10000,
                apr: 5.5
            });
        });
        store.selectNode({ kind: 'expense', id: newId });
    }, [store]);

    const handleAddGroup = useCallback(() => {
        const newId = Utils.makeId('grp');
        store.mutate(s => {
            const nextNum = s.groups.length + 1;
            s.groups.push({
                id: newId,
                name: `Step ${nextNum} Goals`
            });
        });
        store.selectNode({ kind: 'group', id: newId });
    }, [store]);

    const handleAddGoalToGroup = useCallback((groupId?: string) => {
        const sel = store.getSelectedNode();
        let targetId = groupId;
        if (!targetId) {
            if (sel?.kind === 'group') targetId = sel.id;
            else if (sel?.kind === 'goal') {
                targetId = store.state.goals.find(g => g.id === sel.id)?.groupId;
            }
        }
        if (!targetId || !store.state.groups.some(g => g.id === targetId)) {
            targetId = store.state.groups[0].id;
        }
        const newId = Utils.makeId('goal');
        store.mutate(s => {
            s.goals.push({
                id: newId,
                groupId: targetId!,
                type: 'savings',
                name: 'New Savings Goal',
                allocation: 250,
                currentSaved: 0,
                targetAmount: 5000
            });
        });
        store.selectNode({ kind: 'goal', id: newId });
    }, [store]);

    const handleZoomChange = useCallback((nextZoom: number) => {
        store.mutate(s => {
            s.canvasZoom = Math.round(Math.min(1.6, Math.max(0.55, nextZoom)) * 100) / 100;
        }, { recordHistory: false, source: 'zoom' });
    }, [store]);

    const handleExpandCollapseAll = useCallback((collapse: boolean) => {
        store.mutate(s => {
            s.groups.forEach(g => {
                s.ui.collapsedGroups[g.id] = collapse;
            });
        }, { recordHistory: false });
    }, [store]);

    const handleToggleAllSteps = useCallback(() => {
        store.mutate(s => {
            const anyExpanded = s.groups.some(g => !s.ui.collapsedGroups[g.id]);
            s.groups.forEach(g => {
                s.ui.collapsedGroups[g.id] = anyExpanded;
            });
        }, { recordHistory: false });
    }, [store]);

    const handleCheckForUpdates = useCallback(async ({ openModal = true }: { openModal?: boolean } = {}) => {
        if (openModal) {
            setUpdateModalOpen(true);
            setUpdateStatus('checking');
            setUpdateError(null);
            setUpdateProgress(null);
        }
        try {
            const info = await UpdaterService.checkForUpdate();
            if (info) {
                setUpdateInfo(info);
                setUpdateStatus('available');
            } else {
                setUpdateInfo(null);
                if (openModal) setUpdateStatus('up-to-date');
            }
        } catch (err) {
            if (openModal) {
                setUpdateError(err instanceof Error ? err.message : String(err));
                setUpdateStatus('error');
            }
        }
    }, []);

    const handleInstallUpdate = useCallback(async (saveFirst: boolean) => {
        if (!updateInfo) return;
        try {
            if (saveFirst) {
                await handleSaveCurrent();
            }
            setUpdateStatus('downloading');
            setUpdateError(null);
            setUpdateProgress({ downloaded: 0, total: null, percent: 0 });
            await UpdaterService.downloadAndInstall(updateInfo, (prog) => {
                setUpdateProgress(prog);
                if (prog.percent === 100) {
                    setUpdateStatus('installing');
                }
            });
        } catch (err) {
            setUpdateError(err instanceof Error ? err.message : String(err));
            setUpdateStatus('error');
        }
    }, [updateInfo, handleSaveCurrent]);

    // Fetch installed version & run a silent non-intrusive update check on desktop launch
    useEffect(() => {
        void TauriBridge.getAppVersion().then(setAppVersion);
        if (!TauriBridge.isDesktop()) return;
        const timer = setTimeout(() => {
            void handleCheckForUpdates({ openModal: false });
        }, 3000);
        return () => clearTimeout(timer);
    }, [handleCheckForUpdates]);

    // Wire native OS Application Menu events & window close confirmation
    useEffect(() => {
        let unlistenMenu: (() => void) | null = null;
        let unlistenClose: (() => void) | null = null;

        void TauriBridge.onMenuAction((actionId) => {
            switch (actionId) {
                case 'app-check-updates':
                    void handleCheckForUpdates({ openModal: true });
                    break;
                case 'file-new':
                    void openBudgetsModal('new');
                    break;
                case 'file-open':
                    void openBudgetsModal('open');
                    break;
                case 'file-save':
                    void handleSaveCurrent();
                    break;
                case 'file-save-as':
                    void openBudgetsModal('save-as');
                    break;
                case 'file-import':
                    legacyImportInputRef.current?.click();
                    break;
                case 'edit-undo':
                    handleUndo();
                    break;
                case 'edit-redo':
                    handleRedo();
                    break;
                case 'edit-cut':
                    void ClipboardService.handleMenuCut(store);
                    break;
                case 'edit-copy':
                    void ClipboardService.handleMenuCopy(store);
                    break;
                case 'edit-paste':
                    void ClipboardService.handleMenuPaste(store);
                    break;
                case 'edit-duplicate':
                    void ClipboardService.duplicateNode(store);
                    break;
                case 'edit-delete':
                    ClipboardService.deleteNode(store);
                    break;
                case 'budget-add-bill':
                    handleAddExpense();
                    break;
                case 'budget-add-debt-bill':
                    handleAddDebtExpense();
                    break;
                case 'budget-add-step':
                    handleAddGroup();
                    break;
                case 'budget-add-goal':
                    handleAddGoalToGroup();
                    break;
                case 'budget-split-evenly':
                    handleDistributeEvenly();
                    break;
                case 'view-zoom-in':
                    handleZoomChange(store.state.canvasZoom + 0.1);
                    break;
                case 'view-zoom-out':
                    handleZoomChange(store.state.canvasZoom - 0.1);
                    break;
                case 'view-zoom-reset':
                    handleZoomChange(1);
                    break;
                case 'view-expand-all':
                    handleExpandCollapseAll(false);
                    break;
                case 'view-collapse-all':
                    handleExpandCollapseAll(true);
                    break;
                case 'theme-system':
                    ThemeService.setPreference('system');
                    break;
                case 'theme-light':
                    ThemeService.setPreference('light');
                    break;
                case 'theme-dark':
                    ThemeService.setPreference('dark');
                    break;
            }
        }).then(fn => { unlistenMenu = fn; });

        void TauriBridge.onWindowCloseRequested(() => {
            setCloseConfirmOpen(true);
        }).then(fn => { unlistenClose = fn; });

        return () => {
            unlistenMenu?.();
            unlistenClose?.();
        };
    }, [
        store,
        openBudgetsModal,
        handleSaveCurrent,
        handleUndo,
        handleRedo,
        handleAddExpense,
        handleAddDebtExpense,
        handleAddGroup,
        handleAddGoalToGroup,
        handleDistributeEvenly,
        handleZoomChange,
        handleExpandCollapseAll,
        handleCheckForUpdates
    ]);

    // Keyboard shortcuts (for non-menu keys & browser dev fallback)
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const active = document.activeElement;
            const inInput = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement;

            if (e.key === 'Escape' && !modalOpen && !closeConfirmOpen) {
                setContextMenu(null);
                store.clearSelection();
                return;
            }

            if (!inInput && (e.key === 'Backspace' || e.key === 'Delete') && !modalOpen && !closeConfirmOpen) {
                if (store.getSelectedNode()) {
                    e.preventDefault();
                    ClipboardService.deleteNode(store);
                }
                return;
            }

            const mod = e.metaKey || e.ctrlKey;
            if (!mod) return;
            const key = e.key.toLowerCase();

            // Cross-platform OS hotkeys not always caught by native menu accelerators
            if (key === 'y' && !e.shiftKey) {
                e.preventDefault();
                handleRedo();
                return;
            }
            if (key === 'z' && e.shiftKey && !e.metaKey) {
                // Ensure Ctrl+Shift+Z also triggers Redo on Windows (where menu binds Ctrl+Y)
                e.preventDefault();
                handleRedo();
                return;
            }
            if (key === '+' || (e.shiftKey && e.code === 'Equal')) {
                e.preventDefault();
                handleZoomChange(store.state.canvasZoom + 0.1);
                return;
            }

            // In Tauri desktop runtime, accelerators below are handled by the native OS menu bar
            if (TauriBridge.isDesktop()) return;

            if (key === '=') {
                e.preventDefault();
                handleZoomChange(store.state.canvasZoom + 0.1);
            } else if (key === '-') {
                e.preventDefault();
                handleZoomChange(store.state.canvasZoom - 0.1);
            } else if (key === '0') {
                e.preventDefault();
                handleZoomChange(1);
            } else if (key === 's') {
                e.preventDefault();
                if (e.shiftKey) void openBudgetsModal('save-as');
                else void handleSaveCurrent();
            } else if (key === 'o') {
                e.preventDefault();
                void openBudgetsModal('open');
            } else if (key === 'n') {
                e.preventDefault();
                void openBudgetsModal('new');
            } else if (key === 'z') {
                e.preventDefault();
                if (e.shiftKey) handleRedo();
                else handleUndo();
            } else if (!inInput && key === 'c') {
                if (store.getSelectedNode() && !window.getSelection()?.toString()) {
                    e.preventDefault();
                    void ClipboardService.copyNode(store);
                }
            } else if (!inInput && key === 'x') {
                if (store.getSelectedNode()) {
                    e.preventDefault();
                    void ClipboardService.cutNode(store);
                }
            } else if (!inInput && key === 'v') {
                e.preventDefault();
                void ClipboardService.pasteNode(store);
            } else if (key === 'd') {
                if (store.getSelectedNode()) {
                    e.preventDefault();
                    void ClipboardService.duplicateNode(store);
                }
            }
        };

        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [store, modalOpen, closeConfirmOpen, openBudgetsModal, handleSaveCurrent, handleUndo, handleRedo, handleZoomChange]);

    const handleContextMenuNode = useCallback((e: React.MouseEvent, node: SelectedNode) => {
        const target = e.target as HTMLElement;
        if (target.closest('input, textarea, select')) return;
        e.preventDefault();
        e.stopPropagation();
        store.selectNode(node);
        setContextMenu({ x: e.clientX, y: e.clientY, node });
    }, [store]);

    return {
        store,
        state: store.state,
        metrics: store.getMetrics(),
        selectedNode: store.getSelectedNode(),
        syncVersion: store.syncVersion,
        dropPreview,
        themePreference,
        effectiveTheme,
        modalOpen,
        modalMode,
        budgets,
        budgetsDir,
        budgetsLoading,
        closeConfirmOpen,
        contextMenu,
        legacyImportInputRef,
        appVersion,
        updateModalOpen,
        updateStatus,
        updateInfo,
        updateProgress,
        updateError,

        setModalOpen,
        setCloseConfirmOpen,
        setContextMenu,
        setUpdateModalOpen,
        handleCheckForUpdates,
        handleInstallUpdate,
        openBudgetsModal,
        handleSaveCurrent,
        handleSaveAs,
        handleSaveOverwrite,
        handleLoadBudget,
        handleCreateBudget,
        handleRenameBudget,
        handleDuplicateBudget,
        handleDeleteBudget,
        handleLegacyImportFile,

        handleSetTheme: (pref: ThemePreference) => ThemeService.setPreference(pref),
        handleUndo,
        handleRedo,
        handleDistributeEvenly,
        handleDistributeStepEvenly,
        handleZoomChange,
        handleToggleAllSteps,
        handleSelectNode: (node: SelectedNode | null) => store.selectNode(node),
        handleContextMenuNode,

        handleUpdateIncome: <K extends keyof IncomeConfig>(field: K, value: IncomeConfig[K]) => {
            store.mutate(s => {
                s.income[field] = value;
            }, { coalesceKey: `income:${field}` });
        },

        handleToggleCoreExpenses: () => {
            store.mutate(s => {
                s.ui.coreExpensesExpanded = !(s.ui.coreExpensesExpanded !== false);
            }, { recordHistory: false });
        },

        handleAddExpense,
        handleAddDebtExpense,

        handleUpdateExpense: <K extends keyof ExpenseItem>(id: string, field: K, value: ExpenseItem[K]) => {
            store.mutate(s => {
                const exp = s.expenses.find(item => item.id === id);
                if (exp) exp[field] = value;
            }, { coalesceKey: `expense:${id}:${field}` });
        },

        handleToggleExpenseType: (id: string) => {
            store.mutate(s => {
                const exp = s.expenses.find(item => item.id === id);
                if (!exp) return;
                if (exp.type === 'debt') {
                    exp.type = 'bill';
                } else {
                    exp.type = 'debt';
                    exp.principal = exp.principal || 10000;
                    exp.initialPrincipal = exp.initialPrincipal || exp.principal;
                    exp.apr = exp.apr ?? 5.5;
                }
            });
        },

        handleMoveExpense: (idx: number, dir: -1 | 1) => {
            store.mutate(s => {
                const target = idx + dir;
                if (target < 0 || target >= s.expenses.length) return;
                const [item] = s.expenses.splice(idx, 1);
                s.expenses.splice(target, 0, item);
            });
        },

        handleRemoveExpense: (id: string) => {
            store.mutate(s => {
                s.expenses = s.expenses.filter(item => item.id !== id);
            });
        },

        handleAddGroup,

        handleUpdateGroupName: (id: string, name: string) => {
            store.mutate(s => {
                const grp = s.groups.find(g => g.id === id);
                if (grp) grp.name = name;
            }, { coalesceKey: `group:${id}` });
        },

        handleMoveGroup: (idx: number, dir: -1 | 1) => {
            store.mutate(s => {
                const target = idx + dir;
                if (target < 0 || target >= s.groups.length) return;
                const [grp] = s.groups.splice(idx, 1);
                s.groups.splice(target, 0, grp);
            });
        },

        handleRemoveGroup: (id: string) => {
            store.mutate(s => {
                if (s.groups.length <= 1) return;
                s.groups = s.groups.filter(g => g.id !== id);
                const fallbackId = s.groups[0].id;
                s.goals.forEach(g => {
                    if (g.groupId === id) g.groupId = fallbackId;
                });
            });
        },

        handleToggleGroupCollapse: (id: string) => {
            store.mutate(s => {
                s.ui.collapsedGroups[id] = !s.ui.collapsedGroups[id];
            }, { recordHistory: false });
        },

        handleAddGoalToGroup,

        handleToggleGoalCollapse: (id: string) => {
            store.mutate(s => {
                s.ui.collapsedGoals[id] = !s.ui.collapsedGoals[id];
            }, { recordHistory: false });
        },

        handleUpdateGoal: <K extends keyof GoalItem>(id: string, field: K, value: GoalItem[K]) => {
            store.mutate(s => {
                const goal = s.goals.find(g => g.id === id);
                if (!goal) return;
                goal[field] = value;

                if (field === 'type') {
                    if (value === 'debt') {
                        goal.principal = goal.principal ?? 5000;
                        goal.initialPrincipal = goal.initialPrincipal ?? goal.principal;
                        goal.apr = goal.apr ?? 6.5;
                        goal.targetMonths = goal.targetMonths ?? 24;
                    } else if (value === 'pretax') {
                        goal.currentSaved = goal.currentSaved ?? 0;
                        goal.targetAmount = goal.targetAmount ?? 50000;
                        goal.apr = goal.apr ?? 7.5;
                    } else {
                        goal.currentSaved = goal.currentSaved ?? 0;
                        goal.targetAmount = goal.targetAmount ?? 10000;
                    }
                }
            }, { coalesceKey: `goal:${id}:${field}` });
        },

        handleMoveGoalToGroup: (id: string, nextGroupId: string) => {
            store.mutate(s => {
                const goal = s.goals.find(g => g.id === id);
                if (goal) goal.groupId = nextGroupId;
            });
        },

        handleRemoveGoal: (id: string) => {
            store.mutate(s => {
                s.goals = s.goals.filter(g => g.id !== id);
            });
        },

        handleApplyRequiredDebt: (id: string, requiredPayment: number) => {
            const req = Math.max(0, Number(requiredPayment) || 0);
            store.mutate(s => {
                const goal = s.goals.find(g => g.id === id);
                if (goal) goal.allocation = req;
            }, { forceSync: true });
            ToastService.show(`Updated payment to ${Utils.formatCurrency(req, 2)}/mo`, 'success');
        },

        handleCopyNode: (node: SelectedNode) => {
            store.selectNode(node);
            void ClipboardService.copyNode(store, node);
        },

        handleCutNode: (node: SelectedNode) => {
            void ClipboardService.cutNode(store, node);
        },

        handlePasteNode: (node: SelectedNode) => {
            void ClipboardService.pasteNode(store, {
                targetGroupId: node.kind === 'group' ? node.id : null
            });
        },

        handleDuplicateNode: (node: SelectedNode) => {
            void ClipboardService.duplicateNode(store, node);
        },

        handleDeleteNode: (node: SelectedNode) => {
            ClipboardService.deleteNode(store, node);
        },

        handleSaveAndClose: async () => {
            await handleSaveCurrent();
            setCloseConfirmOpen(false);
            await TauriBridge.confirmCloseWindow();
        },

        handleDiscardAndClose: async () => {
            setCloseConfirmOpen(false);
            await TauriBridge.confirmCloseWindow();
        }
    };
}
