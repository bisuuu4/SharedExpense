import {
  Budget,
  BudgetTopUp,
  BudgetReservedExpense,
  BudgetExpense,
  BudgetSnapshot,
  BudgetStatus
} from '../types';

export function startOfDay(timestamp: number): number {
  const d = new Date(timestamp);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function endOfDay(timestamp: number): number {
  const d = new Date(timestamp);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function calculateBudgetSnapshot(
  budget: Budget,
  topUps: BudgetTopUp[],
  reservedExpenses: BudgetReservedExpense[],
  expenses: BudgetExpense[],
  currentTimestamp: number = Date.now()
): BudgetSnapshot {
  const startDay = startOfDay(budget.startDate);
  const endDay = startOfDay(budget.endDate);
  const today = startOfDay(currentTimestamp);

  // Time calculations (inclusive calendar days)
  const MS_PER_DAY = 86400000;
  const totalDays = Math.max(1, Math.round((endDay - startDay) / MS_PER_DAY) + 1);

  let elapsedDays = 0;
  let remainingDays = 0;

  if (today < startDay) {
    elapsedDays = 0;
    remainingDays = totalDays;
  } else if (today > endDay) {
    elapsedDays = totalDays;
    remainingDays = 0;
  } else {
    // Current day is within the budget period
    elapsedDays = Math.round((today - startDay) / MS_PER_DAY) + 1;
    remainingDays = Math.max(0, Math.round((endDay - today) / MS_PER_DAY) + 1);
  }


  // Allowance & Top-Ups
  const totalTopUpsPaise = topUps.reduce((acc, t) => acc + t.amountPaise, 0);
  const totalAllowancePaise = budget.initialAmountPaise + totalTopUpsPaise;

  // Reserved Expenses
  const totalReservedPaise = reservedExpenses.reduce((acc, r) => acc + r.amountPaise, 0);
  const reservedPaidPaise = reservedExpenses
    .filter(r => r.isPaid)
    .reduce((acc, r) => acc + r.amountPaise, 0);
  const reservedUnpaidPaise = totalReservedPaise - reservedPaidPaise;

  // Spendable Pool
  const spendableAmountPaise = Math.max(0, totalAllowancePaise - totalReservedPaise);

  // Expenses
  const totalSpentPaise = expenses.reduce((acc, e) => acc + e.amountPaise, 0);
  const remainingSpendablePaise = spendableAmountPaise - totalSpentPaise;

  // Today's expenses
  const todaySpentPaise = expenses
    .filter(e => startOfDay(e.dateTimestamp) === today)
    .reduce((acc, e) => acc + e.amountPaise, 0);

  // Daily guidelines
  const originalDailyGuidePaise = Math.round(spendableAmountPaise / Math.max(1, totalDays));
  const currentDailyGuidePaise = remainingDays > 0
    ? Math.max(0, Math.round(remainingSpendablePaise / remainingDays))
    : 0;

  // Pace analysis
  const effectiveElapsed = Math.min(elapsedDays, totalDays);
  const expectedSpentPaise = Math.round(originalDailyGuidePaise * effectiveElapsed);
  const paceDeltaPaise = totalSpentPaise - expectedSpentPaise;

  let paceRatio = 1.0;
  if (expectedSpentPaise > 0) {
    paceRatio = totalSpentPaise / expectedSpentPaise;
  } else if (totalSpentPaise > 0) {
    paceRatio = 2.0;
  }

  // Determine status
  let status: BudgetStatus = 'ON_TRACK';
  if (remainingSpendablePaise <= 0 && remainingDays > 0) {
    status = 'CRITICAL';
  } else if (paceRatio > 1.25) {
    status = 'CRITICAL';
  } else if (paceRatio > 1.10) {
    status = 'CAUTION';
  } else {
    status = 'ON_TRACK';
  }

  // Projection
  let projectedTotalPaise = spendableAmountPaise;
  if (elapsedDays > 0) {
    const dailyRate = totalSpentPaise / elapsedDays;
    projectedTotalPaise = Math.round(dailyRate * totalDays);
  }
  const projectedDifferencePaise = spendableAmountPaise - projectedTotalPaise;

  return {
    budget,
    topUps,
    reservedExpenses,
    expenses,
    totalAllowancePaise,
    totalTopUpsPaise,
    totalReservedPaise,
    spendableAmountPaise,
    totalSpentPaise,
    remainingSpendablePaise,
    todaySpentPaise,
    totalDays,
    elapsedDays,
    remainingDays,
    originalDailyGuidePaise,
    currentDailyGuidePaise,
    expectedSpentPaise,
    paceDeltaPaise,
    paceRatio,
    status,
    projectedTotalPaise,
    projectedDifferencePaise,
    reservedPaidPaise,
    reservedUnpaidPaise
  };
}
