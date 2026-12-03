import type { BudgetState } from './types';

export const EXPENSE_CATEGORIES = [
    'Housing', 'Auto / Debt', 'Groceries', 'Utilities', 'Fuel', 'Recurring', 'Catchall'
] as const;

export interface StateTaxInfo {
    name: string;
    stdDedSingle: number;
    stdDedMarried: number;
    brackets: ReadonlyArray<readonly [number, number]>;
    bracketsMarried?: ReadonlyArray<readonly [number, number]>;
}

// Federal + payroll figures for tax year 2026 (IRS Rev. Proc. 2025-32; SSA wage base). State tables below are approximate.
export const FEDERAL_TAX_CONFIG = {
    taxYear: 2026,
    single: {
        stdDeduction: 16100,
        brackets: [[0, 0.10], [12400, 0.12], [50400, 0.22], [105700, 0.24], [201775, 0.32], [256225, 0.35], [640600, 0.37]] as const,
        addlMedicareThreshold: 200000
    },
    married: {
        stdDeduction: 32200,
        brackets: [[0, 0.10], [24800, 0.12], [100800, 0.22], [211400, 0.24], [403550, 0.32], [512450, 0.35], [768700, 0.37]] as const,
        addlMedicareThreshold: 250000
    },
    socialSecurityCap: 184500,
    socialSecurityRate: 0.062,
    medicareRate: 0.0145,
    addlMedicareRate: 0.009
} as const;

