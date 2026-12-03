import React from 'react';
import type {
    BudgetState,
    ComputedGoal,
    ComputedGroup,
    DropPreview,
    GoalItem,
    GoalType,
    PriorityGroup,
    SelectedNode,
    SimulationMetrics
} from '../types';
import { Utils } from '../utils';
import { NumberInput } from './NumberInput';

interface GoalStepsEditorProps {
    state: BudgetState;
    metrics: SimulationMetrics;
    dropPreview: DropPreview | null;
    selectedNode: SelectedNode | null;
    syncVersion: number;
    onSelectNode: (node: SelectedNode) => void;
    onContextMenuNode: (e: React.MouseEvent, node: SelectedNode) => void;
    onToggleAllSteps: () => void;
    onAddGroup: () => void;
    onToggleGroupCollapse: (id: string) => void;
    onMoveGroup: (index: number, dir: -1 | 1) => void;
    onUpdateGroupName: (id: string, name: string) => void;
    onRemoveGroup: (id: string) => void;
    onDistributeStepEvenly: (groupId: string) => void;
    onAddGoalToGroup: (groupId: string) => void;
    onToggleGoalCollapse: (id: string) => void;
    onUpdateGoal: <K extends keyof GoalItem>(id: string, field: K, value: GoalItem[K]) => void;
    onMoveGoalToGroup: (id: string, nextGroupId: string) => void;
    onRemoveGoal: (id: string) => void;
    onApplyRequiredDebt: (id: string, requiredPayment: number) => void;
    onCopyNode: (node: SelectedNode) => void;
}

const GoalDropPreview: React.FC<{ goal: ComputedGoal; group: ComputedGroup; gIdx: number }> = ({ goal, group, gIdx }) => {
    const typeIcon = goal.type === 'debt' ? '💳' : goal.type === 'pretax' ? '🛡️' : '💰';
    return (
        <div
            data-key="list-goal-drop-preview"
            className="drop-preview-card pointer-events-none rounded-2xl border-2 border-dashed border-indigo-500 bg-indigo-500/10 dark:bg-indigo-500/15 px-4 py-3 flex items-center justify-between gap-3"
        >
            <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <i className="ph-bold ph-arrow-down text-xs" />
                </span>
                <span className="text-xs shrink-0">{typeIcon}</span>
                <div className="min-w-0">
                    <div className="text-xs font-bold text-indigo-800 dark:text-indigo-200 truncate">
                        Drop &quot;{goal.name}&quot; here
                    </div>
                    <div className="text-[11px] text-indigo-600 dark:text-indigo-300/80">
                        Moves into Step {gIdx + 1}: {group.name}
                    </div>
                </div>
            </div>
            <span className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                {Utils.formatCurrency(goal.allocation)}/mo
            </span>
        </div>
    );
};

const StepDropPreview: React.FC<{ group: ComputedGroup; newStepNumber: number }> = ({ group, newStepNumber }) => (
    <div
        data-key="list-step-drop-preview"
        className="drop-preview-card pointer-events-none rounded-2xl border-2 border-dashed border-indigo-500 bg-indigo-500/10 dark:bg-indigo-500/15 px-4 py-3.5 flex items-center justify-between gap-3"
    >
        <div className="flex items-center gap-2.5">
            <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-mono text-xs font-bold">
                New Step {newStepNumber}
            </span>
            <span className="text-xs font-bold text-indigo-900 dark:text-indigo-100">
                Reorder &quot;{group.name}&quot; here
            </span>
        </div>
        <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
            {group.goals.length} {group.goals.length === 1 ? 'goal' : 'goals'}
        </span>
    </div>
);

interface GoalCardProps {
    goal: ComputedGoal;
    group: ComputedGroup;
    allGroups: PriorityGroup[];
    isBeingDragged: boolean;
    isCollapsed: boolean;
    isSelected: boolean;
    syncVersion: number;
    onSelectNode: (node: SelectedNode) => void;
    onContextMenuNode: (e: React.MouseEvent, node: SelectedNode) => void;
    onToggleGoalCollapse: (id: string) => void;
    onUpdateGoal: <K extends keyof GoalItem>(id: string, field: K, value: GoalItem[K]) => void;
    onMoveGoalToGroup: (id: string, nextGroupId: string) => void;
    onRemoveGoal: (id: string) => void;
    onApplyRequiredDebt: (id: string, requiredPayment: number) => void;
    onCopyNode: (node: SelectedNode) => void;
}

