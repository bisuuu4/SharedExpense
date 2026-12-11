import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db, ensureDefaultUser } from '../src/db/database';
import {
  addPerson,
  addSplitTransactionsWithDetails,
  addTransaction,
  clearPersonHistory,
  deleteSettlementSafely
} from '../src/db/repositories';
import {
  calculateRoommateBalance,
  findLastSettledCheckpointTimestamp
} from '../src/domain/balanceEngine';
import { BalanceStatus, Category, ME_ID, TransactionType } from '../src/types';

describe('Safe History Cleanup & Balance Anchor Tests', () => {
  beforeEach(async () => {
    await db.transactions.clear();
    await db.splitGroups.clear();
    await db.splitParticipants.clear();
    await db.splitLineItems.clear();
    await db.people.clear();
    await ensureDefaultUser();
  });

  it('(a) isolates 4-person split: clearing 3 settled roommates preserves 4th roommate history & ₹200 due, then garbage-collects when 4th clears', async () => {
    const p1 = await addPerson('Person 1');
    const p2 = await addPerson('Person 2');
    const p3 = await addPerson('Person 3');
    const p4 = await addPerson('Person 4');

    const billTime = new Date('2026-01-10T12:00:00Z').getTime();
    // ₹800 bill paid by ME, split ₹200 each among P1, P2, P3, P4 (₹0 for ME or ₹1000 total with ₹200 ME)
    await addSplitTransactionsWithDetails(
      ME_ID,
      [p1.id, p2.id, p3.id, p4.id],
      {
        [p1.id]: 20000,
        [p2.id]: 20000,
        [p3.id]: 20000,
        [p4.id]: 20000
      },
      {},
      80000,
      'Group Dinner',
      Category.FOOD,
      billTime
    );

    // P1, P2, P3 settle their ₹200 each; P4 does NOT pay
    const settleTime = new Date('2026-01-12T12:00:00Z').getTime();
    await addTransaction(p1.id, ME_ID, 20000, 'Settlement', Category.OTHER, settleTime, TransactionType.SETTLEMENT);
    await addTransaction(p2.id, ME_ID, 20000, 'Settlement', Category.OTHER, settleTime, TransactionType.SETTLEMENT);
    await addTransaction(p3.id, ME_ID, 20000, 'Settlement', Category.OTHER, settleTime, TransactionType.SETTLEMENT);

    // Clear history for P1, P2, P3
    await clearPersonHistory({ personId: p1.id, clearExpenses: true, deleteSettlements: false });
    await clearPersonHistory({ personId: p2.id, clearExpenses: true, deleteSettlements: false });
    await clearPersonHistory({ personId: p3.id, clearExpenses: true, deleteSettlements: false });

    const allTxsAfter3 = await db.transactions.toArray();
    const groupsAfter3 = await db.splitGroups.toArray();

    // SplitGroup must NOT be hard-deleted because P4 is still uncleared
    expect(groupsAfter3.length).toBe(1);

    // P1, P2, P3 balances must remain ₹0
    expect(calculateRoommateBalance(p1, allTxsAfter3).netAmountPaise).toBe(0);
    expect(calculateRoommateBalance(p2, allTxsAfter3).netAmountPaise).toBe(0);
    expect(calculateRoommateBalance(p3, allTxsAfter3).netAmountPaise).toBe(0);

    // P4's expense row must NOT have p4.id in clearedForPersonIds, and P4 must still owe ₹200
    const p4Tx = allTxsAfter3.find(
      (t) => t.payerId === ME_ID && t.receiverId === p4.id && t.type === TransactionType.EXPENSE
    );
    expect(p4Tx).toBeDefined();
    expect(p4Tx?.clearedForPersonIds?.includes(p4.id)).toBeFalsy();

    const p4Balance = calculateRoommateBalance(p4, allTxsAfter3);
    expect(p4Balance.status).toBe(BalanceStatus.OWES_YOU);
    expect(p4Balance.absAmountPaise).toBe(20000);

    // Now P4 also clears history -> Garbage collection should permanently delete the split bill
    await clearPersonHistory({ personId: p4.id, clearExpenses: true, deleteSettlements: false });

    const groupsAfter4 = await db.splitGroups.toArray();
    const splitTxsAfter4 = (await db.transactions.toArray()).filter((t) => !!t.groupId);
    expect(groupsAfter4.length).toBe(0);
    expect(splitTxsAfter4.length).toBe(0);

    // P4's ₹200 due must still be preserved via BALANCE_ANCHOR!
    const allTxsAfter4 = await db.transactions.toArray();
    const p4BalanceAfter = calculateRoommateBalance(p4, allTxsAfter4);
    expect(p4BalanceAfter.status).toBe(BalanceStatus.OWES_YOU);
    expect(p4BalanceAfter.absAmountPaise).toBe(20000);
  });

  it('(b) deleting old settlements keeps live balance locked at ₹0 via BALANCE_ANCHOR', async () => {
    const rahul = await addPerson('Rahul');
    const t1 = new Date('2026-01-05T10:00:00Z').getTime();
    const t2 = new Date('2026-01-06T10:00:00Z').getTime();

    // Rahul paid ₹500 for ME, then ME settled ₹500 to Rahul
    await addTransaction(rahul.id, ME_ID, 50000, 'Rent share', Category.ROOM, t1, TransactionType.EXPENSE);
    const settlement = await addTransaction(ME_ID, rahul.id, 50000, 'GPay Settlement', Category.OTHER, t2, TransactionType.SETTLEMENT);

    // Verify ₹0 checkpoint detection
    const txsBefore = await db.transactions.toArray();
    expect(findLastSettledCheckpointTimestamp(rahul.id, txsBefore)).toBe(t2);
    expect(calculateRoommateBalance(rahul, txsBefore).netAmountPaise).toBe(0);

    // Delete ONLY the settlement receipt safely
    const res = await deleteSettlementSafely(settlement.id);
    expect(res.deletedSettlementsCount).toBe(1);
    expect(res.anchorCreated).toBe(true);
    expect(res.driftPaise).toBe(-50000);

    const txsAfter = await db.transactions.toArray();
    const balanceAfter = calculateRoommateBalance(rahul, txsAfter);
    expect(balanceAfter.status).toBe(BalanceStatus.SETTLED);
    expect(balanceAfter.netAmountPaise).toBe(0);

    // Anchor must be marked isSystemAnchor: true
    const anchors = txsAfter.filter((t) => t.isSystemAnchor);
    expect(anchors.length).toBe(1);
    expect(anchors[0].type).toBe(TransactionType.BALANCE_ANCHOR);
  });

  it('(c) clearing a partial unsettled month preserves exact dues via BALANCE_ANCHOR', async () => {
    const aman = await addPerson('Aman');

    // January expenses (unsettled): ME paid ₹350, Aman paid ₹150 -> Aman owes ME ₹200
    const jan10 = new Date('2026-01-10T10:00:00Z').getTime();
    const jan20 = new Date('2026-01-20T10:00:00Z').getTime();
    const feb05 = new Date('2026-02-05T10:00:00Z').getTime();

    await addTransaction(ME_ID, aman.id, 35000, 'Jan Groceries', Category.GROCERIES, jan10, TransactionType.EXPENSE);
    await addTransaction(aman.id, ME_ID, 15000, 'Jan Snacks', Category.FOOD, jan20, TransactionType.EXPENSE);
    // February expense: ME paid ₹100 -> Total Aman owes ME = ₹300 (-30000)
    await addTransaction(ME_ID, aman.id, 10000, 'Feb Coffee', Category.DRINKS, feb05, TransactionType.EXPENSE);

    const txsBefore = await db.transactions.toArray();
    expect(calculateRoommateBalance(aman, txsBefore).netAmountPaise).toBe(-30000);

    // Clear only January (Jan 1 - Jan 31)
    const janStart = new Date('2026-01-01T00:00:00Z').getTime();
    const janEnd = new Date('2026-01-31T23:59:59Z').getTime();

    const result = await clearPersonHistory({
      personId: aman.id,
      startTimestamp: janStart,
      endTimestamp: janEnd,
      clearExpenses: true,
      deleteSettlements: false
    });

    expect(result.clearedExpensesCount).toBe(2);
    expect(result.beforeBalancePaise).toBe(-30000);
    expect(result.anchorCreated).toBe(true);
    expect(result.driftPaise).toBe(-20000);

    // Total balance must remain -30000 (Aman owes ME ₹300)
    const txsAfter = await db.transactions.toArray();
    const balanceAfter = calculateRoommateBalance(aman, txsAfter);
    expect(balanceAfter.status).toBe(BalanceStatus.OWES_YOU);
    expect(balanceAfter.absAmountPaise).toBe(30000);

    // Only Feb Coffee should remain as a visible (non-anchor) transaction
    const visibleTxs = txsAfter.filter((t) => !t.isSystemAnchor);
    expect(visibleTxs.length).toBe(1);
    expect(visibleTxs[0].description).toBe('Feb Coffee');
  });
});
