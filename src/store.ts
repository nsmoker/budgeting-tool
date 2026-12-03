import { US_STATE_TAX_DATA } from './constants';
import { FinanceEngine } from './finance';
import type { BudgetState, SelectedNode, SimulationMetrics } from './types';
import { Utils } from './utils';

export interface StoreNotifyMeta {
    source?: string;
    forceSync?: boolean;
}

export type StoreListener = (state: BudgetState, metrics: SimulationMetrics, meta: StoreNotifyMeta) => void;

export class BudgetStore {
    state: BudgetState;
    history: BudgetState[] = [];
    redoStack: BudgetState[] = [];
    maxHistory = 50;
    listeners = new Set<StoreListener>();
    private _cachedMetrics: SimulationMetrics | null = null;
    private _coalesceKey: string | null = null;
    private _coalesceAt = 0;

    activeBudgetId: string | null = null;
    activeBudgetName = 'My Budget';
    isDirty = false;
    private _savedSnapshot: string;

    selectedNode: SelectedNode | null = null;
    syncVersion = 0;

    constructor(initialState: BudgetState) {
        this.state = Utils.deepClone(initialState);
        this.normalize(this.state);
        this._savedSnapshot = this._canonicalBudgetJson(this.state);
    }

    subscribe(listener: StoreListener): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    getMetrics(): SimulationMetrics {
        if (!this._cachedMetrics) {
            this._cachedMetrics = FinanceEngine.simulatePlan(this.state);
        }
        return this._cachedMetrics;
    }

    private _canonicalBudgetJson(s: BudgetState): string {
        const clone = Utils.deepClone(s);
        delete clone.budgetMeta;
        return JSON.stringify(clone);
    }

    private _syncDirty(): void {
        this.isDirty = this._canonicalBudgetJson(this.state) !== this._savedSnapshot;
    }

    private _validateSelection(): void {
        if (!this.selectedNode) return;
        const { kind, id } = this.selectedNode;
        if (kind === 'goal' && !this.state.goals.some(g => g.id === id)) {
            this.selectedNode = null;
        } else if (kind === 'group' && !this.state.groups.some(g => g.id === id)) {
            this.selectedNode = null;
        } else if (kind === 'expense' && !this.state.expenses.some(e => e.id === id)) {
            this.selectedNode = null;
        }
    }

    selectNode(node: SelectedNode | null, { notify = true }: { notify?: boolean } = {}): void {
        const prev = this.selectedNode;
        const same = (prev === null && node === null)
            || (prev !== null && node !== null && prev.kind === node.kind && prev.id === node.id);
        if (same) return;
        this.selectedNode = node ? { kind: node.kind, id: node.id } : null;
        this._validateSelection();
        if (notify) {
            this.notify({ source: 'selection' });
        }
    }

    clearSelection(): void {
        this.selectNode(null);
    }

    getSelectedNode(): SelectedNode | null {
        this._validateSelection();
        return this.selectedNode;
    }

    setActiveBudgetMeta(
        { id, name }: { id?: string | null; name?: string },
        { markClean = false }: { markClean?: boolean } = {}
    ): void {
        if (id !== undefined) this.activeBudgetId = id;
        if (name !== undefined && name.trim()) this.activeBudgetName = name.trim();
        if (markClean) {
            this._savedSnapshot = this._canonicalBudgetJson(this.state);
            this.isDirty = false;
        } else {
            this._syncDirty();
        }
        this.notify({ source: 'meta' });
    }

    markSaved({ id, name }: { id?: string | null; name?: string } = {}): void {
        if (id !== undefined) this.activeBudgetId = id;
        if (name !== undefined && name.trim()) this.activeBudgetName = name.trim();
        this._savedSnapshot = this._canonicalBudgetJson(this.state);
        this.isDirty = false;
        this.notify({ source: 'save' });
    }

    getSerializableState(): BudgetState {
        const clone = Utils.deepClone(this.state);
        delete clone.budgetMeta;
        return clone;
    }

