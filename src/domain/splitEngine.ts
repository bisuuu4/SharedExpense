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
