import { db } from './database';
import {
  Budget,
  BudgetTopUp,
  BudgetReservedExpense,
  BudgetExpense,
  BudgetSnapshot,
  Category
} from '../types';
import { calculateBudgetSnapshot } from '../domain/pocketGuardEngine';

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
}

export async function getActiveBudget(): Promise<Budget | null> {
  const active = await db.budgets.filter(b => b.isActive).first();
  return active || null;
}

export async function getAllBudgets(): Promise<Budget[]> {
  const all = await db.budgets.toArray();
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getBudgetById(id: string): Promise<Budget | null> {
  const b = await db.budgets.get(id);
  return b || null;
}

export interface CreateBudgetParams {
  label: string;
  initialAmountPaise: number;
  startDate: number;
  endDate: number;
  source?: string;
  reservedExpenses?: Array<{ name: string; amountPaise: number }>;
}

export async function createBudget(params: CreateBudgetParams): Promise<Budget> {
  return await db.transaction('rw', [db.budgets, db.budgetReservedExpenses], async () => {
    // Strictly 1 active budget: Deactivate any current active budgets
    const existingActive = await db.budgets.filter(b => b.isActive).toArray();
    for (const eb of existingActive) {
      await db.budgets.update(eb.id, { isActive: false });
    }

    const budgetId = generateId('budget');
    const newBudget: Budget = {
      id: budgetId,
      label: params.label.trim(),
      initialAmountPaise: params.initialAmountPaise,
      startDate: params.startDate,
      endDate: params.endDate,
      source: params.source?.trim() || undefined,
      isActive: true,
      createdAt: Date.now()
    };

    await db.budgets.add(newBudget);

    if (params.reservedExpenses && params.reservedExpenses.length > 0) {
      for (const res of params.reservedExpenses) {
        if (res.name.trim() && res.amountPaise > 0) {
          const reservedItem: BudgetReservedExpense = {
            id: generateId('bre'),
            budgetId: budgetId,
            name: res.name.trim(),
            amountPaise: res.amountPaise,
            isPaid: false,
            paidAt: null,
            createdAt: Date.now()
          };
          await db.budgetReservedExpenses.add(reservedItem);
        }
      }
    }

    return newBudget;
  });
}

export async function completeBudget(budgetId: string): Promise<void> {
  await db.budgets.update(budgetId, { isActive: false });
}

export async function deleteBudget(budgetId: string): Promise<void> {
  await db.transaction('rw', [db.budgets, db.budgetTopUps, db.budgetReservedExpenses, db.budgetExpenses], async () => {
    await db.budgets.delete(budgetId);
    await db.budgetTopUps.where('budgetId').equals(budgetId).delete();
    await db.budgetReservedExpenses.where('budgetId').equals(budgetId).delete();
    await db.budgetExpenses.where('budgetId').equals(budgetId).delete();
  });
}

// Top-Ups
export async function getTopUpsForBudget(budgetId: string): Promise<BudgetTopUp[]> {
  const topUps = await db.budgetTopUps.where('budgetId').equals(budgetId).toArray();
  return topUps.sort((a, b) => b.dateTimestamp - a.dateTimestamp);
}

export async function addTopUp(
  budgetId: string,
  amountPaise: number,
  label: string,
  dateTimestamp: number = Date.now()
): Promise<BudgetTopUp> {
  const topUp: BudgetTopUp = {
    id: generateId('btop'),
    budgetId,
    amountPaise,
    label: label.trim() || 'Top-Up',
    dateTimestamp,
    createdAt: Date.now()
  };
  await db.budgetTopUps.add(topUp);
  return topUp;
}

export async function deleteTopUp(id: string): Promise<void> {
  await db.budgetTopUps.delete(id);
}

// Reserved Expenses
export async function getReservedExpensesForBudget(budgetId: string): Promise<BudgetReservedExpense[]> {
  const list = await db.budgetReservedExpenses.where('budgetId').equals(budgetId).toArray();
  return list.sort((a, b) => a.createdAt - b.createdAt);
}

export async function addReservedExpense(
  budgetId: string,
  name: string,
  amountPaise: number
): Promise<BudgetReservedExpense> {
  const res: BudgetReservedExpense = {
    id: generateId('bre'),
    budgetId,
    name: name.trim(),
    amountPaise,
    isPaid: false,
    paidAt: null,
    createdAt: Date.now()
  };
  await db.budgetReservedExpenses.add(res);
  return res;
}

export async function toggleReservedExpensePaid(id: string, isPaid: boolean): Promise<void> {
  await db.budgetReservedExpenses.update(id, {
    isPaid,
    paidAt: isPaid ? Date.now() : null
  });
}

export async function deleteReservedExpense(id: string): Promise<void> {
  await db.budgetReservedExpenses.delete(id);
}

// Budget Expenses
export async function getBudgetExpenses(budgetId: string): Promise<BudgetExpense[]> {
  const list = await db.budgetExpenses.where('budgetId').equals(budgetId).toArray();
  return list.sort((a, b) => b.dateTimestamp - a.dateTimestamp);
}

export async function addBudgetExpense(
  budgetId: string,
  amountPaise: number,
  description: string,
  category: Category = Category.FOOD,
  dateTimestamp: number = Date.now()
): Promise<BudgetExpense> {
  const exp: BudgetExpense = {
    id: generateId('bexp'),
    budgetId,
    amountPaise,
    description: description.trim() || 'Personal Expense',
    category,
    dateTimestamp,
    createdAt: Date.now()
  };
  await db.budgetExpenses.add(exp);
  return exp;
}

export async function deleteBudgetExpense(id: string): Promise<void> {
  await db.budgetExpenses.delete(id);
}

// Full Snapshot Fetcher
export async function getBudgetSnapshot(budgetId: string): Promise<BudgetSnapshot | null> {
  const budget = await getBudgetById(budgetId);
  if (!budget) return null;

  const [topUps, reservedExpenses, expenses] = await Promise.all([
    getTopUpsForBudget(budgetId),
    getReservedExpensesForBudget(budgetId),
    getBudgetExpenses(budgetId)
  ]);

  return calculateBudgetSnapshot(budget, topUps, reservedExpenses, expenses);
}

export async function getActiveBudgetSnapshot(): Promise<BudgetSnapshot | null> {
  const activeBudget = await getActiveBudget();
  if (!activeBudget) return null;
  return getBudgetSnapshot(activeBudget.id);
}