    mutate(
        mutatorFn: (s: BudgetState) => void,
        {
            recordHistory = true,
            source = 'user',
            coalesceKey = null,
            forceSync = false
        }: {
            recordHistory?: boolean;
            source?: string;
            coalesceKey?: string | null;
            forceSync?: boolean;
        } = {}
    ): void {
        const before = recordHistory ? JSON.stringify(this.state) : null;
        mutatorFn(this.state);
        this.normalize(this.state);
        this._cachedMetrics = null;
        this._validateSelection();

        if (recordHistory && before !== null) {
            const changed = JSON.stringify(this.state) !== before;
            if (changed) {
                const now = Date.now();
                const merge = coalesceKey !== null
                    && this._coalesceKey === coalesceKey
                    && (now - this._coalesceAt) < 1800;
                if (!merge) {
                    this.history.push(JSON.parse(before) as BudgetState);
                    if (this.history.length > this.maxHistory) {
                        this.history.shift();
                    }
                }
                this.redoStack = [];
                this._coalesceKey = coalesceKey;
                this._coalesceAt = now;
            }
        }
        if (forceSync) {
            this.syncVersion++;
        }
        this._syncDirty();
        this.notify({ source, forceSync });
    }

    replaceState(
        newState: unknown,
        {
            meta = null,
            resetHistory = false,
            markClean = false,
            source = 'import'
        }: {
            meta?: { id?: string | null; name?: string } | null;
            resetHistory?: boolean;
            markClean?: boolean;
            source?: string;
        } = {}
    ): void {
        const previous = this.state;
        let next: BudgetState;
        try {
            next = Utils.deepClone(newState as BudgetState);
            this.normalize(next);
            FinanceEngine.simulatePlan(next);
        } catch {
            throw new Error('That file could not be read as a Budgeting Tool roadmap.');
        }

        if (resetHistory) {
            this.history = [];
            this.redoStack = [];
        } else {
            this.history.push(Utils.deepClone(previous));
            if (this.history.length > this.maxHistory) {
                this.history.shift();
            }
            this.redoStack = [];
        }

        this.state = next;
        this.selectedNode = null;
        this._coalesceKey = null;
        this._cachedMetrics = null;
        this.syncVersion++;

        if (meta) {
            this.activeBudgetId = meta.id ?? null;
            this.activeBudgetName = (meta.name && meta.name.trim()) ? meta.name.trim() : 'Untitled Budget';
        }
        if (markClean) {
            this._savedSnapshot = this._canonicalBudgetJson(this.state);
            this.isDirty = false;
        } else {
            this._syncDirty();
        }
        this.notify({ source, forceSync: true });
    }

    undo(): boolean {
        if (this.history.length === 0) return false;
        this.redoStack.push(Utils.deepClone(this.state));
        if (this.redoStack.length > this.maxHistory) {
            this.redoStack.shift();
        }
        this.state = this.history.pop()!;
        this._coalesceKey = null;
        this._cachedMetrics = null;
        this.syncVersion++;
        this._validateSelection();
        this._syncDirty();
        this.notify({ source: 'undo', forceSync: true });
        return true;
    }

    redo(): boolean {
        if (this.redoStack.length === 0) return false;
        this.history.push(Utils.deepClone(this.state));
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
        this.state = this.redoStack.pop()!;
        this._coalesceKey = null;
        this._cachedMetrics = null;
        this.syncVersion++;
        this._validateSelection();
        this._syncDirty();
        this.notify({ source: 'redo', forceSync: true });
        return true;
    }

    canUndo(): boolean {
        return this.history.length > 0;
    }

    canRedo(): boolean {
        return this.redoStack.length > 0;
    }

    notify(meta: StoreNotifyMeta = {}): void {
        const metrics = this.getMetrics();
        this.listeners.forEach(fn => fn(this.state, metrics, meta));
    }

