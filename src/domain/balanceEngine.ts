import {
  BalanceStatus,
  GlobalBalanceSummary,
  ME_ID,
  Person,
  RoommateBalance,
  Transaction,
  TransactionType
} from '../types';

export function calculateRoommateBalance(
  roommate: Person,
  transactions: Transaction[]
): RoommateBalance {
  let youOwePaise = 0;
  let owesYouPaise = 0;

  for (const tx of transactions) {
    if (tx.clearedForPersonIds?.includes(roommate.id)) {
      continue;
    }

    if (tx.type === TransactionType.BALANCE_ANCHOR || tx.isSystemAnchor) {
      const targetPersonId = tx.personId || (tx.payerId === ME_ID ? tx.receiverId : tx.payerId);
      if (targetPersonId === roommate.id) {
        if (tx.amountPaise > 0) {
          youOwePaise += tx.amountPaise;
        } else if (tx.amountPaise < 0) {
          owesYouPaise += Math.abs(tx.amountPaise);
        }
      }
      continue;
    }

    if (tx.payerId === roommate.id && tx.receiverId === ME_ID) {
      // Roommate paid for ME -> ME owes roommate
      youOwePaise += tx.amountPaise;
    } else if (tx.payerId === ME_ID && tx.receiverId === roommate.id) {
      // ME paid for roommate -> Roommate owes ME
      owesYouPaise += tx.amountPaise;
    }
  }

  const netAmountPaise = youOwePaise - owesYouPaise;
  let status = BalanceStatus.SETTLED;
  if (netAmountPaise > 0) {
    status = BalanceStatus.YOU_OWE;
  } else if (netAmountPaise < 0) {
    status = BalanceStatus.OWES_YOU;
  }

  return {
    roommate,
    netAmountPaise,
    status,
    absAmountPaise: Math.abs(netAmountPaise)
  };
}

/**
 * Finds the latest transaction timestamp where the running net balance with `personId`
 * was exactly ₹0 (0 paise). Returns null if no ₹0 checkpoint exists.
 */
export function findLastSettledCheckpointTimestamp(
  personId: string,
  transactions: Transaction[]
): number | null {
  let anchorOffsetPaise = 0;
  const visibleTxs: Transaction[] = [];

  for (const tx of transactions) {
    if (tx.clearedForPersonIds?.includes(personId)) continue;

    if (tx.type === TransactionType.BALANCE_ANCHOR || tx.isSystemAnchor) {
      const targetPersonId = tx.personId || (tx.payerId === ME_ID ? tx.receiverId : tx.payerId);
      if (targetPersonId === personId) {
        anchorOffsetPaise += tx.amountPaise;
      }
      continue;
    }

    if (
      (tx.payerId === personId && tx.receiverId === ME_ID) ||
      (tx.payerId === ME_ID && tx.receiverId === personId)
    ) {
      visibleTxs.push(tx);
    }
  }

  if (visibleTxs.length === 0) return null;

  visibleTxs.sort((a, b) => a.dateTimestamp - b.dateTimestamp || a.createdAt - b.createdAt);

  let runningNetPaise = anchorOffsetPaise;
  let lastZeroTimestamp: number | null = null;

  for (const tx of visibleTxs) {
    if (tx.payerId === personId && tx.receiverId === ME_ID) {
      runningNetPaise += tx.amountPaise;
    } else if (tx.payerId === ME_ID && tx.receiverId === personId) {
      runningNetPaise -= tx.amountPaise;
    }

    if (runningNetPaise === 0) {
      lastZeroTimestamp = tx.dateTimestamp;
    }
  }

  return lastZeroTimestamp;
}

export function calculateGlobalBalanceSummary(
  roommates: Person[],
  transactions: Transaction[]
): GlobalBalanceSummary {
  const roommateBalances: RoommateBalance[] = [];
  let totalToPayPaise = 0;
  let totalToReceivePaise = 0;

  for (const r of roommates) {
    if (r.id === ME_ID || r.isArchived) continue;
    const rb = calculateRoommateBalance(r, transactions);
    roommateBalances.push(rb);

    if (rb.netAmountPaise > 0) {
      totalToPayPaise += rb.netAmountPaise;
    } else if (rb.netAmountPaise < 0) {
      totalToReceivePaise += rb.absAmountPaise;
    }
  }

  return {
    totalToPayPaise,
    totalToReceivePaise,
    netBalancePaise: totalToReceivePaise - totalToPayPaise,
    roommateBalances
  };
}