// `bracketsMarried` is optional: states without it use `brackets` for married filers too (flat-tax states are unaffected).
export const US_STATE_TAX_DATA: Readonly<Record<string, StateTaxInfo>> = {
    AL: { name: 'Alabama', stdDedSingle: 3000, stdDedMarried: 8500, brackets: [[0, 0.02], [500, 0.04], [3000, 0.05]] },
    AK: { name: 'Alaska (No Income Tax)', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0]] },
    AZ: { name: 'Arizona', stdDedSingle: 14600, stdDedMarried: 29200, brackets: [[0, 0.025]] },
    AR: { name: 'Arkansas', stdDedSingle: 2340, stdDedMarried: 4680, brackets: [[0, 0.02], [4500, 0.03], [9000, 0.039]] },
    CA: { name: 'California', stdDedSingle: 5540, stdDedMarried: 11080, brackets: [[0, 0.01], [10756, 0.02], [25499, 0.04], [40245, 0.06], [55866, 0.08], [70606, 0.093], [360659, 0.103], [432787, 0.113], [721314, 0.123]], bracketsMarried: [[0, 0.01], [21512, 0.02], [50998, 0.04], [80490, 0.06], [111732, 0.08], [141212, 0.093], [721318, 0.103], [865574, 0.113], [1442628, 0.123]] },
    CO: { name: 'Colorado', stdDedSingle: 14600, stdDedMarried: 29200, brackets: [[0, 0.044]] },
    CT: { name: 'Connecticut', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0.02], [10000, 0.045], [50000, 0.055], [100000, 0.06], [200000, 0.065], [250000, 0.069], [500000, 0.0699]] },
    DE: { name: 'Delaware', stdDedSingle: 3250, stdDedMarried: 6500, brackets: [[0, 0], [2000, 0.022], [5000, 0.039], [10000, 0.048], [20000, 0.052], [25000, 0.0555], [60000, 0.066]] },
    DC: { name: 'District of Columbia', stdDedSingle: 14600, stdDedMarried: 29200, brackets: [[0, 0.04], [10000, 0.06], [40000, 0.065], [60000, 0.085], [250000, 0.0925], [500000, 0.0975], [1000000, 0.1075]] },
    FL: { name: 'Florida (No Income Tax)', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0]] },
    GA: { name: 'Georgia', stdDedSingle: 12000, stdDedMarried: 24000, brackets: [[0, 0.0539]] },
    HI: { name: 'Hawaii', stdDedSingle: 4400, stdDedMarried: 8800, brackets: [[0, 0.014], [2400, 0.032], [4800, 0.055], [9600, 0.064], [14400, 0.068], [19200, 0.072], [24000, 0.076], [36000, 0.079], [48000, 0.0825], [150000, 0.09], [175000, 0.10], [200000, 0.11]] },
    ID: { name: 'Idaho', stdDedSingle: 14600, stdDedMarried: 29200, brackets: [[0, 0.05695]] },
    IL: { name: 'Illinois', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0.0495]] },
    IN: { name: 'Indiana', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0.0305]] },
    IA: { name: 'Iowa', stdDedSingle: 14600, stdDedMarried: 29200, brackets: [[0, 0.038]] },
    KS: { name: 'Kansas', stdDedSingle: 3500, stdDedMarried: 8000, brackets: [[0, 0.052], [23000, 0.0558]] },
    KY: { name: 'Kentucky', stdDedSingle: 3160, stdDedMarried: 6320, brackets: [[0, 0.04]] },
    LA: { name: 'Louisiana', stdDedSingle: 4500, stdDedMarried: 9000, brackets: [[0, 0.0185], [12500, 0.035], [50000, 0.0425]] },
    ME: { name: 'Maine', stdDedSingle: 14600, stdDedMarried: 29200, brackets: [[0, 0.058], [26050, 0.0675], [61600, 0.0715]] },
    MD: { name: 'Maryland', stdDedSingle: 2550, stdDedMarried: 5150, brackets: [[0, 0.02], [1000, 0.03], [2000, 0.04], [3000, 0.0475], [100000, 0.05], [125000, 0.0525], [150000, 0.055], [250000, 0.0575]] },
    MA: { name: 'Massachusetts', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0.05], [1000000, 0.09]] },
    MI: { name: 'Michigan', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0.0425]] },
    MN: { name: 'Minnesota', stdDedSingle: 14575, stdDedMarried: 29150, brackets: [[0, 0.0535], [31690, 0.068], [104090, 0.0785], [193240, 0.0985]], bracketsMarried: [[0, 0.0535], [46330, 0.068], [184040, 0.0785], [321450, 0.0985]] },
    MS: { name: 'Mississippi', stdDedSingle: 2300, stdDedMarried: 4600, brackets: [[0, 0], [10000, 0.047]] },
    MO: { name: 'Missouri', stdDedSingle: 14600, stdDedMarried: 29200, brackets: [[0, 0], [1273, 0.02], [2546, 0.025], [3819, 0.03], [5092, 0.035], [6365, 0.04], [7638, 0.045], [8911, 0.048]] },
    MT: { name: 'Montana', stdDedSingle: 14600, stdDedMarried: 29200, brackets: [[0, 0.047], [20500, 0.059]] },
    NE: { name: 'Nebraska', stdDedSingle: 8250, stdDedMarried: 16500, brackets: [[0, 0.0246], [3700, 0.0351], [22170, 0.0501], [35730, 0.0584]] },
    NV: { name: 'Nevada (No Income Tax)', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0]] },
    NH: { name: 'New Hampshire (No Wage Tax)', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0]] },
    NJ: { name: 'New Jersey', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0.014], [20000, 0.0175], [35000, 0.035], [40000, 0.05525], [75000, 0.0637], [500000, 0.0897], [1000000, 0.1075]] },
    NM: { name: 'New Mexico', stdDedSingle: 14600, stdDedMarried: 29200, brackets: [[0, 0.017], [5500, 0.032], [11000, 0.047], [16000, 0.049], [210000, 0.059]] },
    NY: { name: 'New York', stdDedSingle: 8000, stdDedMarried: 16050, brackets: [[0, 0.04], [8500, 0.045], [11700, 0.0525], [13900, 0.055], [80650, 0.06], [215400, 0.0685], [1077550, 0.0965], [5000000, 0.103], [25000000, 0.109]], bracketsMarried: [[0, 0.04], [17150, 0.045], [23600, 0.0525], [27900, 0.055], [161550, 0.06], [323200, 0.0685], [2155350, 0.0965], [5000000, 0.103], [25000000, 0.109]] },
    NC: { name: 'North Carolina', stdDedSingle: 12750, stdDedMarried: 25500, brackets: [[0, 0.045]] },
    ND: { name: 'North Dakota', stdDedSingle: 14600, stdDedMarried: 29200, brackets: [[0, 0], [44725, 0.0195], [225975, 0.025]] },
    OH: { name: 'Ohio', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0], [26050, 0.0275], [100000, 0.035]] },
    OK: { name: 'Oklahoma', stdDedSingle: 6350, stdDedMarried: 12700, brackets: [[0, 0.0025], [1000, 0.0075], [2500, 0.0175], [3750, 0.0275], [4900, 0.0375], [7200, 0.0475]] },
    OR: { name: 'Oregon', stdDedSingle: 2745, stdDedMarried: 5495, brackets: [[0, 0.0475], [4300, 0.0675], [10750, 0.0875], [125000, 0.099]] },
    PA: { name: 'Pennsylvania', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0.0307]] },
    RI: { name: 'Rhode Island', stdDedSingle: 10550, stdDedMarried: 21150, brackets: [[0, 0.0375], [77450, 0.0475], [176050, 0.0599]] },
    SC: { name: 'South Carolina', stdDedSingle: 14600, stdDedMarried: 29200, brackets: [[0, 0], [3460, 0.03], [17330, 0.062]] },
    SD: { name: 'South Dakota (No Income Tax)', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0]] },
    TN: { name: 'Tennessee (No Income Tax)', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0]] },
    TX: { name: 'Texas (No Income Tax)', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0]] },
    UT: { name: 'Utah', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0.0465]] },
    VT: { name: 'Vermont', stdDedSingle: 7400, stdDedMarried: 14850, brackets: [[0, 0.0335], [45400, 0.066], [110050, 0.076], [229550, 0.0875]] },
    VA: { name: 'Virginia', stdDedSingle: 8500, stdDedMarried: 17000, brackets: [[0, 0.02], [3000, 0.03], [5000, 0.05], [17000, 0.0575]] },
    WA: { name: 'Washington (No Wage Tax)', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0]] },
    WV: { name: 'West Virginia', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0.0236], [10000, 0.0315], [25000, 0.0354], [40000, 0.0472], [60000, 0.0512]] },
    WI: { name: 'Wisconsin', stdDedSingle: 13230, stdDedMarried: 24470, brackets: [[0, 0.035], [14320, 0.044], [28640, 0.053], [315310, 0.0765]] },
    WY: { name: 'Wyoming (No Income Tax)', stdDedSingle: 0, stdDedMarried: 0, brackets: [[0, 0]] }
};

