import { describe, it, expect } from 'vitest';
import { calculateRoommateBalance, calculateGlobalBalanceSummary } from '../src/domain/balanceEngine';
import { BalanceStatus, ME_ID, Person, Transaction, TransactionType, Category } from '../src/types';

describe('Balance Engine Unit Tests', () => {
  const me: Person = { id: ME_ID, name: 'ME', colorHex: '#000', isArchived: false, createdAt: 0 };
  const rahul: Person = { id: 'p_rahul', name: 'Rahul', colorHex: '#00f', isArchived: false, createdAt: 0 };
  const aman: Person = { id: 'p_aman', name: 'Aman', colorHex: '#0f0', isArchived: false, createdAt: 0 };

  it('calculates net balance correctly when ME owes roommate', () => {
    // Rahul paid ₹120 for ME
    const txs: Transaction[] = [
      {
        id: 't1',
        payerId: rahul.id,
        receiverId: ME_ID,
        amountPaise: 12000,
        description: 'Dinner',
        category: Category.FOOD,
        dateTimestamp: 100,
        type: TransactionType.EXPENSE,
        createdAt: 100
      }
    ];

    const rb = calculateRoommateBalance(rahul, txs);
    expect(rb.status).toBe(BalanceStatus.YOU_OWE);
    expect(rb.netAmountPaise).toBe(12000);
    expect(rb.absAmountPaise).toBe(12000);
  });

  it('calculates net balance correctly when roommate owes ME', () => {
    // ME paid ₹80 for Rahul
    const txs: Transaction[] = [
      {
        id: 't2',
        payerId: ME_ID,
        receiverId: rahul.id,
        amountPaise: 8000,
        description: 'Drink',
        category: Category.DRINKS,
        dateTimestamp: 100,
        type: TransactionType.EXPENSE,
        createdAt: 100
      }
    ];

    const rb = calculateRoommateBalance(rahul, txs);
    expect(rb.status).toBe(BalanceStatus.OWES_YOU);
    expect(rb.netAmountPaise).toBe(-8000);
    expect(rb.absAmountPaise).toBe(8000);
  });

  it('calculates net balance offsetting expenses and settlements', () => {
    // Rahul paid ₹120 for ME (ME owes ₹120)
    // ME paid ₹80 for Rahul (Offset ₹80 -> ME owes ₹40)
    // ME settled ₹40 to Rahul (ME owes ₹0)
    const txs: Transaction[] = [
      { id: 't1', payerId: rahul.id, receiverId: ME_ID, amountPaise: 12000, description: 'Dinner', category: Category.FOOD, dateTimestamp: 1, type: TransactionType.EXPENSE, createdAt: 1 },
      { id: 't2', payerId: ME_ID, receiverId: rahul.id, amountPaise: 8000, description: 'Drink', category: Category.DRINKS, dateTimestamp: 2, type: TransactionType.EXPENSE, createdAt: 2 },
      { id: 't3', payerId: ME_ID, receiverId: rahul.id, amountPaise: 4000, description: 'Settlement', category: Category.OTHER, dateTimestamp: 3, type: TransactionType.SETTLEMENT, createdAt: 3 }
    ];

    const rb = calculateRoommateBalance(rahul, txs);
    expect(rb.status).toBe(BalanceStatus.SETTLED);
    expect(rb.netAmountPaise).toBe(0);
    expect(rb.absAmountPaise).toBe(0);
  });

  it('calculates global balance summary across multiple roommates', () => {
    // ME owes Rahul ₹240
    // Aman owes ME ₹85
    const txs: Transaction[] = [
      { id: 't1', payerId: rahul.id, receiverId: ME_ID, amountPaise: 24000, description: 'Food', category: Category.FOOD, dateTimestamp: 1, type: TransactionType.EXPENSE, createdAt: 1 },
      { id: 't2', payerId: ME_ID, receiverId: aman.id, amountPaise: 8500, description: 'Snack', category: Category.FOOD, dateTimestamp: 2, type: TransactionType.EXPENSE, createdAt: 2 }
    ];

    const summary = calculateGlobalBalanceSummary([me, rahul, aman], txs);
    expect(summary.totalToPayPaise).toBe(24000);
    expect(summary.totalToReceivePaise).toBe(8500);
    expect(summary.netBalancePaise).toBe(8500 - 24000);
  });
});
