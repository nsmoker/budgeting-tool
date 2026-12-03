import React, { useMemo } from 'react';
import { FEDERAL_TAX_CONFIG, US_STATE_TAX_DATA } from '../constants';
import type { FilingStatus, IncomeConfig, SimulationMetrics } from '../types';
import { Utils } from '../utils';
import { NumberInput } from './NumberInput';

interface IncomeTaxPanelProps {
    income: IncomeConfig;
    metrics: SimulationMetrics;
    syncVersion: number;
    onUpdateIncome: <K extends keyof IncomeConfig>(field: K, value: IncomeConfig[K]) => void;
}

export const IncomeTaxPanel: React.FC<IncomeTaxPanelProps> = ({
    income,
    metrics: m,
    syncVersion,
    onUpdateIncome
}) => {
    const stateOptions = useMemo(() => {
        return Object.keys(US_STATE_TAX_DATA)
            .sort((a, b) => US_STATE_TAX_DATA[a].name.localeCompare(US_STATE_TAX_DATA[b].name))
            .map(code => {
                const info = US_STATE_TAX_DATA[code];
                const topRate = info.brackets[info.brackets.length - 1][1] * 100;
                const rateLabel = topRate === 0 ? '' : `up to ${topRate.toFixed(topRate % 1 === 0 ? 0 : 2)}%`;
                return { code, label: `${info.name}${rateLabel ? ` (${rateLabel})` : ''}` };
            });
    }, []);

    return (
        <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-md dark:shadow-lg transition-colors">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                        <i className="ph-bold ph-wallet text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Paycheck, State Taxes &amp; 401(k) Match</h3>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                    <label htmlFor="input-gross-income" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Monthly Pay Before Taxes ($)
                    </label>
                    <div className="relative">
                        <span className="absolute left-3 top-2.5 text-slate-500 dark:text-slate-400 font-mono text-sm">$</span>
                        <NumberInput
                            id="input-gross-income"
                            value={income.grossMonthly}
                            syncVersion={syncVersion}
                            onChange={(val) => onUpdateIncome('grossMonthly', val)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 rounded-xl pl-7 pr-3 py-2 text-sm font-mono text-slate-900 dark:text-white outline-none transition"
                        />
                    </div>
                </div>

                <div>
                    <label htmlFor="input-state-residence" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        State of Residence
                    </label>
                    <select
                        id="input-state-residence"
                        value={m.taxProfile.stateCode}
                        onChange={(e) => onUpdateIncome('state', e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white outline-none transition"
                    >
                        {stateOptions.map(opt => (
                            <option key={opt.code} value={opt.code}>{opt.label}</option>
                        ))}
                    </select>
                </div>

                <div>
                    <label htmlFor="input-filing-status" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Tax Filing Status
                    </label>
                    <select
                        id="input-filing-status"
                        value={income.filingStatus}
                        onChange={(e) => onUpdateIncome('filingStatus', e.target.value as FilingStatus)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white outline-none transition"
                    >
                        <option value="single">Single Filer</option>
                        <option value="married">Married Filing Jointly</option>
                    </select>
                </div>

                <div>
                    <label
                        htmlFor="input-base-pretax"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                        title="Existing monthly pre-tax paycheck deductions like health insurance, HSA, or baseline 401k"
                    >
                        Existing Pre-Tax Deductions ($)
                    </label>
                    <div className="relative">
                        <span className="absolute left-3 top-2.5 text-slate-500 dark:text-slate-400 font-mono text-sm">$</span>
                        <NumberInput
                            id="input-base-pretax"
                            value={income.basePretax}
                            syncVersion={syncVersion}
                            onChange={(val) => onUpdateIncome('basePretax', val)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 rounded-xl pl-7 pr-3 py-2 text-sm font-mono text-slate-900 dark:text-white outline-none transition"
                        />
                    </div>
                </div>

                <div>
                    <label
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                        title="Overall average tax rate vs. the tax rate on your next dollar earned"
                    >
                        Average / Top Tax Bracket
                    </label>
                    <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-sky-700 dark:text-sky-300 flex items-center justify-between">
                        <span>Avg: <strong>{m.taxProfile.effectiveTaxRatePct.toFixed(1)}%</strong></span>
                        <span className="text-slate-400 dark:text-slate-600">|</span>
                        <span className="text-amber-700 dark:text-amber-300">Top: <strong>{m.taxProfile.combinedMarginalRatePct.toFixed(1)}%</strong></span>
                    </div>
                </div>

                {/* Tax Breakdown Box */}
                <div className="sm:col-span-2 bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs font-mono space-y-1.5">
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>Federal Income Tax ({m.taxProfile.fedMarginalPct.toFixed(0)}% bracket):</span>
                        <span className="text-slate-800 dark:text-slate-200">-{Utils.formatCurrency(m.taxProfile.monthlyFedTax)}/mo</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>{m.taxProfile.stateCode} State Tax ({m.taxProfile.stateMarginalPct.toFixed(2).replace(/\.00$/, '')}% bracket):</span>
                        <span className="text-slate-800 dark:text-slate-200">-{Utils.formatCurrency(m.taxProfile.monthlyStateTax)}/mo</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>Social Security &amp; Medicare (7.65%):</span>
                        <span className="text-slate-800 dark:text-slate-200">-{Utils.formatCurrency(m.taxProfile.monthlyFicaTax)}/mo</span>
                    </div>
                    <div className="flex justify-between font-bold text-rose-700 dark:text-rose-300 border-t border-slate-200 dark:border-slate-800 pt-1.5">
                        <span>Total Est. Taxes:</span>
                        <span>-{Utils.formatCurrency(m.baseTaxes)}/mo</span>
                    </div>
                    <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-200 pt-0.5">
                        <span>Est. Monthly Take-Home:</span>
                        <span className="text-emerald-700 dark:text-emerald-400">{Utils.formatCurrency(m.baselineNetIncome)}/mo</span>
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-500 font-sans pt-1">
                        Federal &amp; payroll rates: {FEDERAL_TAX_CONFIG.taxYear}. State figures are approximate.
                    </div>
                    {m.totalMonthlyTaxSavedByPretaxGoals > 0 && (
                        <div className="flex justify-between text-emerald-700 dark:text-emerald-400 pt-0.5">
                            <span>401(k) Goal Tax Savings:</span>
                            <span>+{Utils.formatCurrency(m.totalMonthlyTaxSavedByPretaxGoals)}/mo</span>
                        </div>
                    )}
                </div>

                {/* Employer 401(k) Match Rules */}
                <div className="sm:col-span-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-2 flex items-center gap-1.5">
                        <i className="ph-bold ph-handshake" /> Employer 401(k) Match Rules
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label
                                htmlFor="input-match-rate"
                                className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1"
                                title="e.g. 100 for dollar-for-dollar match, 50 for 50 cents on the dollar"
                            >
                                Employer Match Rate (%)
                            </label>
                            <div className="relative">
                                <NumberInput
                                    id="input-match-rate"
                                    value={income.employerMatchRate}
                                    syncVersion={syncVersion}
                                    max={200}
                                    onChange={(val) => onUpdateIncome('employerMatchRate', val)}
                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 rounded-xl pl-3 pr-7 py-1.5 text-sm font-mono text-emerald-700 dark:text-emerald-300 outline-none transition"
                                />
                                <span className="absolute right-3 top-2 text-slate-500 dark:text-slate-400 font-mono text-xs">%</span>
                            </div>
                        </div>
                        <div>
                            <label
                                htmlFor="input-match-cap"
                                className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1"
                                title="Maximum % of your gross pay eligible for employer matching"
                            >
                                Up To % of Gross Pay
                            </label>
                            <div className="relative">
                                <NumberInput
                                    id="input-match-cap"
                                    value={income.employerMatchCapPct}
                                    syncVersion={syncVersion}
                                    max={100}
                                    onChange={(val) => onUpdateIncome('employerMatchCapPct', val)}
                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 rounded-xl pl-3 pr-7 py-1.5 text-sm font-mono text-emerald-700 dark:text-emerald-300 outline-none transition"
                                />
                                <span className="absolute right-3 top-2 text-slate-500 dark:text-slate-400 font-mono text-xs">%</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