export const DEFAULT_STATE: BudgetState = {
    income: {
        grossMonthly: 7500,
        basePretax: 350,
        state: 'MN',
        filingStatus: 'single',
        employerMatchRate: 100,
        employerMatchCapPct: 4
    },
    expenses: [
        { id: 'exp-1', type: 'bill', name: 'Property Tax, HOA & Insurance', category: 'Housing', amount: 520 },
        { id: 'exp-2', type: 'debt', name: 'Primary Mortgage', category: 'Housing', amount: 1850, initialPrincipal: 300000, principal: 268000, apr: 6.1 },
        { id: 'exp-3', type: 'debt', name: 'Auto Loan', category: 'Auto / Debt', amount: 410, initialPrincipal: 18500, principal: 7800, apr: 4.9 },
        { id: 'exp-4', type: 'bill', name: 'Groceries & Household', category: 'Groceries', amount: 550 },
        { id: 'exp-5', type: 'bill', name: 'Utilities, Phone & Internet', category: 'Utilities', amount: 240 },
        { id: 'exp-6', type: 'bill', name: 'Gas & Transit', category: 'Fuel', amount: 170 }
    ],
    groups: [
        { id: 'grp-1', name: 'High-Interest Debt & Starter Buffer' },
        { id: 'grp-2', name: '401(k) Match & Full Emergency Fund' }
    ],
    goals: [
        {
            id: 'goal-1',
            groupId: 'grp-1',
            type: 'debt',
            name: 'Credit Card Balance',
            allocation: 850,
            initialPrincipal: 6500,
            principal: 3900,
            apr: 21.9,
            targetMonths: 6
        },
        {
            id: 'goal-2',
            groupId: 'grp-1',
            type: 'savings',
            name: 'Starter Emergency Buffer',
            allocation: 450,
            currentSaved: 3200,
            targetAmount: 5000
        },
        {
            id: 'goal-3',
            groupId: 'grp-2',
            type: 'pretax',
            name: '401(k) Retirement Boost',
            allocation: 600,
            currentSaved: 28000,
            targetAmount: 150000,
            apr: 7.5
        },
        {
            id: 'goal-4',
            groupId: 'grp-2',
            type: 'savings',
            name: '6-Month Emergency Fund',
            allocation: 700,
            currentSaved: 5000,
            targetAmount: 22000
        }
    ],
    ui: {
        coreExpensesExpanded: true,
        rollFreedDebtBills: true,
        collapsedGroups: {},
        collapsedGoals: {}
    },
    canvasZoom: 1
};

export const BLANK_STATE: BudgetState = {
    income: {
        grossMonthly: 5000,
        basePretax: 0,
        state: 'MN',
        filingStatus: 'single',
        employerMatchRate: 100,
        employerMatchCapPct: 4
    },
    expenses: [
        { id: 'exp-1', type: 'bill', name: 'Rent / Housing', category: 'Housing', amount: 1400 },
        { id: 'exp-2', type: 'bill', name: 'Groceries', category: 'Groceries', amount: 400 },
        { id: 'exp-3', type: 'bill', name: 'Utilities & Internet', category: 'Utilities', amount: 180 }
    ],
    groups: [
        { id: 'grp-1', name: 'Priority Goals' }
    ],
    goals: [
        {
            id: 'goal-1',
            groupId: 'grp-1',
            type: 'savings',
            name: 'Emergency Fund',
            allocation: 500,
            currentSaved: 0,
            targetAmount: 5000
        }
    ],
    ui: {
        coreExpensesExpanded: true,
        rollFreedDebtBills: true,
        collapsedGroups: {},
        collapsedGoals: {}
    },
    canvasZoom: 1
};