const GoalCard: React.FC<GoalCardProps> = ({
    goal,
    group,
    allGroups,
    isBeingDragged,
    isCollapsed,
    isSelected,
    syncVersion,
    onSelectNode,
    onContextMenuNode,
    onToggleGoalCollapse,
    onUpdateGoal,
    onMoveGoalToGroup,
    onRemoveGoal,
    onApplyRequiredDebt,
    onCopyNode
}) => {
    const stepCashflow = group ? group.stepAvailableCashflow : 0;
    const maxSlider = Math.max(1000, stepCashflow, Number(goal.allocation) || 0);
    const hasBoost = Boolean(goal.maxBoostedPayment && goal.maxBoostedPayment > goal.monthlyPayment + 1e-4);
    const typeIcon = goal.type === 'debt' ? '💳' : goal.type === 'pretax' ? '🛡️' : '💰';
    const cardContainerClass = goal.isCompleted
        ? 'bg-emerald-50/70 dark:bg-emerald-950/15 border-emerald-400 dark:border-emerald-500/60 shadow-emerald-950/10'
        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500/50';

    if (isCollapsed) {
        return (
            <div
                data-goal-card={goal.id}
                data-node-kind="goal"
                data-node-id={goal.id}
                data-is-dragged={isBeingDragged ? 'true' : undefined}
                draggable
                onClick={(e) => {
                    e.stopPropagation();
                    onSelectNode({ kind: 'goal', id: goal.id });
                }}
                onContextMenu={(e) => onContextMenuNode(e, { kind: 'goal', id: goal.id })}
                className={`border ${cardContainerClass} ${isSelected ? 'node-selected' : ''} ${isBeingDragged ? 'opacity-40 scale-[0.99] border-dashed' : ''} rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 transition shadow-sm`}
            >
                <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                    <span className="cursor-grab active:cursor-grabbing text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-300 p-0.5 shrink-0" title="Drag goal to another Priority Step">
                        <i className="ph-bold ph-dots-six-vertical text-base" />
                    </span>
                    <button
                        type="button"
                        onClick={() => onToggleGoalCollapse(goal.id)}
                        className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition shrink-0"
                        title="Expand Goal Details"
                    >
                        <i className="ph-bold ph-caret-right text-xs" />
                    </button>
                    <span className="text-xs shrink-0">{goal.isCompleted ? '✅' : typeIcon}</span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{goal.name}</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                        {Utils.formatCurrency(goal.allocation)}/mo
                    </span>
                    {goal.isCompleted ? (
                        <span className="h-6 px-2.5 rounded-full inline-flex items-center text-[11px] font-bold leading-none whitespace-nowrap bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300">
                            100% Complete
                        </span>
                    ) : (
                        <span className="h-6 px-2.5 rounded-full inline-flex items-center text-[11px] font-mono font-semibold leading-none whitespace-nowrap bg-amber-100/70 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300">
                            {goal.projectedDate} ({Utils.formatPercent(goal.progressPct)})
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={() => onCopyNode({ kind: 'goal', id: goal.id })}
                        className="text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 p-1 transition"
                        title="Copy Goal (Cmd/Ctrl+C)"
                    >
                        <i className="ph ph-copy text-sm" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onRemoveGoal(goal.id)}
                        className="text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 p-1 transition"
                        title="Delete Goal"
                    >
                        <i className="ph ph-trash text-sm" />
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div
            data-goal-card={goal.id}
            data-node-kind="goal"
            data-node-id={goal.id}
            data-is-dragged={isBeingDragged ? 'true' : undefined}
            draggable
            onClick={(e) => {
                e.stopPropagation();
                onSelectNode({ kind: 'goal', id: goal.id });
            }}
            onContextMenu={(e) => onContextMenuNode(e, { kind: 'goal', id: goal.id })}
            className={`border ${cardContainerClass} ${isSelected ? 'node-selected' : ''} ${isBeingDragged ? 'opacity-40 scale-[0.99] border-dashed' : ''} rounded-2xl p-4 space-y-3 transition shadow-sm`}
        >
            {/* Goal Header Row 1: Name & Actions */}
            <div className="space-y-2">
                <div className="flex items-center gap-2">
                    <span className="cursor-grab active:cursor-grabbing text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-300 p-1 shrink-0" title="Drag goal to another Priority Step">
                        <i className="ph-bold ph-dots-six-vertical text-base" />
                    </span>
                    <button
                        type="button"
                        onClick={() => onToggleGoalCollapse(goal.id)}
                        className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition shrink-0"
                        title="Collapse Goal Details"
                    >
                        <i className="ph-bold ph-caret-down text-xs" />
                    </button>
                    {goal.isCompleted && (
                        <i className="ph-fill ph-check-circle text-emerald-600 dark:text-emerald-400 text-lg shrink-0" title="Goal Completed" />
                    )}
                    <input
                        type="text"
                        value={goal.name}
                        placeholder="Goal Name"
                        onChange={(e) => onUpdateGoal(goal.id, 'name', e.target.value)}
                        className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 focus:border-indigo-500 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white outline-none"
                    />
                    <div className="flex items-center gap-0.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => onCopyNode({ kind: 'goal', id: goal.id })}
                            className="text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 p-1.5 transition"
                            title="Copy Goal (Cmd/Ctrl+C)"
                        >
                            <i className="ph ph-copy text-sm" />
                        </button>
                        <button
                            type="button"
                            onClick={() => onRemoveGoal(goal.id)}
                            className="text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 p-1.5 transition"
                            title="Delete Goal"
                        >
                            <i className="ph ph-trash text-sm" />
                        </button>
                    </div>
                </div>

                {/* Goal Header Row 2: Step & Type Selectors */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                        value={goal.groupId}
                        onChange={(e) => onMoveGoalToGroup(goal.id, e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 outline-none truncate"
                        title="Move Goal to Step"
                    >
                        {allGroups.map((g, idx) => (
                            <option key={g.id} value={g.id}>Step {idx + 1}: {g.name}</option>
                        ))}
                    </select>
                    <select
                        value={goal.type}
                        onChange={(e) => onUpdateGoal(goal.id, 'type', e.target.value as GoalType)}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none"
                    >
                        <option value="debt">💳 Pay Off Debt</option>
                        <option value="pretax">🛡️ Pre-Tax 401(k) / IRA</option>
                        <option value="savings">💰 Cash Savings</option>
                    </select>
                </div>
            </div>

            {/* Monthly Payment & Progress Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-5">
                    <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                        <span className="text-slate-600 dark:text-slate-400 font-medium">Monthly Payment ($)</span>
                        <span className="font-mono text-indigo-700 dark:text-indigo-300 font-semibold whitespace-nowrap">
                            {Utils.formatPercent(goal.pctOfCashflow)} of step
                        </span>
                    </div>
                    <div className="relative">
                        <span className="absolute left-3 top-2 text-slate-500 font-mono text-xs">$</span>
                        <NumberInput
                            value={goal.allocation}
                            syncVersion={syncVersion}
                            onChange={(val) => onUpdateGoal(goal.id, 'allocation', val)}
                            className="w-full bg-slate-50 dark:bg-slate-900 border border-indigo-300 dark:border-indigo-500/40 focus:border-indigo-500 rounded-xl pl-7 pr-3 py-1.5 text-sm font-mono font-bold text-indigo-700 dark:text-indigo-300 outline-none"
                        />
                    </div>
                </div>
                <div className="sm:col-span-7 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                        <span className="truncate">Range ({Utils.formatCurrency(0)} – {Utils.formatCurrency(maxSlider)})</span>
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                            {Utils.formatPercent(goal.progressPct)} complete
                        </span>
                    </div>
                    <input
                        type="range"
                        value={Math.min(maxSlider, Number(goal.allocation) || 0)}
                        min={0}
                        max={maxSlider}
                        step="0.01"
                        onChange={(e) => onUpdateGoal(goal.id, 'allocation', parseFloat(e.target.value) || 0)}
                        className="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg"
                    />
                    <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-300" style={{ width: `${goal.progressPct}%` }} />
                    </div>
                </div>
            </div>

            {/* Type-Specific Controls & Simulation Summary */}
            {goal.type === 'debt' && (
                <>
                    <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                                <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Original Loan ($)</label>
                                <div className="relative">
                                    <span className="absolute left-2.5 top-1.5 text-slate-500 font-mono text-xs">$</span>
                                    <NumberInput
                                        value={goal.initialPrincipal ?? goal.principal ?? 0}
                                        syncVersion={syncVersion}
                                        onChange={(val) => onUpdateGoal(goal.id, 'initialPrincipal', val)}
                                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-rose-500 rounded-lg pl-6 pr-2.5 py-1.5 text-xs font-mono text-slate-700 dark:text-slate-300 outline-none"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Balance Owed ($)</label>
                                <div className="relative">
                                    <span className="absolute left-2.5 top-1.5 text-slate-500 font-mono text-xs">$</span>
                                    <NumberInput
                                        value={goal.principal ?? 0}
                                        syncVersion={syncVersion}
                                        onChange={(val) => onUpdateGoal(goal.id, 'principal', val)}
                                        className="w-full bg-slate-50 dark:bg-slate-900 border border-rose-400 dark:border-rose-500/40 focus:border-rose-500 rounded-lg pl-6 pr-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white font-semibold outline-none"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Interest Rate (APR %)</label>
                                <div className="relative">
                                    <NumberInput
                                        value={goal.apr ?? 0}
                                        syncVersion={syncVersion}
                                        max={100}
                                        onChange={(val) => onUpdateGoal(goal.id, 'apr', val)}
                                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-rose-500 rounded-lg pl-2.5 pr-6 py-1.5 text-xs font-mono text-slate-900 dark:text-white outline-none"
                                    />
                                    <span className="absolute right-2.5 top-1.5 text-slate-500 font-mono text-xs">%</span>
                                </div>
                            </div>
                            <div>
                                <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Target Months</label>
                                <NumberInput
                                    value={goal.targetMonths ?? 12}
                                    syncVersion={syncVersion}
                                    min={1}
                                    max={600}
                                    onChange={(val) => onUpdateGoal(goal.id, 'targetMonths', val)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-rose-500 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white outline-none"
                                />
                            </div>
                        </div>

                        {!goal.isCompleted && (goal.requiredPaymentForTarget ?? 0) > 0 && (
                            <div className="flex items-center justify-end">
                                <button
                                    type="button"
                                    onClick={() => onApplyRequiredDebt(goal.id, goal.requiredPaymentForTarget ?? 0)}
                                    className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-300 dark:border-rose-500/30 text-[11px] font-semibold text-rose-800 dark:text-rose-300 inline-flex items-center gap-1.5 transition"
                                    title={`Set monthly payment to ${Utils.formatCurrency(goal.requiredPaymentForTarget ?? 0, 2)}/mo to pay off in ${goal.targetMonths} months`}
                                >
                                    <i className="ph-bold ph-lightning" />
                                    Set payment to {Utils.formatCurrency(goal.requiredPaymentForTarget ?? 0)}/mo ({goal.targetMonths} mo target)
                                </button>
                            </div>
                        )}
                    </div>

                    {goal.isCompleted ? (
                        <div className="bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/40 rounded-xl p-3 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-emerald-200 dark:bg-emerald-500/20 border border-emerald-400 dark:border-emerald-400/50 flex items-center justify-center shrink-0">
                                    <i className="ph-fill ph-check-circle text-emerald-600 dark:text-emerald-400 text-xl" />
                                </div>
                                <div>
                                    <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">Congratulations! This debt is completely paid off!</div>
                                    <div className="text-[11px] text-emerald-800 dark:text-emerald-300/80">100% of its monthly share now rolls forward to your next priority goals.</div>
                                </div>
                            </div>
                            <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 shrink-0">100% Paid</span>
                        </div>
                    ) : goal.isInfinite ? (
                        <div className="bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-500/40 rounded-xl p-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
                            <i className="ph-bold ph-warning text-rose-600 dark:text-rose-400 text-base shrink-0" />
                            <span>
                                Payment ({Utils.formatCurrency(goal.monthlyPayment)}/mo) is below monthly interest ({Utils.formatCurrency(goal.firstMonthInterest ?? 0, 2)}/mo). Increase your payment to pay this down.
                            </span>
                        </div>
                    ) : (
                        <div className="bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800/90 rounded-xl p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                            <div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-sans">Paid Off So Far</div>
                                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                                    {Utils.formatCurrency(goal.paidOffSoFar ?? 0)} ({Utils.formatPercent(goal.progressPct)})
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-sans">Debt-Free Date</div>
                                <div className="text-xs font-bold text-amber-700 dark:text-amber-300">
                                    {goal.projectedDate} ({goal.finishMonthFromNow} mos)
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-sans">Est. Total Interest</div>
                                <div className="text-xs font-bold text-rose-700 dark:text-rose-300">
                                    {Utils.formatCurrency(goal.totalInterestPaid ?? 0)}
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-sans">Monthly Payment</div>
                                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                    {Utils.formatCurrency(goal.monthlyPayment)}/mo
                                    {hasBoost && (
                                        <span className="text-emerald-600 dark:text-emerald-400"> → {Utils.formatCurrency(goal.maxBoostedPayment ?? 0)}/mo</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}

            {goal.type === 'pretax' && (
                <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                        <div>
                            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Current Saved ($)</label>
                            <div className="relative">
                                <span className="absolute left-2.5 top-1.5 text-slate-500 font-mono text-xs">$</span>
                                <NumberInput
                                    value={goal.currentSaved ?? 0}
                                    syncVersion={syncVersion}
                                    onChange={(val) => onUpdateGoal(goal.id, 'currentSaved', val)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-emerald-400 dark:border-emerald-500/40 focus:border-emerald-500 rounded-lg pl-6 pr-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white font-semibold outline-none"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Target Nest Egg ($)</label>
                            <div className="relative">
                                <span className="absolute left-2.5 top-1.5 text-slate-500 font-mono text-xs">$</span>
                                <NumberInput
                                    value={goal.targetAmount ?? 0}
                                    syncVersion={syncVersion}
                                    onChange={(val) => onUpdateGoal(goal.id, 'targetAmount', val)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 rounded-lg pl-6 pr-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white outline-none"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Est. Growth (%/yr)</label>
                            <div className="relative">
                                <NumberInput
                                    value={goal.apr ?? 0}
                                    syncVersion={syncVersion}
                                    max={50}
                                    onChange={(val) => onUpdateGoal(goal.id, 'apr', val)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 rounded-lg pl-2.5 pr-6 py-1.5 text-xs font-mono text-slate-900 dark:text-white outline-none"
                                />
                                <span className="absolute right-2.5 top-1.5 text-slate-500 font-mono text-xs">%</span>
                            </div>
                        </div>
                    </div>

                    {goal.isCompleted ? (
                        <div className="bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/40 rounded-xl p-3 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-emerald-200 dark:bg-emerald-500/20 border border-emerald-400 dark:border-emerald-400/50 flex items-center justify-center shrink-0">
                                    <i className="ph-fill ph-check-circle text-emerald-600 dark:text-emerald-400 text-xl" />
                                </div>
                                <div>
                                    <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                                        Congratulations! You reached your {Utils.formatCurrency(goal.targetAmount ?? 0)} retirement target!
                                    </div>
                                    <div className="text-[11px] text-emerald-800 dark:text-emerald-300/80">Your monthly cashflow now rolls forward to your remaining goals.</div>
                                </div>
                            </div>
                            <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 shrink-0">100% Funded</span>
                        </div>
                    ) : (
                        <div className="bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-300 dark:border-emerald-500/30 rounded-xl p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                            <div>
                                <div className="text-[10px] text-emerald-700 dark:text-emerald-300/80 font-sans">Your Gross Deposit</div>
                                <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300">{Utils.formatCurrency(goal.effectiveMonthlyImpact)}/mo</div>
                            </div>
                            <div>
                                <div className="text-[10px] text-emerald-700 dark:text-emerald-300/80 font-sans">Employer Match</div>
                                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">+{Utils.formatCurrency(goal.employerMatchMonthly)}/mo</div>
                            </div>
                            <div>
                                <div className="text-[10px] text-emerald-700 dark:text-emerald-300/80 font-sans">Tax Saved / Mo</div>
                                <div className="text-xs font-bold text-sky-700 dark:text-sky-300">+{Utils.formatCurrency(goal.taxSavingsMonthly)}/mo</div>
                            </div>
                            <div>
                                <div className="text-[10px] text-emerald-700 dark:text-emerald-300/80 font-sans">Target Reached</div>
                                <div className="text-xs font-bold text-amber-700 dark:text-amber-300">
                                    {goal.projectedDate} ({Utils.formatPercent(goal.progressPct)})
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}

            {goal.type === 'savings' && (
                <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                        <div>
                            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Current Amount Saved ($)</label>
                            <div className="relative">
                                <span className="absolute left-2.5 top-1.5 text-slate-500 font-mono text-xs">$</span>
                                <NumberInput
                                    value={goal.currentSaved ?? 0}
                                    syncVersion={syncVersion}
                                    onChange={(val) => onUpdateGoal(goal.id, 'currentSaved', val)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-sky-400 dark:border-sky-500/40 focus:border-sky-500 rounded-lg pl-6 pr-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white font-semibold outline-none"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Target Savings Goal ($)</label>
                            <div className="relative">
                                <span className="absolute left-2.5 top-1.5 text-slate-500 font-mono text-xs">$</span>
                                <NumberInput
                                    value={goal.targetAmount ?? 0}
                                    syncVersion={syncVersion}
                                    onChange={(val) => onUpdateGoal(goal.id, 'targetAmount', val)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-sky-500 rounded-lg pl-6 pr-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white outline-none"
                                />
                            </div>
                        </div>
                    </div>

                    {goal.isCompleted ? (
                        <div className="bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/40 rounded-xl p-3 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-emerald-200 dark:bg-emerald-500/20 border border-emerald-400 dark:border-emerald-400/50 flex items-center justify-center shrink-0">
                                    <i className="ph-fill ph-check-circle text-emerald-600 dark:text-emerald-400 text-xl" />
                                </div>
                                <div>
                                    <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                                        Congratulations! Savings goal of {Utils.formatCurrency(goal.targetAmount ?? 0)} reached!
                                    </div>
                                    <div className="text-[11px] text-emerald-800 dark:text-emerald-300/80">Your monthly cashflow automatically rolls forward to the next step.</div>
                                </div>
                            </div>
                            <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 shrink-0">100% Saved</span>
                        </div>
                    ) : (
                        <div className="bg-sky-50 dark:bg-sky-950/25 border border-sky-300 dark:border-sky-500/30 rounded-xl p-2.5 grid grid-cols-3 gap-2 text-xs font-mono">
                            <div>
                                <div className="text-[10px] text-sky-700 dark:text-sky-300/80 font-sans">Saved Progress</div>
                                <div className="text-xs font-bold text-sky-800 dark:text-sky-300">
                                    {Utils.formatCurrency(goal.currentSaved ?? 0)} ({Utils.formatPercent(goal.progressPct)})
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] text-sky-700 dark:text-sky-300/80 font-sans">Est. Total in 12 Mos</div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white">{Utils.formatCurrency(goal.futureValue12Mo ?? 0)}</div>
                            </div>
                            <div>
                                <div className="text-[10px] text-sky-700 dark:text-sky-300/80 font-sans">Goal Reached</div>
                                <div className="text-xs font-bold text-amber-700 dark:text-amber-300">{goal.projectedDate}</div>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};

export const GoalStepsEditor: React.FC<GoalStepsEditorProps> = ({
    state,
    metrics: m,
    dropPreview,
    selectedNode,
    syncVersion,
    onSelectNode,
    onContextMenuNode,
    onToggleAllSteps,
    onAddGroup,
    onToggleGroupCollapse,
    onMoveGroup,
    onUpdateGroupName,
    onRemoveGroup,
    onDistributeStepEvenly,
    onAddGoalToGroup,
    onToggleGoalCollapse,
    onUpdateGoal,
    onMoveGoalToGroup,
    onRemoveGoal,
    onApplyRequiredDebt,
    onCopyNode
}) => {
    const collapsedGroups = state.ui?.collapsedGroups || {};
    const collapsedGoals = state.ui?.collapsedGoals || {};
    const anyExpanded = m.computedGroups.some(g => !collapsedGroups[g.id]);

    const activePreview = (dropPreview && dropPreview.view === 'list') ? dropPreview : null;
    const isGoalDrag = activePreview?.kind === 'goal';
    const isGroupDrag = activePreview?.kind === 'group';
    const draggedGoal = isGoalDrag ? m.computedGoals.find(g => g.id === activePreview?.draggedId) ?? null : null;
    const draggedGroup = isGroupDrag ? m.computedGroups.find(g => g.id === activePreview?.draggedId) ?? null : null;

    return (
        <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-md dark:shadow-lg transition-colors">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                        <i className="ph-bold ph-target text-amber-600 dark:text-amber-400" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Avalanche Priority Steps &amp; Goals</h3>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={onToggleAllSteps}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-medium flex items-center gap-1 transition"
                        title="Collapse or expand all steps"
                    >
                        <i className={`ph-bold ${anyExpanded ? 'ph-arrows-in-line-vertical' : 'ph-arrows-out-line-vertical'}`} />
                        <span>{anyExpanded ? 'Collapse All' : 'Expand All'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={onAddGroup}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-600/20 transition"
                    >
                        <i className="ph-bold ph-plus-circle" /> Add Priority Step
                    </button>
                </div>
            </div>

            <div id="goals-list-container" className="space-y-6">
                {m.computedGroups.map((group, gIdx) => {
                    const isFirst = gIdx === 0;
                    const isGroupCollapsed = Boolean(collapsedGroups[group.id]);
                    const isGroupSelected = selectedNode?.kind === 'group' && selectedNode.id === group.id;
                    const isBeingDraggedGroup = dropPreview?.kind === 'group' && dropPreview.draggedId === group.id;
                    const showGroupPreviewBefore = Boolean(isGroupDrag && draggedGroup && activePreview?.showPreview && activePreview.targetGroupId === group.id && activePreview.position === 'before');
                    const showGroupPreviewAfter = Boolean(isGroupDrag && draggedGroup && activePreview?.showPreview && activePreview.targetGroupId === group.id && activePreview.position === 'after');
                    const isGoalTargetGroup = Boolean(isGoalDrag && draggedGoal && activePreview?.targetGroupId === group.id);

                    const groupBorder = isGoalTargetGroup
                        ? 'border-indigo-500 ring-2 ring-indigo-500/60 bg-indigo-50/60 dark:bg-indigo-950/25 shadow-lg shadow-indigo-500/10'
                        : group.isGroupCompleted
                            ? 'border-emerald-400 dark:border-emerald-500/60 bg-slate-50/90 dark:bg-slate-950/60'
                            : (group.stepIsDeficit || group.isOverAllocated)
                                ? 'border-rose-400 dark:border-rose-500/60 bg-slate-50/90 dark:bg-slate-950/60'
                                : group.isUnderAllocated
                                    ? 'border-amber-400 dark:border-amber-500/50 bg-slate-50/90 dark:bg-slate-950/60'
                                    : isFirst
                                        ? 'border-indigo-300 dark:border-indigo-500/60 bg-slate-50/90 dark:bg-slate-950/60'
                                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60';

                    const poolDisplay = Utils.formatCurrency(group.stepNetCashflow);
                    const goalCountLabel = `${group.goals.length} ${group.goals.length === 1 ? 'goal' : 'goals'}`;

                    return (
                        <React.Fragment key={group.id}>
                            {showGroupPreviewBefore && draggedGroup && (
                                <StepDropPreview group={draggedGroup} newStepNumber={activePreview?.newStepNumber ?? gIdx + 1} />
                            )}

                            <div
                                data-group-dropzone={group.id}
                                data-node-kind="group"
                                data-node-id={group.id}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectNode({ kind: 'group', id: group.id });
                                }}
                                onContextMenu={(e) => onContextMenuNode(e, { kind: 'group', id: group.id })}
                                className={`border-2 ${groupBorder} ${isGroupSelected ? 'node-selected' : ''} ${isBeingDraggedGroup ? 'stage-stack-dragging' : ''} rounded-2xl overflow-hidden transition-all`}
                            >
                                {/* Structured 2-Row Step Header (Zero Pill Overlap) */}
                                <div
                                    data-group-handle={group.id}
                                    draggable
                                    className={`bg-white dark:bg-slate-900/95 ${isGroupCollapsed ? '' : 'border-b border-slate-200 dark:border-slate-800'} px-4 py-3 space-y-2.5`}
                                >
                                    {/* Row 1: Reorder, Collapse, Step Badge, Full-Width Name, Copy/Delete */}
                                    <div className="flex items-center gap-2">
                                        <span className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 p-0.5 shrink-0" title="Drag to reorder Priority Step">
                                            <i className="ph-bold ph-dots-six-vertical text-base" />
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => onToggleGroupCollapse(group.id)}
                                            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition shrink-0"
                                            title={isGroupCollapsed ? 'Expand Priority Step' : 'Collapse Priority Step'}
                                        >
                                            <i className={`ph-bold ${isGroupCollapsed ? 'ph-caret-right' : 'ph-caret-down'} text-sm`} />
                                        </button>
                                        <div className="flex flex-col shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => onMoveGroup(gIdx, -1)}
                                                disabled={gIdx === 0}
                                                className="text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 text-xs leading-none p-0.5"
                                                title="Move Step Earlier"
                                            >
                                                <i className="ph-bold ph-caret-up" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onMoveGroup(gIdx, 1)}
                                                disabled={gIdx === m.computedGroups.length - 1}
                                                className="text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 text-xs leading-none p-0.5"
                                                title="Move Step Later"
                                            >
                                                <i className="ph-bold ph-caret-down" />
                                            </button>
                                        </div>
                                        <span className="h-6 px-2 rounded-md inline-flex items-center bg-indigo-100 dark:bg-indigo-500/20 border border-indigo-300 dark:border-indigo-500/40 text-indigo-800 dark:text-indigo-300 font-mono text-[11px] font-bold whitespace-nowrap shrink-0">
                                            Step {gIdx + 1}
                                        </span>
                                        <input
                                            type="text"
                                            value={group.name}
                                            placeholder="Step Name"
                                            onChange={(e) => onUpdateGroupName(group.id, e.target.value)}
                                            className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 focus:border-indigo-500 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900 dark:text-white outline-none"
                                        />
                                        <div className="flex items-center gap-0.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => onCopyNode({ kind: 'group', id: group.id })}
                                                className="text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 p-1.5 transition"
                                                title="Copy Priority Step (Cmd/Ctrl+C)"
                                            >
                                                <i className="ph ph-copy text-sm" />
                                            </button>
                                            {m.computedGroups.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => onRemoveGroup(group.id)}
                                                    className="text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 p-1.5 transition"
                                                    title="Delete Step"
                                                >
                                                    <i className="ph ph-trash text-sm" />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Row 2: Clean Uniform Status Pills */}
                                    <div className="flex flex-wrap items-center gap-2 pl-1">
                                        {group.isGroupCompleted ? (
                                            <span className="goal-complete-badge h-6 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-bold leading-none whitespace-nowrap bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-400/50">
                                                <i className="ph-fill ph-check-circle text-emerald-600 dark:text-emerald-400" /> Step Complete!
                                            </span>
                                        ) : group.stepIsDeficit ? (
                                            <span className="h-6 px-2.5 rounded-full inline-flex items-center text-[11px] font-semibold leading-none whitespace-nowrap bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-500/40">
                                                {isFirst ? 'Active Now' : `Starts ${group.stageStartDate}`} • Deficit {poolDisplay}/mo
                                            </span>
                                        ) : isFirst ? (
                                            <span className="h-6 px-2.5 rounded-full inline-flex items-center text-[11px] font-semibold leading-none whitespace-nowrap bg-indigo-100 dark:bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-500/30">
                                                Active Now • {Utils.formatCurrency(group.groupTotalNetAllocated)} / {poolDisplay}/mo
                                            </span>
                                        ) : (
                                            <span className="h-6 px-2.5 rounded-full inline-flex items-center text-[11px] font-medium leading-none whitespace-nowrap bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                                                Starts {group.stageStartDate} • {Utils.formatCurrency(group.groupTotalNetAllocated)} / {poolDisplay}/mo
                                            </span>
                                        )}

                                        <span className="h-6 px-2.5 rounded-full inline-flex items-center text-[11px] font-mono font-semibold leading-none whitespace-nowrap text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30">
                                            Target: {group.stageProjectedDate}
                                        </span>

                                        {isGroupCollapsed && (
                                            <span className="h-6 px-2.5 rounded-full inline-flex items-center text-[11px] font-medium leading-none whitespace-nowrap bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                {goalCountLabel}
                                            </span>
                                        )}

                                        {isGoalTargetGroup && (
                                            <span className="h-6 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-bold leading-none whitespace-nowrap bg-indigo-600 text-white shadow-sm">
                                                <i className="ph-bold ph-arrow-bend-down-right" /> Drop Target
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {isGroupCollapsed ? (
                                    isGoalTargetGroup && activePreview?.showPreview && draggedGoal && (
                                        <div className="p-3 bg-indigo-50/40 dark:bg-indigo-950/20">
                                            <GoalDropPreview goal={draggedGoal} group={group} gIdx={gIdx} />
                                        </div>
                                    )
                                ) : (
                                    <div className="p-4 space-y-3.5">
                                        {!group.isGroupCompleted && group.stepIsDeficit && (
                                            <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/40 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200">
                                                <div className="flex items-center gap-2">
                                                    <i className="ph-bold ph-warning text-rose-600 dark:text-rose-400 text-base shrink-0" />
                                                    <span>
                                                        <strong>Negative cashflow of {Utils.formatCurrency(group.stepNetCashflow)}/mo</strong>
                                                        {group.groupTotalNetAllocated > 0 && (
                                                            <> (total shortfall <strong>{Utils.formatCurrency(-group.totalShortfallAmount)}/mo</strong> including {Utils.formatCurrency(group.groupTotalNetAllocated)}/mo in goals)</>
                                                        )}
                                                        . Lower bills or increase income to fund goals.
                                                    </span>
                                                </div>
                                                {group.groupTotalNetAllocated > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onDistributeStepEvenly(group.id)}
                                                        className="px-2.5 py-1 rounded-lg bg-rose-200/70 hover:bg-rose-200 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 border border-rose-400 dark:border-rose-400/40 text-rose-900 dark:text-rose-200 text-[11px] font-semibold transition shrink-0"
                                                    >
                                                        Zero Goal Payments
                                                    </button>
                                                )}
                                            </div>
                                        )}

                                        {group.isUnderAllocated && (
                                            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
                                                <div className="flex items-center gap-2">
                                                    <i className="ph-bold ph-warning-circle text-amber-600 dark:text-amber-400 text-base shrink-0" />
                                                    <span>
                                                        <strong>{Utils.formatCurrency(group.unallocatedAmount)}/mo unallocated</strong> ({Utils.formatPercent(group.allocatedPct)} of your {Utils.formatCurrency(group.stepAvailableCashflow)}/mo available cashflow
                                                        {group.freedBeforeStepStart > 0 ? `, including +${Utils.formatCurrency(group.freedBeforeStepStart)}/mo freed from paid-off debt bills` : ''}).
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => onDistributeStepEvenly(group.id)}
                                                    className="px-2.5 py-1 rounded-lg bg-amber-200/70 hover:bg-amber-200 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 border border-amber-400 dark:border-amber-400/40 text-amber-900 dark:text-amber-200 text-[11px] font-semibold transition shrink-0"
                                                >
                                                    Split 100% Evenly
                                                </button>
                                            </div>
                                        )}

                                        {group.isOverAllocated && (
                                            <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/40 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200">
                                                <div className="flex items-center gap-2">
                                                    <i className="ph-bold ph-warning text-rose-600 dark:text-rose-400 text-base shrink-0" />
                                                    <span>
                                                        <strong>Over-allocated by {Utils.formatCurrency(Math.abs(group.unallocatedAmount))}/mo</strong> ({Utils.formatPercent(group.allocatedPct)} of your {Utils.formatCurrency(group.stepAvailableCashflow)}/mo available cashflow).
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => onDistributeStepEvenly(group.id)}
                                                    className="px-2.5 py-1 rounded-lg bg-rose-200/70 hover:bg-rose-200 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 border border-rose-400 dark:border-rose-400/40 text-rose-900 dark:text-rose-200 text-[11px] font-semibold transition shrink-0"
                                                >
                                                    Fit to Cashflow Evenly
                                                </button>
                                            </div>
                                        )}

                                        {group.isFullyAllocated && (
                                            <div className="bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-300 dark:border-emerald-500/30 rounded-xl px-3.5 py-2 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
                                                <i className="ph-bold ph-check-circle text-emerald-600 dark:text-emerald-400 text-sm shrink-0" />
                                                <span>
                                                    100% of available monthly cashflow ({Utils.formatCurrency(group.groupTotalNetAllocated)}/mo
                                                    {group.freedBeforeStepStart > 0 ? `, including +${Utils.formatCurrency(group.freedBeforeStepStart)}/mo from paid-off debt bills` : ''}) is allocated in this step.
                                                </span>
                                            </div>
                                        )}

                                        {group.goals.length === 0 && !(isGoalTargetGroup && activePreview?.showPreview && !activePreview.targetGoalId) ? (
                                            <div className="border border-dashed border-slate-300 dark:border-slate-800 rounded-xl py-6 text-center text-xs text-slate-500">
                                                Drag any goal card here, or click &quot;+ Add Goal to Step {gIdx + 1}&quot; below.
                                            </div>
                                        ) : (
                                            <>
                                                {group.goals.map(goal => {
                                                    const showBefore = Boolean(isGoalTargetGroup && activePreview?.showPreview && activePreview.targetGoalId === goal.id && activePreview.position === 'before');
                                                    const showAfter = Boolean(isGoalTargetGroup && activePreview?.showPreview && activePreview.targetGoalId === goal.id && activePreview.position === 'after');
                                                    const isBeingDraggedGoal = dropPreview?.kind === 'goal' && dropPreview.draggedId === goal.id;
                                                    const isGoalCollapsed = Boolean(collapsedGoals[goal.id]);
                                                    const isGoalSelected = selectedNode?.kind === 'goal' && selectedNode.id === goal.id;

                                                    return (
                                                        <React.Fragment key={goal.id}>
                                                            {showBefore && draggedGoal && (
                                                                <GoalDropPreview goal={draggedGoal} group={group} gIdx={gIdx} />
                                                            )}
                                                            <GoalCard
                                                                goal={goal}
                                                                group={group}
                                                                allGroups={state.groups}
                                                                isBeingDragged={isBeingDraggedGoal}
                                                                isCollapsed={isGoalCollapsed}
                                                                isSelected={isGoalSelected}
                                                                syncVersion={syncVersion}
                                                                onSelectNode={onSelectNode}
                                                                onContextMenuNode={onContextMenuNode}
                                                                onToggleGoalCollapse={onToggleGoalCollapse}
                                                                onUpdateGoal={onUpdateGoal}
                                                                onMoveGoalToGroup={onMoveGoalToGroup}
                                                                onRemoveGoal={onRemoveGoal}
                                                                onApplyRequiredDebt={onApplyRequiredDebt}
                                                                onCopyNode={onCopyNode}
                                                            />
                                                            {showAfter && draggedGoal && (
                                                                <GoalDropPreview goal={draggedGoal} group={group} gIdx={gIdx} />
                                                            )}
                                                        </React.Fragment>
                                                    );
                                                })}
                                                {isGoalTargetGroup && activePreview?.showPreview && !activePreview.targetGoalId && draggedGoal && (
                                                    <GoalDropPreview goal={draggedGoal} group={group} gIdx={gIdx} />
                                                )}
                                            </>
                                        )}

                                        <button
                                            type="button"
                                            onClick={() => onAddGoalToGroup(group.id)}
                                            className="w-full py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500/60 hover:bg-indigo-500/5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 flex items-center justify-center gap-1.5 transition"
                                        >
                                            <i className="ph-bold ph-plus" /> Add Goal to Step {gIdx + 1}
                                        </button>
                                    </div>
                                )}
                            </div>

                            {showGroupPreviewAfter && draggedGroup && (
                                <StepDropPreview group={draggedGroup} newStepNumber={activePreview?.newStepNumber ?? gIdx + 2} />
                            )}
                        </React.Fragment>
                    );
                })}
            </div>
        </div>
    );
};
