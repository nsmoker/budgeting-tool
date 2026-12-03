import React from 'react';
import { EXPENSE_CATEGORIES } from '../constants';
import type { ExpenseItem, SelectedNode, SimulationMetrics } from '../types';
import { Utils } from '../utils';
import { NumberInput } from './NumberInput';

interface ExpenseListProps {
    metrics: SimulationMetrics;
    selectedNode: SelectedNode | null;
    syncVersion: number;
    onSelectNode: (node: SelectedNode) => void;
    onContextMenuNode: (e: React.MouseEvent, node: SelectedNode) => void;
    onAddExpense: () => void;
    onAddDebtExpense: () => void;
    onUpdateExpense: <K extends keyof ExpenseItem>(id: string, field: K, value: ExpenseItem[K]) => void;
    onToggleExpenseType: (id: string) => void;
    onMoveExpense: (index: number, dir: -1 | 1) => void;
    onRemoveExpense: (id: string) => void;
    onCopyNode: (node: SelectedNode) => void;
}

export const ExpenseList: React.FC<ExpenseListProps> = ({
    metrics: m,
    selectedNode,
    syncVersion,
    onSelectNode,
    onContextMenuNode,
    onAddExpense,
    onAddDebtExpense,
    onUpdateExpense,
    onToggleExpenseType,
    onMoveExpense,
    onRemoveExpense,
    onCopyNode
}) => {
    const items = m.computedExpenses;

    return (
        <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-md dark:shadow-lg transition-colors">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                        <i className="ph-bold ph-receipt text-rose-600 dark:text-rose-400" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Monthly Bills &amp; Debt Payments</h3>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={onAddExpense}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/30 text-xs font-semibold flex items-center gap-1 transition"
                    >
                        <i className="ph-bold ph-plus" /> Add Bill
                    </button>
                    <button
                        type="button"
                        onClick={onAddDebtExpense}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30 text-xs font-semibold flex items-center gap-1 transition"
                    >
                        <i className="ph-bold ph-credit-card" /> Add Debt Bill
                    </button>
                </div>
            </div>

            {/* Cashflow Balance Summary Bar (Highlights Negative Cashflow Deficit Clearly) */}
            {m.isDeficit ? (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/45 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-rose-900 dark:text-rose-200">
                        <i className="ph-bold ph-warning-circle text-rose-600 dark:text-rose-400 text-base shrink-0" />
                        <div>
                            <div className="font-bold">Monthly Cashflow Deficit</div>
                            <div className="text-[11px] text-rose-700 dark:text-rose-300/90">
                                Bills ({Utils.formatCurrency(m.totalExpenses)}/mo) exceed take-home ({Utils.formatCurrency(m.baselineNetIncome)}/mo)
                            </div>
                        </div>
                    </div>
                    <span className="font-mono text-sm font-extrabold text-rose-700 dark:text-rose-300 shrink-0">
                        {Utils.formatCurrency(m.netCashflow)}/mo
                    </span>
                </div>
            ) : (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-mono">
                    <span className="text-slate-600 dark:text-slate-400 font-sans">
                        Total Bills: <strong className="font-mono text-rose-700 dark:text-rose-300">-{Utils.formatCurrency(m.totalExpenses)}/mo</strong>
                    </span>
                    <span className="text-slate-600 dark:text-slate-400 font-sans">
                        Leftover: <strong className="font-mono text-emerald-700 dark:text-emerald-400">{Utils.formatCurrency(m.netCashflow)}/mo</strong>
                    </span>
                </div>
            )}

            <div className="space-y-2.5">
                {items.length === 0 ? (
                    <div className="text-center py-6 text-xs text-slate-500">
                        No monthly bills or debt payments added yet. Click &quot;+ Add Bill&quot; or &quot;+ Add Debt Bill&quot; above.
                    </div>
                ) : (
                    items.map((exp, idx) => {
                        const isDebt = exp.type === 'debt';
                        const isSelected = selectedNode?.kind === 'expense' && selectedNode.id === exp.id;
                        const rowBorder = isDebt
                            ? (exp.isCompleted ? 'border-emerald-400 dark:border-emerald-500/50 bg-emerald-50/70 dark:bg-emerald-950/15' : 'border-amber-300 dark:border-amber-500/35 bg-slate-50 dark:bg-slate-950')
                            : 'border-slate-200 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50 dark:bg-slate-950';

                        return (
                            <div
                                key={exp.id}
                                data-node-kind="expense"
                                data-node-id={exp.id}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectNode({ kind: 'expense', id: exp.id });
                                }}
                                onContextMenu={(e) => onContextMenuNode(e, { kind: 'expense', id: exp.id })}
                                className={`border ${rowBorder} ${isSelected ? 'node-selected' : ''} rounded-xl p-3 space-y-2.5 transition`}
                            >
                                {/* Row 1: Order, Type Toggle, Name, Actions */}
                                <div className="flex items-center gap-2">
                                    <div className="flex items-center gap-1 shrink-0">
                                        <div className="flex flex-col">
                                            <button
                                                type="button"
                                                onClick={() => onMoveExpense(idx, -1)}
                                                disabled={idx === 0}
                                                className="text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 text-xs leading-none p-0.5"
                                                title="Move Up"
                                            >
                                                <i className="ph-bold ph-caret-up" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onMoveExpense(idx, 1)}
                                                disabled={idx === items.length - 1}
                                                className="text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 text-xs leading-none p-0.5"
                                                title="Move Down"
                                            >
                                                <i className="ph-bold ph-caret-down" />
                                            </button>
                                        </div>
                                        <span className="font-mono text-xs text-slate-500 w-5 text-center">#{idx + 1}</span>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => onToggleExpenseType(exp.id)}
                                        className={`h-7 px-2 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 transition ${
                                            isDebt
                                                ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-200/70 dark:hover:bg-amber-500/25'
                                                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                                        }`}
                                        title="Switch between recurring monthly bill and compounding debt bill"
                                    >
                                        {isDebt ? '💳 Debt Bill' : '🧾 Bill'}
                                    </button>

                                    <input
                                        type="text"
                                        value={exp.name}
                                        placeholder="Bill or Debt Name"
                                        onChange={(e) => onUpdateExpense(exp.id, 'name', e.target.value)}
                                        className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 focus:border-rose-500 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-white outline-none"
                                    />

                                    <div className="flex items-center gap-0.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => onCopyNode({ kind: 'expense', id: exp.id })}
                                            className="text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 p-1.5 transition"
                                            title="Copy Bill (Cmd/Ctrl+C)"
                                        >
                                            <i className="ph ph-copy text-base" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onRemoveExpense(exp.id)}
                                            className="text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 p-1.5 transition"
                                            title="Delete Item"
                                        >
                                            <i className="ph ph-trash text-base" />
                                        </button>
                                    </div>
                                </div>

                                {/* Row 2: Category & Spacious Monthly Payment Amount */}
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                                    <div className="sm:col-span-6">
                                        <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">Category</label>
                                        <select
                                            value={exp.category}
                                            onChange={(e) => onUpdateExpense(exp.id, 'category', e.target.value)}
                                            className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 focus:border-rose-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 outline-none"
                                        >
                                            {EXPENSE_CATEGORIES.map(c => (
                                                <option key={c} value={c}>{c}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="sm:col-span-6">
                                        <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">Monthly Payment ($)</label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1.5 text-slate-500 font-mono text-xs">$</span>
                                            <NumberInput
                                                value={exp.amount}
                                                syncVersion={syncVersion}
                                                onChange={(val) => onUpdateExpense(exp.id, 'amount', val)}
                                                className={`w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 focus:border-rose-500 rounded-lg pl-7 pr-3 py-1.5 text-xs font-mono font-semibold ${isDebt ? 'text-amber-700 dark:text-amber-300' : 'text-rose-700 dark:text-rose-300'} outline-none`}
                                                title="Monthly Payment ($)"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {isDebt && (
                                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                            <div>
                                                <label className="block text-[10px] text-slate-600 dark:text-slate-400 mb-0.5">Original Loan ($)</label>
                                                <div className="relative">
                                                    <span className="absolute left-2.5 top-1.5 text-slate-500 font-mono text-xs">$</span>
                                                    <NumberInput
                                                        value={exp.initialPrincipal ?? exp.principal ?? 0}
                                                        syncVersion={syncVersion}
                                                        onChange={(val) => onUpdateExpense(exp.id, 'initialPrincipal', val)}
                                                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 focus:border-amber-500 rounded-lg pl-6 pr-2.5 py-1.5 text-xs font-mono text-slate-700 dark:text-slate-300 outline-none"
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="block text-[10px] text-slate-600 dark:text-slate-400 mb-0.5">Balance Owed ($)</label>
                                                <div className="relative">
                                                    <span className="absolute left-2.5 top-1.5 text-slate-500 font-mono text-xs">$</span>
                                                    <NumberInput
                                                        value={exp.principal ?? 0}
                                                        syncVersion={syncVersion}
                                                        onChange={(val) => onUpdateExpense(exp.id, 'principal', val)}
                                                        className="w-full bg-white dark:bg-slate-900 border border-amber-400 dark:border-amber-500/40 focus:border-amber-500 rounded-lg pl-6 pr-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white font-semibold outline-none"
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="block text-[10px] text-slate-600 dark:text-slate-400 mb-0.5">Interest (APR %)</label>
                                                <div className="relative">
                                                    <NumberInput
                                                        value={exp.apr ?? 0}
                                                        syncVersion={syncVersion}
                                                        max={100}
                                                        onChange={(val) => onUpdateExpense(exp.id, 'apr', val)}
                                                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 focus:border-amber-500 rounded-lg pl-2.5 pr-6 py-1.5 text-xs font-mono text-slate-900 dark:text-white outline-none"
                                                    />
                                                    <span className="absolute right-2.5 top-1.5 text-slate-500 font-mono text-xs">%</span>
                                                </div>
                                            </div>
                                        </div>

                                        {exp.isCompleted ? (
                                            <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/35 px-2.5 py-1.5 text-[11px] text-emerald-800 dark:text-emerald-200">
                                                <span className="flex items-center gap-1.5 font-semibold">
                                                    <i className="ph-fill ph-check-circle text-emerald-600 dark:text-emerald-400 text-sm" />
                                                    Paid Off! ({Utils.formatCurrency(exp.amount)}/mo freed up)
                                                </span>
                                                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">100%</span>
                                            </div>
                                        ) : exp.isInfinite ? (
                                            <div className="rounded-lg bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-500/40 px-2.5 py-1.5 text-[11px] text-rose-800 dark:text-rose-200">
                                                <i className="ph-bold ph-warning text-rose-600 dark:text-rose-400 mr-1" />
                                                Monthly payment ({Utils.formatCurrency(exp.amount)}/mo) must exceed monthly interest ({Utils.formatCurrency(exp.firstMonthInterest ?? 0, 2)}/mo) to pay off.
                                            </div>
                                        ) : (
                                            <div className="space-y-1.5">
                                                <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-900 rounded-full overflow-hidden border border-slate-300 dark:border-slate-800">
                                                    <div className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 dark:to-emerald-400 transition-all duration-300" style={{ width: `${exp.progressPct ?? 0}%` }} />
                                                </div>
                                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800/90 rounded-lg px-2.5 py-1.5">
                                                    <span className="text-slate-600 dark:text-slate-400">
                                                        Payoff: <strong className="text-amber-700 dark:text-amber-300">{exp.monthsToPayoff} mos</strong> ({Utils.formatPercent(exp.progressPct ?? 0)})
                                                    </span>
                                                    <span className="text-slate-600 dark:text-slate-400">
                                                        Interest: <strong className="text-rose-700 dark:text-rose-300">{Utils.formatCurrency(exp.totalInterestPaid ?? 0)}</strong>
                                                    </span>
                                                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                                        +{Utils.formatCurrency(exp.amount)}/mo freed {exp.projectedDate}
                                                    </span>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};
