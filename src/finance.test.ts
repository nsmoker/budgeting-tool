import { describe, expect, it } from 'vitest';
import { DEFAULT_STATE } from './constants';
import { FinanceEngine } from './finance';
import { UpdaterService } from './services/updaterService';
import { BudgetStore } from './store';
import { Utils } from './utils';

describe('FinanceEngine — Negative Cashflow & Double-Precision Calculations', () => {
    it('reports exact negative cashflow deficit when expenses exceed take-home income', () => {
        const state = Utils.deepClone(DEFAULT_STATE);
        state.income.grossMonthly = 3000;
        state.income.basePretax = 0;
        state.expenses = [
            { id: 'e1', type: 'bill', name: 'Rent', category: 'Housing', amount: 2500 },
            { id: 'e2', type: 'bill', name: 'Food & Utilities', category: 'Groceries', amount: 700.55 }
        ];

        const metrics = FinanceEngine.simulatePlan(state);
        const expectedNet = metrics.baselineNetIncome - 3200.55;

        expect(expectedNet).toBeLessThan(0);
        expect(metrics.netCashflow).toBeCloseTo(expectedNet, 10);
        expect(metrics.isDeficit).toBe(true);
        expect(metrics.deficitAmount).toBeCloseTo(-expectedNet, 10);
        expect(metrics.freeCashflowPool).toBe(0);

        const step1 = metrics.computedGroups[0];
        expect(step1.stepIsDeficit).toBe(true);
        expect(step1.stepNetCashflow).toBeCloseTo(expectedNet, 10);
        expect(step1.totalShortfallAmount).toBeCloseTo(step1.groupTotalNetAllocated - expectedNet, 10);
    });

    it('detects small fractional-cent deficits without hiding them under a $0.50 threshold', () => {
        const state = Utils.deepClone(DEFAULT_STATE);
        state.income.grossMonthly = 4000;
        state.income.basePretax = 0;
        state.expenses = [];
        const baseline = FinanceEngine.simulatePlan(state).baselineNetIncome;

        state.expenses = [
            { id: 'e1', type: 'bill', name: 'Exact Overrun', category: 'Recurring', amount: baseline + 0.37 }
        ];
        const metrics = FinanceEngine.simulatePlan(state);

        expect(metrics.isDeficit).toBe(true);
        expect(metrics.netCashflow).toBeCloseTo(-0.37, 10);
        expect(Utils.formatCurrency(metrics.netCashflow)).toBe('-$0.37');
    });

    it('maintains IEEE-754 double precision for fractional inputs, APRs, and required debt payments', () => {
        const sim = FinanceEngine.simulateDebtAmortization(10000.55, 6.125, 350.25, 36);
        const r = 0.06125 / 12;
        const expectedReq = (10000.55 * r) / (1 - Math.pow(1 + r, -36));

        expect(sim.requiredPaymentForTarget).toBeCloseTo(expectedReq, 10);
        expect(sim.firstMonthInterest).toBeCloseTo(10000.55 * r, 10);
        expect(sim.isInfinite).toBe(false);
    });

    it('recovers from negative cashflow in later steps once a debt bill is paid off', () => {
        const state = Utils.deepClone(DEFAULT_STATE);
        state.income.grossMonthly = 3500;
        state.income.basePretax = 0;
        const takeHome = FinanceEngine.simulatePlan({ ...state, expenses: [] }).baselineNetIncome;

        // Expenses exceed take-home by $100/mo initially, but a $400/mo debt bill pays off in ~3 months
        state.expenses = [
            { id: 'e1', type: 'bill', name: 'Core Bills', category: 'Housing', amount: takeHome - 300 },
            { id: 'e2', type: 'debt', name: 'Short Loan', category: 'Auto / Debt', amount: 400, initialPrincipal: 1000, principal: 1000, apr: 0 }
        ];
        state.groups = [
            { id: 'g1', name: 'Step 1' },
            { id: 'g2', name: 'Step 2' }
        ];
        state.goals = [
            { id: 'goal1', groupId: 'g1', type: 'savings', name: 'Small Goal', allocation: 200, currentSaved: 0, targetAmount: 800 },
            { id: 'goal2', groupId: 'g2', type: 'savings', name: 'Next Goal', allocation: 300, currentSaved: 0, targetAmount: 3000 }
        ];

        const metrics = FinanceEngine.simulatePlan(state);
        expect(metrics.netCashflow).toBeCloseTo(-100, 10);
        expect(metrics.isDeficit).toBe(true);
        // Step 2 starts after month 4, after Short Loan ($400/mo) finishes at month 3 -> net cashflow becomes +$300/mo
        expect(metrics.computedGroups[1].stepNetCashflow).toBeCloseTo(300, 10);
        expect(metrics.computedGroups[1].stepIsDeficit).toBe(false);
    });

    it('preserves positive cashflow calculations on default seed state', () => {
        const metrics = FinanceEngine.simulatePlan(DEFAULT_STATE);
        expect(metrics.isDeficit).toBe(false);
        expect(metrics.netCashflow).toBeGreaterThan(0);
        expect(metrics.freeCashflowPool).toBe(metrics.netCashflow);
        expect(metrics.computedGroups.length).toBe(2);
    });
});