    normalize(s: BudgetState): void {
        const isObj = (v: unknown): v is Record<string, unknown> =>
            v !== null && typeof v === 'object' && !Array.isArray(v);
        const num = (v: unknown, d = 0): number => {
            const n = Number(v);
            return Number.isFinite(n) ? n : d;
        };
        const safeId = (v: unknown): string =>
            String(v === undefined || v === null ? '' : v).replace(/[^A-Za-z0-9_-]/g, '_');
        const uniqueId = (raw: unknown, prefix: string, seen: Set<string>): string => {
            let id = safeId(raw);
            if (!id || seen.has(id)) id = Utils.makeId(prefix);
            seen.add(id);
            return id;
        };

        if (!isObj(s.income)) {
            s.income = { grossMonthly: 0, basePretax: 0, state: 'MN', filingStatus: 'single', employerMatchRate: 0, employerMatchCapPct: 0 };
        }
        s.income.grossMonthly = Math.max(0, num(s.income.grossMonthly));
        s.income.basePretax = Math.max(0, num(s.income.basePretax));
        if (!s.income.state || !US_STATE_TAX_DATA[s.income.state]) s.income.state = 'MN';
        if (s.income.filingStatus !== 'single' && s.income.filingStatus !== 'married') s.income.filingStatus = 'single';
        if (typeof s.income.employerMatchRate !== 'number' || !Number.isFinite(s.income.employerMatchRate)) s.income.employerMatchRate = 100;
        if (typeof s.income.employerMatchCapPct !== 'number' || !Number.isFinite(s.income.employerMatchCapPct)) s.income.employerMatchCapPct = 4;

        s.expenses = (Array.isArray(s.expenses) ? s.expenses : []).filter(isObj) as unknown as BudgetState['expenses'];
        const seenExpenseIds = new Set<string>();
        s.expenses.forEach(exp => {
            exp.id = uniqueId(exp.id, 'exp', seenExpenseIds);
            exp.name = typeof exp.name === 'string' ? exp.name : '';
            exp.category = typeof exp.category === 'string' ? exp.category : 'Recurring';
            exp.type = exp.type === 'debt' ? 'debt' : 'bill';
            exp.amount = Math.max(0, num(exp.amount));
            if (exp.type === 'debt') {
                exp.principal = Math.max(0, num(exp.principal));
                if (exp.initialPrincipal === undefined || exp.initialPrincipal === null || Number.isNaN(Number(exp.initialPrincipal))) {
                    exp.initialPrincipal = exp.principal;
                } else {
                    exp.initialPrincipal = Math.max(0, num(exp.initialPrincipal));
                }
                exp.apr = Math.max(0, num(exp.apr));
            }
        });

        s.groups = (Array.isArray(s.groups) ? s.groups : []).filter(isObj) as unknown as BudgetState['groups'];
        if (s.groups.length === 0) {
            s.groups = [{ id: 'grp-1', name: 'Priority Goals' }];
        }
        const seenGroupIds = new Set<string>();
        s.groups.forEach((grp, i) => {
            grp.id = uniqueId(grp.id, 'grp', seenGroupIds);
            grp.name = typeof grp.name === 'string' ? grp.name : 'Step ' + (i + 1);
        });

        s.goals = (Array.isArray(s.goals) ? s.goals : []).filter(isObj) as unknown as BudgetState['goals'];
        const validGroupIds = new Set(s.groups.map(g => g.id));
        const fallbackId = s.groups[0].id;
        const seenGoalIds = new Set<string>();
        const GOAL_NUMERIC_FIELDS = ['allocation', 'principal', 'initialPrincipal', 'apr', 'targetMonths', 'currentSaved', 'targetAmount'] as const;
        s.goals.forEach(goal => {
            goal.id = uniqueId(goal.id, 'goal', seenGoalIds);
            goal.name = typeof goal.name === 'string' ? goal.name : '';
            if (goal.type !== 'debt' && goal.type !== 'pretax' && goal.type !== 'savings') goal.type = 'savings';
            const gid = safeId(goal.groupId);
            goal.groupId = validGroupIds.has(gid) ? gid : fallbackId;
            GOAL_NUMERIC_FIELDS.forEach(f => {
                if (goal[f] !== undefined) goal[f] = num(goal[f]);
            });
        });

        if (!isObj(s.ui)) {
            s.ui = { coreExpensesExpanded: true, rollFreedDebtBills: true, collapsedGroups: {}, collapsedGoals: {} };
        }
        if (!isObj(s.ui.collapsedGroups)) {
            s.ui.collapsedGroups = {};
        }
        if (!isObj(s.ui.collapsedGoals)) {
            s.ui.collapsedGoals = {};
        }
        if (s.ui.rollFreedDebtBills === undefined) {
            s.ui.rollFreedDebtBills = true;
        }
        if (typeof s.canvasZoom !== 'number' || !Number.isFinite(s.canvasZoom)) {
            s.canvasZoom = 1;
        }
    }
}
