import {
  BalanceStatus,
  GlobalBalanceSummary,
  ME_ID,
  Person,
  RoommateBalance,
  Transaction
} from '../types';

export function calculateRoommateBalance(
  roommate: Person,
  transactions: Transaction[]
): RoommateBalance {
  let youOwePaise = 0;
  let owesYouPaise = 0;

  for (const tx of transactions) {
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
