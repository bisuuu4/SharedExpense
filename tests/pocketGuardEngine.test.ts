import { describe, it, expect } from 'vitest';
import { calculateBudgetSnapshot, startOfDay, endOfDay } from '../src/domain/pocketGuardEngine';
import { Budget, BudgetTopUp, BudgetReservedExpense, BudgetExpense, Category } from '../src/types';

describe('pocketGuardEngine', () => {
  const baseBudget: Budget = {
    id: 'budget_1',
    label: 'October Allowance',
    initialAmountPaise: 1000000, // ₹10,000
    startDate: new Date('2026-10-01T00:00:00').getTime(),
    endDate: new Date('2026-10-31T23:59:59').getTime(),
    source: 'Father',
    isActive: true,
    createdAt: Date.now()
  };

  const reservedExpenses: BudgetReservedExpense[] = [
    {
      id: 'res_1',
      budgetId: 'budget_1',
      name: 'Room Rent',
      amountPaise: 300000, // ₹3,000
      isPaid: false,
      paidAt: null,
      createdAt: Date.now()
    },
    {
      id: 'res_2',
      budgetId: 'budget_1',
      name: 'Electricity Bill',
      amountPaise: 30000, // ₹300
      isPaid: true,
      paidAt: Date.now(),
      createdAt: Date.now()
    }
  ];

  it('calculates initial spendable and daily guideline correctly with no expenses', () => {
    const current = new Date('2026-10-01T10:00:00').getTime();
    const snapshot = calculateBudgetSnapshot(baseBudget, [], reservedExpenses, [], current);

    // ₹10,000 - ₹3,300 reserved = ₹6,700 spendable
    expect(snapshot.totalAllowancePaise).toBe(1000000);
    expect(snapshot.totalReservedPaise).toBe(330000);
    expect(snapshot.spendableAmountPaise).toBe(670000);
    expect(snapshot.totalSpentPaise).toBe(0);
    expect(snapshot.remainingSpendablePaise).toBe(670000);

    // 31 days total, day 1 elapsed, 31 days remaining
    expect(snapshot.totalDays).toBe(31);
    expect(snapshot.elapsedDays).toBe(1);
    expect(snapshot.remainingDays).toBe(31);

    // Daily guideline: ₹6,700 / 31 = ₹216.12 -> 21613 paise approx
    expect(snapshot.currentDailyGuidePaise).toBe(Math.round(670000 / 31));
    expect(snapshot.status).toBe('ON_TRACK');
    expect(snapshot.reservedPaidPaise).toBe(30000);
    expect(snapshot.reservedUnpaidPaise).toBe(300000);
  });

  it('incorporates Top-Up funds into the total allowance and spendable balance', () => {
    const topUps: BudgetTopUp[] = [
      {
        id: 'top_1',
        budgetId: 'budget_1',
        amountPaise: 200000, // +₹2,000
        label: 'Extra from Dad',
        dateTimestamp: new Date('2026-10-15T12:00:00').getTime(),
        createdAt: Date.now()
      }
    ];

    const current = new Date('2026-10-15T12:00:00').getTime();
    const snapshot = calculateBudgetSnapshot(baseBudget, topUps, reservedExpenses, [], current);

    // ₹10,000 + ₹2,000 = ₹12,000 total allowance
    // ₹12,000 - ₹3,300 reserved = ₹8,700 spendable
    expect(snapshot.totalAllowancePaise).toBe(1200000);
    expect(snapshot.spendableAmountPaise).toBe(870000);
    expect(snapshot.remainingSpendablePaise).toBe(870000);
  });

  it('detects ON_TRACK when spending is below or at pace', () => {
    const current = new Date('2026-10-15T12:00:00').getTime(); // Day 15 of 31
    const expenses: BudgetExpense[] = [
      {
        id: 'exp_1',
        budgetId: 'budget_1',
        amountPaise: 250000, // ₹2,500 spent in 15 days
        description: 'Food & Transit',
        category: Category.FOOD,
        dateTimestamp: new Date('2026-10-10T12:00:00').getTime(),
        createdAt: Date.now()
      }
    ];

    const snapshot = calculateBudgetSnapshot(baseBudget, [], reservedExpenses, expenses, current);

    // Original daily: 670000 / 31 = 21613 paise (~₹216)
    // Expected by day 15: 21613 * 15 = 324195 paise (~₹3,242)
    // Actual spent: ₹2,500 < expected pace -> ON_TRACK
    expect(snapshot.status).toBe('ON_TRACK');
    expect(snapshot.paceDeltaPaise).toBeLessThan(0); // under pace!
    expect(snapshot.projectedDifferencePaise).toBeGreaterThan(0); // on track to save money
  });

  it('detects CRITICAL when spending is far above pace or money is exhausted', () => {
    const current = new Date('2026-10-10T12:00:00').getTime(); // Day 10 of 31
    const expenses: BudgetExpense[] = [
      {
        id: 'exp_1',
        budgetId: 'budget_1',
        amountPaise: 650000, // ₹6,500 spent by day 10 of ₹6,700 spendable
        description: 'Party & Shopping',
        category: Category.ENTERTAINMENT,
        dateTimestamp: new Date('2026-10-08T12:00:00').getTime(),
        createdAt: Date.now()
      }
    ];

    const snapshot = calculateBudgetSnapshot(baseBudget, [], reservedExpenses, expenses, current);
    expect(snapshot.status).toBe('CRITICAL');
  });

  it('accurately captures today spent expenses', () => {
    const current = new Date('2026-10-15T14:00:00').getTime();
    const expenses: BudgetExpense[] = [
      {
        id: 'exp_1',
        budgetId: 'budget_1',
        amountPaise: 15000, // ₹150 today
        description: 'Lunch',
        category: Category.FOOD,
        dateTimestamp: new Date('2026-10-15T13:00:00').getTime(),
        createdAt: Date.now()
      },
      {
        id: 'exp_2',
        budgetId: 'budget_1',
        amountPaise: 5000, // ₹50 today
        description: 'Auto',
        category: Category.TRAVEL,
        dateTimestamp: new Date('2026-10-15T09:30:00').getTime(),
        createdAt: Date.now()
      },
      {
        id: 'exp_3',
        budgetId: 'budget_1',
        amountPaise: 20000, // ₹200 yesterday
        description: 'Dinner',
        category: Category.FOOD,
        dateTimestamp: new Date('2026-10-14T20:00:00').getTime(),
        createdAt: Date.now()
      }
    ];

    const snapshot = calculateBudgetSnapshot(baseBudget, [], reservedExpenses, expenses, current);
    expect(snapshot.todaySpentPaise).toBe(20000); // 15000 + 5000
    expect(snapshot.totalSpentPaise).toBe(40000); // 15000 + 5000 + 20000
  });
});
