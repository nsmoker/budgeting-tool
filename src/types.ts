export type FilingStatus = 'single' | 'married';
export type ExpenseType = 'bill' | 'debt';
export type GoalType = 'debt' | 'pretax' | 'savings';
export type ThemePreference = 'system' | 'light' | 'dark';
export type EffectiveTheme = 'light' | 'dark';
export type NodeKind = 'goal' | 'group' | 'expense';

export interface IncomeConfig {
    grossMonthly: number;
    basePretax: number;
    state: string;
    filingStatus: FilingStatus;
    employerMatchRate: number;
    employerMatchCapPct: number;
}

export interface ExpenseItem {
    id: string;
    type: ExpenseType;
    name: string;
    category: string;
    amount: number;
    initialPrincipal?: number;
    principal?: number;
    apr?: number;
}

export interface PriorityGroup {
    id: string;
    name: string;
}

export interface GoalItem {
    id: string;
    groupId: string;
    type: GoalType;
    name: string;
    allocation: number;
    initialPrincipal?: number;
    principal?: number;
    apr?: number;
    targetMonths?: number;
    currentSaved?: number;
    targetAmount?: number;
}

export interface UIState {
    coreExpensesExpanded: boolean;
    rollFreedDebtBills: boolean;
    collapsedGroups: Record<string, boolean>;
    collapsedGoals: Record<string, boolean>;
}

export interface BudgetMeta {
    name: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface BudgetState {
    income: IncomeConfig;
    expenses: ExpenseItem[];
    groups: PriorityGroup[];
    goals: GoalItem[];
    ui: UIState;
    canvasZoom: number;
    budgetMeta?: BudgetMeta;
}

export interface TaxProfile {
    stateCode: string;
    stateName: string;
    monthlyFedTax: number;
    monthlyStateTax: number;
    monthlyFicaTax: number;
    totalMonthlyTaxes: number;
    effectiveTaxRatePct: number;
    fedMarginalPct: number;
    stateMarginalPct: number;
    combinedMarginalRatePct: number;
}

export interface DebtPayoffEvent {
    id: string;
    name: string;
    month: number;
    freedAmount: number;
    projectedDate: string;
}

export interface ComputedExpense extends ExpenseItem {
    isDebtBill: boolean;
    effectiveMonthlyOutflow: number;
    isCompleted: boolean;
    paidOffSoFar?: number;
    progressPct?: number;
    projectedDate?: string;
    monthsToPayoff?: number;
    totalInterestPaid?: number;
    totalPaid?: number;
    firstMonthInterest?: number;
    firstMonthPrincipal?: number;
    requiredPaymentForTarget?: number;
    isInfinite?: boolean;
}

export interface ComputedGoal extends GoalItem {
    isCompleted: boolean;
    groupIndex: number;
    monthlyPayment: number;
    pctOfCashflow: number;
    netCost: number;
    effectiveMonthlyImpact: number;
    employerMatchMonthly: number;
    totalMonthlyInvested: number;
    taxSavingsMonthly: number;
    progressPct: number;
    startMonthFromNow: number;
    finishMonthFromNow: number;
    projectedDate: string;
    paidOffSoFar?: number;
    monthsToPayoff?: number;
    totalInterestPaid?: number;
    totalPaid?: number;
    firstMonthInterest?: number;
    firstMonthPrincipal?: number;
    requiredPaymentForTarget?: number;
    isInfinite?: boolean;
    maxBoostedPayment?: number;
    monthsToGoal?: number;
    futureValue12Mo?: number;
}

export interface ComputedGroup extends PriorityGroup {
    index: number;
    isActiveNow: boolean;
    isGroupCompleted: boolean;
    hasActiveGoals: boolean;
    goals: ComputedGoal[];
    stepNetCashflow: number;
    stepAvailableCashflow: number;
    stepIsDeficit: boolean;
    stepDeficitAmount: number;
    totalShortfallAmount: number;
    freedBeforeStepStart: number;
    groupTotalNetAllocated: number;
    unallocatedAmount: number;
    isUnderAllocated: boolean;
    isOverAllocated: boolean;
    isFullyAllocated: boolean;
    allocatedPct: number;
    groupTotalGrossPretax: number;
    groupTotalEmployerMatch: number;
    groupTotalTaxSaved: number;
    stageStartMonth: number;
    stageDurationMonths: number;
    stageCompletionMonth: number;
    stageStartDate: string;
    stageProjectedDate: string;
    groupHasInfinite: boolean;
}

export interface SimulationMetrics {
    gross: number;
    basePretax: number;
    baseTaxes: number;
    taxProfile: TaxProfile;
    marginalTaxRatePct: number;
    actualTaxesAfterPretaxGoals: number;
    baselineNetIncome: number;
    regularExpensesTotal: number;
    activeDebtBillsTotal: number;
    totalExpenses: number;
    netCashflow: number;
    isDeficit: boolean;
    deficitAmount: number;
    freeCashflowPool: number;
    debtPayoffEvents: DebtPayoffEvent[];
    computedExpenses: ComputedExpense[];
    totalNetAllocated: number;
    unallocatedCashflow: number;
    totalGrossPretaxGoalContrib: number;
    totalEmployerMatchMonthly: number;
    maxMatchableEmployeeDollars: number;
    totalMonthlyTaxSavedByPretaxGoals: number;
    computedGroups: ComputedGroup[];
    computedGoals: ComputedGoal[];
}

export interface SelectedNode {
    kind: NodeKind;
    id: string;
}

export interface DropPreview {
    kind: 'goal' | 'group';
    draggedId: string;
    view: 'roadmap' | 'list';
    showPreview: boolean;
    targetGroupId?: string | null;
    targetGoalId?: string | null;
    position?: 'before' | 'after' | 'end';
    newStepNumber?: number;
}

export interface BudgetSummary {
    id: string;
    name: string;
    createdAt: string;
    updatedAt: string;
    grossMonthly: number;
    expenseCount: number;
    goalCount: number;
    groupCount: number;
    filePath: string;
}

export interface LoadedBudget {
    id: string;
    name: string;
    createdAt: string;
    updatedAt: string;
    data: BudgetState;
}

export interface AppSettings {
    theme: ThemePreference;
    lastBudgetId: string | null;
}

export interface MenuSyncPayload {
    canUndo: boolean;
    canRedo: boolean;
    hasSelection: boolean;
    canSave: boolean;
    theme: ThemePreference;
}

export type ToastType = 'info' | 'success' | 'error';

export interface ToastItem {
    id: string;
    message: string;
    type: ToastType;
}

export type BudgetModalMode = 'open' | 'save-as' | 'new';