describe('BudgetStore — Undo/Redo, Dirty State & Node Selection', () => {
    it('supports full undo and redo with dirty-state and syncVersion tracking', () => {
        const store = new BudgetStore(DEFAULT_STATE);
        expect(store.canUndo()).toBe(false);
        expect(store.canRedo()).toBe(false);
        expect(store.isDirty).toBe(false);

        const initialGross = store.state.income.grossMonthly;
        store.mutate(s => { s.income.grossMonthly = 8250.75; });

        expect(store.canUndo()).toBe(true);
        expect(store.canRedo()).toBe(false);
        expect(store.isDirty).toBe(true);
        expect(store.state.income.grossMonthly).toBe(8250.75);

        const verBeforeUndo = store.syncVersion;
        expect(store.undo()).toBe(true);
        expect(store.state.income.grossMonthly).toBe(initialGross);
        expect(store.canRedo()).toBe(true);
        expect(store.isDirty).toBe(false);
        expect(store.syncVersion).toBeGreaterThan(verBeforeUndo);

        expect(store.redo()).toBe(true);
        expect(store.state.income.grossMonthly).toBe(8250.75);
        expect(store.canRedo()).toBe(false);
        expect(store.isDirty).toBe(true);
    });

    it('clears selectedNode automatically if that node is deleted', () => {
        const store = new BudgetStore(DEFAULT_STATE);
        const goalId = store.state.goals[0].id;
        store.selectNode({ kind: 'goal', id: goalId });
        expect(store.getSelectedNode()).toEqual({ kind: 'goal', id: goalId });

        store.mutate(s => {
            s.goals = s.goals.filter(g => g.id !== goalId);
        });
        expect(store.getSelectedNode()).toBeNull();
    });

    it('snaps CSS coordinates cleanly to physical device pixels for fractional and Retina OS scaling', () => {
        expect(Utils.snapToDevicePixel(10.3, 2)).toBe(10.5);
        expect(Utils.snapToDevicePixel(10.6, 1.25)).toBe(10.4);
        expect(Utils.snapToDevicePixel(100.34, 1.5)).toBeCloseTo(100 + 1 / 1.5, 10);
        expect(Utils.snapToDevicePixel(12.4, 1)).toBe(12);
    });
});

describe('UpdaterService & Currency Formatting', () => {
    it('formats download byte sizes cleanly', () => {
        expect(UpdaterService.formatBytes(0)).toBe('0 B');
        expect(UpdaterService.formatBytes(512)).toBe('512 B');
        expect(UpdaterService.formatBytes(1536)).toBe('1.5 KB');
        expect(UpdaterService.formatBytes(10 * 1024 * 1024)).toBe('10.0 MB');
    });

    it('rejects update checks cleanly when running outside the Tauri desktop runtime', async () => {
        await expect(UpdaterService.checkForUpdate()).rejects.toThrow(
            'In-app updates are only available in the desktop app.'
        );
    });

    it('formats negative and fractional currency values accurately', () => {
        expect(Utils.formatCurrency(-450)).toBe('-$450');
        expect(Utils.formatCurrency(-0.004)).toBe('-$0.01');
        expect(Utils.formatCurrency(1234.56)).toBe('$1,234.56');
        expect(Utils.formatCurrency(7500)).toBe('$7,500');
    });
});
