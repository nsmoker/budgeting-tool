import { FEDERAL_TAX_CONFIG, US_STATE_TAX_DATA } from './constants';
import type {
    BudgetState,
    ComputedExpense,
    ComputedGoal,
    ComputedGroup,
    DebtPayoffEvent,
    FilingStatus,
    GoalItem,
    SimulationMetrics,
    TaxProfile
} from './types';
import { Utils } from './utils';

const FLOAT_EPS = 1e-9;
const CASHFLOW_EPS = 1e-4; // $0.0001 threshold so even $0.01 deficits/discrepancies are detected accurately

export interface DebtSimResult {
    monthsToPayoff: number;
    totalInterestPaid: number;
    totalPaid: number;
    firstMonthInterest: number;
    firstMonthPrincipal: number;
    requiredPaymentForTarget: number;
    isInfinite: boolean;
    maxBoostedPayment?: number;
}

export interface GrowthSimResult {
    monthsToGoal: number;
    futureValue12Mo: number;
}

type BonusFn = ((absMonth: number) => number) | null;

/**
 * Pure financial & tax simulation engine.
 * All calculations execute in IEEE-754 double-precision floating point (JS `number` / f64)
 * with no premature rounding or artificial step increments.
 */
export const FinanceEngine = {
    evaluateProgressiveBrackets(
        taxableIncome: number,
        brackets: ReadonlyArray<readonly [number, number]>
    ): { tax: number; marginalRate: number } {
        if (taxableIncome <= 0) {
            return { tax: 0, marginalRate: brackets[0] ? brackets[0][1] : 0 };
        }
        let tax = 0;
        let marginalRate = brackets[0][1];

        for (let i = 0; i < brackets.length; i++) {
            const [floor, rate] = brackets[i];
            const ceiling = i + 1 < brackets.length ? brackets[i + 1][0] : Infinity;
            if (taxableIncome > floor) {
                const taxableInSlice = Math.min(taxableIncome, ceiling) - floor;
                tax += taxableInSlice * rate;
                marginalRate = rate;
            } else {
                break;
            }
        }
        return { tax, marginalRate };
    },

    calculateTaxes(
        grossMonthly: number,
        basePretaxMonthly: number,
        stateCode: string,
        filingStatus: FilingStatus
    ): TaxProfile {
        const annualGross = Math.max(0, grossMonthly * 12);
        const annualPretax = Math.max(0, Math.min(annualGross, basePretaxMonthly * 12));
        const fedCfg = filingStatus === 'married' ? FEDERAL_TAX_CONFIG.married : FEDERAL_TAX_CONFIG.single;

        const fedTaxable = Math.max(0, annualGross - annualPretax - fedCfg.stdDeduction);
        const fedResult = this.evaluateProgressiveBrackets(fedTaxable, fedCfg.brackets);

        const safeCode = US_STATE_TAX_DATA[stateCode] ? stateCode : 'MN';
        const stateInfo = US_STATE_TAX_DATA[safeCode];
        const stateStdDed = filingStatus === 'married' ? stateInfo.stdDedMarried : stateInfo.stdDedSingle;
        const stateTaxable = Math.max(0, annualGross - annualPretax - stateStdDed);
        const stateBrackets = (filingStatus === 'married' && stateInfo.bracketsMarried)
            ? stateInfo.bracketsMarried
            : stateInfo.brackets;
        const stateResult = this.evaluateProgressiveBrackets(stateTaxable, stateBrackets);

        const annualSS = Math.min(annualGross, FEDERAL_TAX_CONFIG.socialSecurityCap) * FEDERAL_TAX_CONFIG.socialSecurityRate;
        const annualMedicare = (annualGross * FEDERAL_TAX_CONFIG.medicareRate)
            + (Math.max(0, annualGross - fedCfg.addlMedicareThreshold) * FEDERAL_TAX_CONFIG.addlMedicareRate);
        const annualFica = annualSS + annualMedicare;

        const monthlyFedTax = fedResult.tax / 12;
        const monthlyStateTax = stateResult.tax / 12;
        const monthlyFicaTax = annualFica / 12;
        const totalMonthlyTaxes = monthlyFedTax + monthlyStateTax + monthlyFicaTax;

        const effectiveTaxRatePct = annualGross > 0
            ? ((fedResult.tax + stateResult.tax + annualFica) / annualGross) * 100
            : 0;
        const fedMarginalPct = fedResult.marginalRate * 100;
        const stateMarginalPct = stateResult.marginalRate * 100;
        const combinedMarginalRatePct = fedMarginalPct + stateMarginalPct;

        return {
            stateCode: safeCode,
            stateName: stateInfo.name,
            monthlyFedTax,
            monthlyStateTax,
            monthlyFicaTax,
            totalMonthlyTaxes,
            effectiveTaxRatePct,
            fedMarginalPct,
            stateMarginalPct,
            combinedMarginalRatePct
        };
    },

    simulateDebtAmortization(
        principal: number,
        aprPct: number,
        monthlyPayment: number,
        targetMonths: number = 12
    ): DebtSimResult {
        const P = Math.max(0, Number(principal) || 0);
        const r = Math.max(0, (Number(aprPct) || 0) / 100) / 12;
        const pmt = Math.max(0, Number(monthlyPayment) || 0);
        const nTarget = Math.max(1e-6, Number(targetMonths) || 12);

        if (P <= FLOAT_EPS) {
            return {
                monthsToPayoff: 0,
                totalInterestPaid: 0,
                totalPaid: 0,
                firstMonthInterest: 0,
                firstMonthPrincipal: 0,
                requiredPaymentForTarget: 0,
                isInfinite: false
            };
        }

        const firstMonthInterest = P * r;
        const requiredPaymentForTarget = r === 0
            ? P / nTarget
            : (P * r) / (1 - Math.pow(1 + r, -nTarget));

        if (pmt <= firstMonthInterest + FLOAT_EPS) {
            return {
                monthsToPayoff: Infinity,
                totalInterestPaid: Infinity,
                totalPaid: Infinity,
                firstMonthInterest,
                firstMonthPrincipal: Math.max(0, pmt - firstMonthInterest),
                requiredPaymentForTarget,
                isInfinite: true
            };
        }

        let balance = P;
        let months = 0;
        let totalInterestPaid = 0;
        let totalPaid = 0;
        const maxMonths = 1200;

        while (balance > 1e-6 && months < maxMonths) {
            const interest = balance * r;
            const actualPayment = balance + interest <= pmt ? balance + interest : pmt;
            const principalPaid = actualPayment - interest;
            balance = Math.max(0, balance - principalPaid);
            totalInterestPaid += interest;
            totalPaid += actualPayment;
            months++;
        }

        const isInfinite = months >= maxMonths && balance > 1e-4;
        return {
            monthsToPayoff: isInfinite ? Infinity : months,
            totalInterestPaid: isInfinite ? Infinity : totalInterestPaid,
            totalPaid: isInfinite ? Infinity : totalPaid,
            firstMonthInterest,
            firstMonthPrincipal: Math.max(0, pmt - firstMonthInterest),
            requiredPaymentForTarget,
            isInfinite
        };
    },

    simulateDebtAmortizationWithSchedule(
        principal: number,
        aprPct: number,
        baseMonthlyPayment: number,
        startMonth: number = 0,
        bonusFn: BonusFn = null,
        targetMonths: number = 12
    ): DebtSimResult {
        const P = Math.max(0, Number(principal) || 0);
        const r = Math.max(0, (Number(aprPct) || 0) / 100) / 12;
        const basePmt = Math.max(0, Number(baseMonthlyPayment) || 0);
        const nTarget = Math.max(1e-6, Number(targetMonths) || 12);

        if (P <= FLOAT_EPS) {
            return {
                monthsToPayoff: 0,
                totalInterestPaid: 0,
                totalPaid: 0,
                firstMonthInterest: 0,
                firstMonthPrincipal: 0,
                requiredPaymentForTarget: 0,
                isInfinite: false,
                maxBoostedPayment: basePmt
            };
        }

        const firstBonus = bonusFn ? Math.max(0, Number(bonusFn(startMonth)) || 0) : 0;
        const firstPmt = basePmt + firstBonus;
        const firstMonthInterest = P * r;
        const requiredPaymentForTarget = r === 0
            ? P / nTarget
            : (P * r) / (1 - Math.pow(1 + r, -nTarget));

        const farFutureBonus = bonusFn ? Math.max(0, Number(bonusFn(startMonth + 600)) || 0) : 0;
        if (basePmt + farFutureBonus <= firstMonthInterest + FLOAT_EPS) {
            return {
                monthsToPayoff: Infinity,
                totalInterestPaid: Infinity,
                totalPaid: Infinity,
                firstMonthInterest,
                firstMonthPrincipal: Math.max(0, firstPmt - firstMonthInterest),
                requiredPaymentForTarget,
                isInfinite: true,
                maxBoostedPayment: basePmt + farFutureBonus
            };
        }

        let balance = P;
        let months = 0;
        let totalInterestPaid = 0;
        let totalPaid = 0;
        let maxBoostedPayment = firstPmt;
        const maxMonths = 1200;

        while (balance > 1e-6 && months < maxMonths) {
            const bonus = bonusFn ? Math.max(0, Number(bonusFn(startMonth + months)) || 0) : 0;
            const pmt = basePmt + bonus;
            if (pmt > maxBoostedPayment) maxBoostedPayment = pmt;
            const interest = balance * r;
            const actualPayment = balance + interest <= pmt ? balance + interest : pmt;
            const principalPaid = actualPayment - interest;
            balance = Math.max(0, balance - principalPaid);
            totalInterestPaid += interest;
            totalPaid += actualPayment;
            months++;
        }

        const isInfinite = months >= maxMonths && balance > 1e-4;
        return {
            monthsToPayoff: isInfinite ? Infinity : months,
            totalInterestPaid: isInfinite ? Infinity : totalInterestPaid,
            totalPaid: isInfinite ? Infinity : totalPaid,
            firstMonthInterest,
            firstMonthPrincipal: Math.max(0, firstPmt - firstMonthInterest),
            requiredPaymentForTarget,
            isInfinite,
            maxBoostedPayment
        };
    },

    simulatePretaxWithSchedule(
        currentSaved: number,
        targetAmount: number,
        aprPct: number,
        baseNetPayment: number,
        startMonth: number,
        bonusFn: BonusFn,
        margTaxRate: number,
        matchRate: number,
        maxMatchableCap: number
    ): GrowthSimResult {
        const startBal = Math.max(0, Number(currentSaved) || 0);
        const target = Math.max(0, Number(targetAmount) || 0);
        const r = Math.max(0, (Number(aprPct) || 0) / 100) / 12;
        const baseNet = Math.max(0, Number(baseNetPayment) || 0);

        const calcMonthlyAdded = (netPmt: number): number => {
            const grossContrib = margTaxRate < 1 ? netPmt / (1 - margTaxRate) : netPmt;
            const eligibleEmp = Math.min(grossContrib, maxMatchableCap);
            const match = eligibleEmp * matchRate;
            return grossContrib + match;
        };

        let fv12 = startBal;
        for (let m = 0; m < 12; m++) {
            const bonus = bonusFn ? Math.max(0, Number(bonusFn(startMonth + m)) || 0) : 0;
            fv12 = fv12 * (1 + r) + calcMonthlyAdded(baseNet + bonus);
        }

        if (startBal >= target - FLOAT_EPS) {
            return { monthsToGoal: 0, futureValue12Mo: fv12 };
        }

        const farFutureBonus = bonusFn ? Math.max(0, Number(bonusFn(startMonth + 600)) || 0) : 0;
        if (baseNet + farFutureBonus <= FLOAT_EPS && r <= FLOAT_EPS) {
            return { monthsToGoal: Infinity, futureValue12Mo: fv12 };
        }

        let balance = startBal;
        let months = 0;
        const maxMonths = 1200;

        while (balance < target - 1e-6 && months < maxMonths) {
            const bonus = bonusFn ? Math.max(0, Number(bonusFn(startMonth + months)) || 0) : 0;
            balance = balance * (1 + r) + calcMonthlyAdded(baseNet + bonus);
            months++;
        }

        return {
            monthsToGoal: months >= maxMonths && balance < target - 1e-4 ? Infinity : months,
            futureValue12Mo: fv12
        };
    },

    simulateSavingsWithSchedule(
        currentSaved: number,
        targetAmount: number,
        baseMonthlyPayment: number,
        startMonth: number = 0,
        bonusFn: BonusFn = null
    ): GrowthSimResult {
        const startBal = Math.max(0, Number(currentSaved) || 0);
        const target = Math.max(0, Number(targetAmount) || 0);
        const basePmt = Math.max(0, Number(baseMonthlyPayment) || 0);

        let fv12 = startBal;
        for (let m = 0; m < 12; m++) {
            const bonus = bonusFn ? Math.max(0, Number(bonusFn(startMonth + m)) || 0) : 0;
            fv12 += basePmt + bonus;
        }

        if (startBal >= target - FLOAT_EPS) {
            return { monthsToGoal: 0, futureValue12Mo: fv12 };
        }

        const farFutureBonus = bonusFn ? Math.max(0, Number(bonusFn(startMonth + 600)) || 0) : 0;
        if (basePmt + farFutureBonus <= FLOAT_EPS) {
            return { monthsToGoal: Infinity, futureValue12Mo: fv12 };
        }

        let balance = startBal;
        let months = 0;
        const maxMonths = 1200;

        while (balance < target - 1e-6 && months < maxMonths) {
            const bonus = bonusFn ? Math.max(0, Number(bonusFn(startMonth + months)) || 0) : 0;
            balance += basePmt + bonus;
            months++;
        }

        return {
            monthsToGoal: months >= maxMonths && balance < target - 1e-4 ? Infinity : months,
            futureValue12Mo: fv12
        };
    },

    isGoalCompleted(goal: GoalItem): boolean {
        if (goal.type === 'debt') {
            return Math.max(0, Number(goal.principal) || 0) <= FLOAT_EPS;
        }
        const targetAmt = Math.max(0, Number(goal.targetAmount) || 0);
        const currSaved = Math.max(0, Number(goal.currentSaved) || 0);
        return (targetAmt > 0 && currSaved >= targetAmt - FLOAT_EPS) || (targetAmt === 0 && currSaved > FLOAT_EPS);
    },

    simulatePlan(state: BudgetState, referenceDate: Date = new Date()): SimulationMetrics {
        const gross = Math.max(0, Number(state.income.grossMonthly) || 0);
        const basePretax = Math.max(0, Math.min(gross, Number(state.income.basePretax) || 0));
        const stateCode = state.income.state || 'MN';
        const filingStatus: FilingStatus = state.income.filingStatus === 'married' ? 'married' : 'single';

        const taxProfile = this.calculateTaxes(gross, basePretax, stateCode, filingStatus);
        const marginalTaxRatePct = taxProfile.combinedMarginalRatePct;

        const baseTaxes = taxProfile.totalMonthlyTaxes;
        const baselineNetIncome = Math.max(0, gross - basePretax - baseTaxes);

        let regularExpensesTotal = 0;
        let activeDebtBillsTotal = 0;
        const debtPayoffEvents: DebtPayoffEvent[] = [];

        const computedExpenses: ComputedExpense[] = state.expenses.map((exp) => {
            const isDebtBill = exp.type === 'debt';
            const pmt = Math.max(0, Number(exp.amount) || 0);

            if (!isDebtBill) {
                regularExpensesTotal += pmt;
                return {
                    ...exp,
                    type: 'bill',
                    isDebtBill: false,
                    effectiveMonthlyOutflow: pmt,
                    isCompleted: false
                };
            }

            const remPrin = Math.max(0, Number(exp.principal) || 0);
            const initPrin = Math.max(Number(exp.initialPrincipal) || 0, remPrin);
            const isCompleted = remPrin <= FLOAT_EPS;
            const effectiveMonthlyOutflow = isCompleted ? 0 : pmt;
            activeDebtBillsTotal += effectiveMonthlyOutflow;

            const debtSim = isCompleted
                ? {
                    monthsToPayoff: 0,
                    totalInterestPaid: 0,
                    totalPaid: 0,
                    firstMonthInterest: 0,
                    firstMonthPrincipal: 0,
                    requiredPaymentForTarget: 0,
                    isInfinite: false
                }
                : this.simulateDebtAmortization(remPrin, Number(exp.apr) || 0, pmt, 60);

            const paidOffSoFar = Math.max(0, initPrin - remPrin);
            const progressPct = isCompleted
                ? 100
                : (initPrin > 0 ? Math.min(100, (paidOffSoFar / initPrin) * 100) : 0);

            const projectedDate = isCompleted
                ? 'Paid Off!'
                : (debtSim.isInfinite
                    ? (pmt <= 0 ? 'Set payment $' : 'Needs higher $')
                    : Utils.getProjectedDateString(debtSim.monthsToPayoff, referenceDate));

            if (!isCompleted && !debtSim.isInfinite && Number.isFinite(debtSim.monthsToPayoff) && debtSim.monthsToPayoff > 0 && effectiveMonthlyOutflow > 0) {
                debtPayoffEvents.push({
                    id: exp.id,
                    name: exp.name || 'Debt Bill',
                    month: debtSim.monthsToPayoff,
                    freedAmount: effectiveMonthlyOutflow,
                    projectedDate
                });
            }

            return {
                ...exp,
                type: 'debt',
                isDebtBill: true,
                effectiveMonthlyOutflow,
                isCompleted,
                paidOffSoFar,
                progressPct,
                projectedDate,
                ...debtSim
            };
        });

        debtPayoffEvents.sort((a, b) => a.month - b.month);

        const totalExpenses = regularExpensesTotal + activeDebtBillsTotal;
        // Exact IEEE-754 double-precision signed monthly cashflow (negative when bills exceed take-home)
        const netCashflow = baselineNetIncome - totalExpenses;
        const isDeficit = netCashflow < -CASHFLOW_EPS;
        const deficitAmount = Math.max(0, -netCashflow);
        // Non-negative pool available for goal allocation
        const freeCashflowPool = Math.max(0, netCashflow);

        const getNetCashflowAtMonth = (m: number): number => {
            if (!Number.isFinite(m)) return netCashflow;
            let freed = 0;
            for (let i = 0; i < debtPayoffEvents.length; i++) {
                if (debtPayoffEvents[i].month <= m) {
                    freed += debtPayoffEvents[i].freedAmount;
                }
            }
            return baselineNetIncome - totalExpenses + freed;
        };

        const getFreeCashflowAtMonth = (m: number): number => Math.max(0, getNetCashflowAtMonth(m));

        const rollFreedDebtBills = state.ui?.rollFreedDebtBills !== false;

        const margTaxRate = Math.min(0.95, Math.max(0, taxProfile.combinedMarginalRatePct / 100));
        const matchRate = Math.max(0, (Number(state.income.employerMatchRate) || 0) / 100);
        const matchCapPct = Math.max(0, (Number(state.income.employerMatchCapPct) || 0) / 100);
        const maxMatchableEmployeeDollars = gross * matchCapPct;

        const computedGoals: ComputedGoal[] = [];
        let cumulativeStartMonth = 0;

        const computedGroups: ComputedGroup[] = state.groups.map((group, gIdx) => {
            const groupGoalsRaw = state.goals.filter(g => g.groupId === group.id);
            const activeGroupGoalsRaw = groupGoalsRaw.filter(g => !this.isGoalCompleted(g));

            const stageStartMonth = cumulativeStartMonth;
            const stepNetCashflow = getNetCashflowAtMonth(stageStartMonth);
            const stepAvailableCashflow = Math.max(0, stepNetCashflow);
            const stepIsDeficit = stepNetCashflow < -CASHFLOW_EPS;
            const stepDeficitAmount = Math.max(0, -stepNetCashflow);
            const freedBeforeStepStart = Math.max(0, stepNetCashflow - netCashflow);

            const groupTotalNetAllocated = groupGoalsRaw.reduce((sum, g) => {
                return sum + (this.isGoalCompleted(g) ? 0 : Math.max(0, Number(g.allocation) || 0));
            }, 0);

            const finishAbs: Record<string, number> = {};

            const getGoalBonusAtAbsMonth = (goal: GoalItem): BonusFn => {
                if (activeGroupGoalsRaw.length === 0) return null;
                const myAlloc = Math.max(0, Number(goal.allocation) || 0);
                const poolShare = groupTotalNetAllocated > 0
                    ? myAlloc / groupTotalNetAllocated
                    : (1 / activeGroupGoalsRaw.length);

                return (absMonth: number): number => {
                    let bonus = 0;

                    if (rollFreedDebtBills) {
                        const poolAtAbs = getFreeCashflowAtMonth(absMonth);
                        bonus += Math.max(0, poolAtAbs - stepAvailableCashflow) * poolShare;
                    }

                    let freed = 0;
                    let stillActiveAlloc = myAlloc;
                    activeGroupGoalsRaw.forEach((other) => {
                        if (other.id === goal.id) return;
                        const otherAlloc = Math.max(0, Number(other.allocation) || 0);
                        const f = finishAbs[other.id];
                        if (f !== undefined && Number.isFinite(f) && f <= absMonth) {
                            freed += otherAlloc;
                        } else {
                            stillActiveAlloc += otherAlloc;
                        }
                    });
                    if (freed > 0 && stillActiveAlloc > 0) {
                        bonus += freed * (myAlloc / stillActiveAlloc);
                    }
                    return bonus;
                };
            };

            let groupMaxMonths = 0;
            let groupHasInfinite = false;
            let groupTotalGrossPretax = 0;
            let groupTotalEmployerMatch = 0;
            let groupTotalTaxSaved = 0;
            let evaluatedGroupGoals: ComputedGoal[] = [];

            const maxPasses = activeGroupGoalsRaw.length > 1 ? 12 : 1;
            for (let pass = 0; pass < maxPasses; pass++) {
                groupMaxMonths = 0;
                groupHasInfinite = false;
                groupTotalGrossPretax = 0;
                groupTotalEmployerMatch = 0;
                groupTotalTaxSaved = 0;
                let stageRemainingMatchableCap = maxMatchableEmployeeDollars;

                evaluatedGroupGoals = groupGoalsRaw.map((goal): ComputedGoal => {
                    const isCompleted = this.isGoalCompleted(goal);
                    const monthlyPayment = isCompleted ? 0 : Math.max(0, Number(goal.allocation) || 0);
                    const pctOfCashflow = (!isCompleted && stepAvailableCashflow > 0)
                        ? (monthlyPayment / stepAvailableCashflow) * 100
                        : 0;

                    const bonusFn = isCompleted ? null : getGoalBonusAtAbsMonth(goal);

                    if (goal.type === 'pretax') {
                        const grossContrib = margTaxRate < 1 ? monthlyPayment / (1 - margTaxRate) : monthlyPayment;
                        const taxSavingsMonthly = grossContrib - monthlyPayment;

                        const matchCapBeforeThisGoal = stageRemainingMatchableCap;
                        const eligibleEmployeeContrib = Math.min(grossContrib, stageRemainingMatchableCap);
                        stageRemainingMatchableCap = Math.max(0, stageRemainingMatchableCap - eligibleEmployeeContrib);
                        const employerMatchMonthly = eligibleEmployeeContrib * matchRate;
                        const totalMonthlyInvested = grossContrib + employerMatchMonthly;

                        groupTotalGrossPretax += grossContrib;
                        groupTotalEmployerMatch += employerMatchMonthly;
                        groupTotalTaxSaved += taxSavingsMonthly;

                        const growthSim = isCompleted
                            ? { monthsToGoal: 0, futureValue12Mo: Number(goal.currentSaved) || 0 }
                            : this.simulatePretaxWithSchedule(
                                Number(goal.currentSaved) || 0,
                                Number(goal.targetAmount) || 0,
                                Number(goal.apr) || 0,
                                monthlyPayment,
                                stageStartMonth,
                                bonusFn,
                                margTaxRate,
                                matchRate,
                                matchCapBeforeThisGoal
                            );

                        const activeMonths = isCompleted ? 0 : growthSim.monthsToGoal;
                        const finishMonthFromNow = stageStartMonth + activeMonths;
                        if (!Number.isFinite(activeMonths)) groupHasInfinite = true;
                        else groupMaxMonths = Math.max(groupMaxMonths, activeMonths);

                        const targetAmt = Math.max(0, Number(goal.targetAmount) || 0);
                        const currSaved = Math.max(0, Number(goal.currentSaved) || 0);
                        const progressPct = isCompleted ? 100 : (targetAmt > 0 ? Math.min(100, (currSaved / targetAmt) * 100) : 0);

                        return {
                            ...goal,
                            isCompleted,
                            groupIndex: gIdx,
                            monthlyPayment,
                            pctOfCashflow,
                            netCost: monthlyPayment,
                            effectiveMonthlyImpact: grossContrib,
                            employerMatchMonthly,
                            totalMonthlyInvested,
                            taxSavingsMonthly,
                            progressPct,
                            startMonthFromNow: stageStartMonth,
                            finishMonthFromNow,
                            projectedDate: isCompleted
                                ? 'Completed!'
                                : (!Number.isFinite(finishMonthFromNow)
                                    ? 'Set monthly $'
                                    : Utils.getProjectedDateString(finishMonthFromNow, referenceDate)),
                            ...growthSim
                        };
                    }

                    if (goal.type === 'debt') {
                        const debtSim = isCompleted
                            ? { monthsToPayoff: 0, totalInterestPaid: 0, totalPaid: 0, firstMonthInterest: 0, firstMonthPrincipal: 0, requiredPaymentForTarget: 0, isInfinite: false, maxBoostedPayment: 0 }
                            : this.simulateDebtAmortizationWithSchedule(
                                Number(goal.principal) || 0,
                                Number(goal.apr) || 0,
                                monthlyPayment,
                                stageStartMonth,
                                bonusFn,
                                Number(goal.targetMonths) || 12
                            );

                        const activeMonths = isCompleted ? 0 : debtSim.monthsToPayoff;
                        const finishMonthFromNow = stageStartMonth + activeMonths;
                        if (debtSim.isInfinite || !Number.isFinite(activeMonths)) groupHasInfinite = true;
                        else groupMaxMonths = Math.max(groupMaxMonths, activeMonths);

                        const initPrin = Math.max(Number(goal.initialPrincipal) || 0, Number(goal.principal) || 0);
                        const remPrin = Math.max(0, Number(goal.principal) || 0);
                        const paidOffSoFar = Math.max(0, initPrin - remPrin);
                        const progressPct = isCompleted ? 100 : (initPrin > 0 ? Math.min(100, (paidOffSoFar / initPrin) * 100) : 0);

                        return {
                            ...goal,
                            isCompleted,
                            groupIndex: gIdx,
                            monthlyPayment,
                            pctOfCashflow,
                            netCost: monthlyPayment,
                            effectiveMonthlyImpact: monthlyPayment,
                            employerMatchMonthly: 0,
                            totalMonthlyInvested: monthlyPayment,
                            taxSavingsMonthly: 0,
                            paidOffSoFar,
                            progressPct,
                            startMonthFromNow: stageStartMonth,
                            finishMonthFromNow,
                            projectedDate: isCompleted
                                ? 'Completed!'
                                : ((debtSim.isInfinite || !Number.isFinite(finishMonthFromNow))
                                    ? (monthlyPayment <= 0 && (!bonusFn || bonusFn(stageStartMonth + 600) <= 0) ? 'Set monthly $' : 'Needs higher $')
                                    : Utils.getProjectedDateString(finishMonthFromNow, referenceDate)),
                            ...debtSim
                        };
                    }

                    const savingsSim = isCompleted
                        ? { monthsToGoal: 0, futureValue12Mo: Number(goal.currentSaved) || 0 }
                        : this.simulateSavingsWithSchedule(
                            Number(goal.currentSaved) || 0,
                            Number(goal.targetAmount) || 0,
                            monthlyPayment,
                            stageStartMonth,
                            bonusFn
                        );

                    const activeMonths = isCompleted ? 0 : savingsSim.monthsToGoal;
                    const finishMonthFromNow = stageStartMonth + activeMonths;
                    if (!Number.isFinite(activeMonths)) groupHasInfinite = true;
                    else groupMaxMonths = Math.max(groupMaxMonths, activeMonths);

                    const targetAmt = Math.max(0, Number(goal.targetAmount) || 0);
                    const currSaved = Math.max(0, Number(goal.currentSaved) || 0);
                    const progressPct = isCompleted ? 100 : (targetAmt > 0 ? Math.min(100, (currSaved / targetAmt) * 100) : 0);

                    return {
                        ...goal,
                        isCompleted,
                        groupIndex: gIdx,
                        monthlyPayment,
                        pctOfCashflow,
                        netCost: monthlyPayment,
                        effectiveMonthlyImpact: monthlyPayment,
                        employerMatchMonthly: 0,
                        totalMonthlyInvested: monthlyPayment,
                        taxSavingsMonthly: 0,
                        progressPct,
                        startMonthFromNow: stageStartMonth,
                        finishMonthFromNow,
                        projectedDate: isCompleted
                            ? 'Completed!'
                            : (!Number.isFinite(finishMonthFromNow)
                                ? 'Set monthly $'
                                : Utils.getProjectedDateString(finishMonthFromNow, referenceDate)),
                        ...savingsSim
                    };
                });

                let changed = false;
                evaluatedGroupGoals.forEach((g) => {
                    if (g.isCompleted) return;
                    if (finishAbs[g.id] !== g.finishMonthFromNow) {
                        finishAbs[g.id] = g.finishMonthFromNow;
                        changed = true;
                    }
                });
                if (!changed) break;
            }
            evaluatedGroupGoals.forEach((g) => computedGoals.push(g));

            const isGroupCompleted = evaluatedGroupGoals.length > 0 && evaluatedGroupGoals.every(g => g.isCompleted);
            const unallocatedAmount = stepNetCashflow - groupTotalNetAllocated;
            const totalShortfallAmount = Math.max(0, groupTotalNetAllocated - stepNetCashflow);
            const isUnderAllocated = !isGroupCompleted && !stepIsDeficit && activeGroupGoalsRaw.length > 0 && stepAvailableCashflow > CASHFLOW_EPS && unallocatedAmount > CASHFLOW_EPS;
            const isOverAllocated = !isGroupCompleted && !stepIsDeficit && unallocatedAmount < -CASHFLOW_EPS;
            const isFullyAllocated = !isGroupCompleted && !stepIsDeficit && activeGroupGoalsRaw.length > 0 && stepAvailableCashflow > CASHFLOW_EPS && Math.abs(unallocatedAmount) <= CASHFLOW_EPS;
            const allocatedPct = stepAvailableCashflow > 0 ? (groupTotalNetAllocated / stepAvailableCashflow) * 100 : 0;

            const stageDurationMonths = evaluatedGroupGoals.length === 0 ? 0 : (groupHasInfinite ? Infinity : groupMaxMonths);
            const stageCompletionMonth = stageStartMonth + stageDurationMonths;

            const stageStartDate = Utils.getProjectedDateString(stageStartMonth, referenceDate);
            const stageProjectedDate = evaluatedGroupGoals.length === 0
                ? 'No goals yet'
                : (isGroupCompleted
                    ? 'All Done!'
                    : (groupHasInfinite ? 'Needs adjustment' : Utils.getProjectedDateString(stageCompletionMonth, referenceDate)));

            cumulativeStartMonth = Number.isFinite(stageCompletionMonth) ? stageCompletionMonth : Infinity;

            return {
                ...group,
                index: gIdx,
                isActiveNow: gIdx === 0,
                isGroupCompleted,
                hasActiveGoals: activeGroupGoalsRaw.length > 0,
                goals: evaluatedGroupGoals,
                stepNetCashflow,
                stepAvailableCashflow,
                stepIsDeficit,
                stepDeficitAmount,
                totalShortfallAmount,
                freedBeforeStepStart,
                groupTotalNetAllocated,
                unallocatedAmount,
                isUnderAllocated,
                isOverAllocated,
                isFullyAllocated,
                allocatedPct,
                groupTotalGrossPretax,
                groupTotalEmployerMatch,
                groupTotalTaxSaved,
                stageStartMonth,
                stageDurationMonths,
                stageCompletionMonth,
                stageStartDate,
                stageProjectedDate,
                groupHasInfinite
            };
        });

        const activeGroup = computedGroups[0] || null;
        const totalNetAllocated = activeGroup ? activeGroup.groupTotalNetAllocated : 0;
        const unallocatedCashflow = netCashflow - totalNetAllocated;
        const totalGrossPretaxGoalContrib = activeGroup ? activeGroup.groupTotalGrossPretax : 0;
        const totalEmployerMatchMonthly = activeGroup ? activeGroup.groupTotalEmployerMatch : 0;
        const totalMonthlyTaxSavedByPretaxGoals = activeGroup ? activeGroup.groupTotalTaxSaved : 0;
        const actualTaxesAfterPretaxGoals = Math.max(0, baseTaxes - totalMonthlyTaxSavedByPretaxGoals);

        return {
            gross,
            basePretax,
            baseTaxes,
            taxProfile,
            marginalTaxRatePct,
            actualTaxesAfterPretaxGoals,
            baselineNetIncome,
            regularExpensesTotal,
            activeDebtBillsTotal,
            totalExpenses,
            netCashflow,
            isDeficit,
            deficitAmount,
            freeCashflowPool,
            debtPayoffEvents,
            computedExpenses,
            totalNetAllocated,
            unallocatedCashflow,
            totalGrossPretaxGoalContrib,
            totalEmployerMatchMonthly,
            maxMatchableEmployeeDollars,
            totalMonthlyTaxSavedByPretaxGoals,
            computedGroups,
            computedGoals
        };
    }
};
