export function calculateEqualSplit(
  totalPaise: number,
  participantIds: string[]
): Map<string, number> {
  const result = new Map<string, number>();
  const count = participantIds.length;
  if (count === 0 || totalPaise <= 0) return result;

  const baseShare = Math.floor(totalPaise / count);
  const remainder = totalPaise % count;

  participantIds.forEach((id, index) => {
    const extra = index < remainder ? 1 : 0;
    result.set(id, baseShare + extra);
  });

  return result;
}

export function validateCustomSplit(
  totalPaise: number,
  splitAmounts: Record<string, number>
): { isValid: boolean; allocated: number; difference: number } {
  const allocated = Object.values(splitAmounts).reduce((acc, curr) => acc + curr, 0);
  const difference = totalPaise - allocated;
  return {
    isValid: allocated === totalPaise,
    allocated,
    difference
  };
}

/**
 * Auto-balances unlocked participants when locked participants' custom shares are edited.
 * Guarantees sum of all participant shares equals totalPaise strictly (allocating remainder paise).
 */
export function autoBalanceCustomSplit(
  totalPaise: number,
  lockedParticipantIds: Set<string>,
  currentSharesPaise: Record<string, number>,
  activeParticipantIds: string[]
): Record<string, number> {
  const result: Record<string, number> = { ...currentSharesPaise };

  // Calculate sum of locked participants
  let lockedSum = 0;
  lockedParticipantIds.forEach((id) => {
    if (activeParticipantIds.includes(id)) {
      lockedSum += Math.max(0, result[id] || 0);
    }
  });

  const remainingPaise = totalPaise - lockedSum;
  const unlockedIds = activeParticipantIds.filter((id) => !lockedParticipantIds.has(id));

  if (unlockedIds.length === 0) {
    return result;
  }

  if (remainingPaise <= 0) {
    // If locked sum meets or exceeds total, set unlocked shares to 0
    unlockedIds.forEach((id) => {
      result[id] = 0;
    });
    return result;
  }

  const baseShare = Math.floor(remainingPaise / unlockedIds.length);
  const remainder = remainingPaise % unlockedIds.length;

  unlockedIds.forEach((id, index) => {
    const extra = index < remainder ? 1 : 0;
    result[id] = baseShare + extra;
  });

  return result;
}

