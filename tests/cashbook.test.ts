import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '../src/db/database';
import {
  addAccount,
  getAccounts,
  transferBetweenAccounts,
  addPersonalAccountTransaction,
  getPassbookEntries
} from '../src/db/repositories';
import { AccountTransactionType, Category } from '../src/types';

describe('Cashbook & Bank Passbook Tests', () => {
  beforeEach(async () => {
    await db.accounts.clear();
    await db.accountTransactions.clear();
  });

  it('converts rupees to paise safely using Math.round', () => {
    const rupees = 105.50;
    const paise = Math.round(rupees * 100);
    expect(paise).toBe(10550);
  });

  it('creates accounts with zero default initial balance', async () => {
    const accId = await addAccount({
      name: 'HDFC Bank',
      type: 'BANK',
      colorHex: '#00F0FF',
      initialBalancePaise: 0,
      isDefaultPrimary: true
    });

    const accounts = await getAccounts();
    const created = accounts.find((a) => a.id === accId);
    expect(created).toBeDefined();
    expect(created?.initialBalancePaise).toBe(0);

    // Should not create opening balance transaction if initial balance is 0
    const txs = await db.accountTransactions.where('accountId').equals(accId).toArray();
    expect(txs.length).toBe(0);
  });

  it('enforces double-entry transfer creating linked RECORD A and RECORD B', async () => {
    const acc1 = await addAccount({ name: 'Bank A', type: 'BANK', colorHex: '#111', initialBalancePaise: 0 });
    const acc2 = await addAccount({ name: 'Cash Wallet', type: 'CASH', colorHex: '#222', initialBalancePaise: 0 });

    await transferBetweenAccounts(acc1, acc2, 3000, 'ATM Cash Withdrawal', 1000);

    const txsAcc1 = await db.accountTransactions.where('accountId').equals(acc1).toArray();
    const txsAcc2 = await db.accountTransactions.where('accountId').equals(acc2).toArray();

    expect(txsAcc1.length).toBe(1);
    expect(txsAcc1[0].type).toBe(AccountTransactionType.TRANSFER_OUT);
    expect(txsAcc1[0].amountPaise).toBe(3000);
    expect(txsAcc1[0].toAccountId).toBe(acc2);

    expect(txsAcc2.length).toBe(1);
    expect(txsAcc2[0].type).toBe(AccountTransactionType.TRANSFER_IN);
    expect(txsAcc2[0].amountPaise).toBe(3000);
    expect(txsAcc2[0].toAccountId).toBe(acc1);

    expect(txsAcc1[0].transferPairId).toBeDefined();
    expect(txsAcc1[0].transferPairId).toBe(txsAcc2[0].transferPairId);
  });

  it('calculates contextual dynamic running balance accurately for single account & all accounts', async () => {
    const acc1 = await addAccount({ name: 'Bank A', type: 'BANK', initialBalancePaise: 5000 }); // ₹50.00 initial
    const acc2 = await addAccount({ name: 'Wallet', type: 'CASH', initialBalancePaise: 1000 }); // ₹10.00 initial

    // Add transactions at timestamps 100 and 200 (both after creation)
    await addPersonalAccountTransaction(acc1, 2000, AccountTransactionType.INCOME_IN, 'Salary', Category.OTHER, 2000000000000);
    await addPersonalAccountTransaction(acc1, 1500, AccountTransactionType.EXPENSE_OUT, 'Groceries', Category.GROCERIES, 3000000000000);

    // Single account passbook entries for acc1
    const singleEntries = await getPassbookEntries(acc1);
    // 2 entries: Groceries (t=3000000000000), Salary (t=2000000000000)
    expect(singleEntries.length).toBe(2);
    expect(singleEntries[0].runningBalancePaise).toBe(5500); // 5000 + 2000 - 1500 = 5500
    expect(singleEntries[1].runningBalancePaise).toBe(7000); // 5000 + 2000 = 7000

    // All accounts passbook entries (starting balance sum = 5000 + 1000 = 6000)
    const allEntries = await getPassbookEntries('ALL');
    // 4 entries total (2 opening balances + Salary + Groceries)
    expect(allEntries[0].runningBalancePaise).toBe(6500); // 6000 + 2000 - 1500 = 6500
  });

  it('handles backdated entries correctly without corrupting running balance', async () => {
    const acc = await addAccount({ name: 'Savings', type: 'BANK', initialBalancePaise: 0 });

    // Add transaction at t=300
    await addPersonalAccountTransaction(acc, 500, AccountTransactionType.EXPENSE_OUT, 'Late Entry', Category.OTHER, 300);
    // Backdate entry at t=100
    await addPersonalAccountTransaction(acc, 2000, AccountTransactionType.INCOME_IN, 'Backdated Bonus', Category.OTHER, 100);

    const entries = await getPassbookEntries(acc); // sorted descending by timestamp
    expect(entries.length).toBe(2);
    expect(entries[0].dateTimestamp).toBe(300);
    expect(entries[0].runningBalancePaise).toBe(1500); // 0 + 2000 - 500 = 1500

    expect(entries[1].dateTimestamp).toBe(100);
    expect(entries[1].runningBalancePaise).toBe(2000); // 0 + 2000 = 2000
  });
});
