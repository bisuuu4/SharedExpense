import { describe, it, expect } from 'vitest';
import { calculateEqualSplit, validateCustomSplit, autoBalanceCustomSplit } from '../src/domain/splitEngine';

describe('Split Engine Unit Tests', () => {
  it('splits ₹100 equally across 3 people without loss of integer paise', () => {
    // ₹100 = 10000 paise split 3 ways -> 3334, 3333, 3333 = 10000
    const participants = ['me', 'rahul', 'aman'];
    const result = calculateEqualSplit(10000, participants);

    expect(result.get('me')).toBe(3334);
    expect(result.get('rahul')).toBe(3333);
    expect(result.get('aman')).toBe(3333);

    const total = Array.from(result.values()).reduce((a, b) => a + b, 0);
    expect(total).toBe(10000);
  });

  it('validates custom split allocation correctly', () => {
    const billPaise = 25000; // ₹250
    const sharesValid = { me: 7000, rahul: 8500, aman: 9500 };
    const val1 = validateCustomSplit(billPaise, sharesValid);
    expect(val1.isValid).toBe(true);
    expect(val1.allocated).toBe(25000);
    expect(val1.difference).toBe(0);

    const sharesInvalidUnder = { me: 7000, rahul: 8500, aman: 7500 }; // 23000
    const val2 = validateCustomSplit(billPaise, sharesInvalidUnder);
    expect(val2.isValid).toBe(false);
    expect(val2.difference).toBe(2000);

    const sharesInvalidOver = { me: 7000, rahul: 8500, aman: 11500 }; // 27000
    const val3 = validateCustomSplit(billPaise, sharesInvalidOver);
    expect(val3.isValid).toBe(false);
    expect(val3.difference).toBe(-2000);
  });

  it('splits ₹502 bill equally across 4 participants after 1 participant is removed', () => {
    // ₹502 = 50200 paise split 4 ways -> 12550 paise (₹125.50) each
    const participants = ['bisu', 'roomie1', 'roomie2', 'roomie3'];
    const result = calculateEqualSplit(50200, participants);

    expect(result.get('bisu')).toBe(12550);
    expect(result.get('roomie1')).toBe(12550);
    expect(result.get('roomie2')).toBe(12550);
    expect(result.get('roomie3')).toBe(12550);

    const total = Array.from(result.values()).reduce((a, b) => a + b, 0);
    expect(total).toBe(50200);
  });

  it('auto-balances custom split when 1 participant is locked', () => {
    // Total ₹500 (50000 paise), 3 participants: bisu, roomie1, roomie2
    // Bisu locked at ₹200 (20000 paise). Remaining ₹300 (30000 paise) split equally between roomie1 and roomie2 (₹150 / 15000 paise each).
    const participants = ['bisu', 'roomie1', 'roomie2'];
    const locked = new Set(['bisu']);
    const currentShares = { bisu: 20000, roomie1: 15000, roomie2: 15000 };

    const balanced = autoBalanceCustomSplit(50000, locked, currentShares, participants);
    expect(balanced.bisu).toBe(20000);
    expect(balanced.roomie1).toBe(15000);
    expect(balanced.roomie2).toBe(15000);
    expect(balanced.bisu + balanced.roomie1 + balanced.roomie2).toBe(50000);
  });

  it('distributes odd paise remainder among unlocked participants in custom split', () => {
    // Total ₹100 (10000 paise), 3 participants: bisu, roomie1, roomie2
    // Bisu locked at ₹40 (4000 paise). Remaining 6000 paise split 2 ways -> 3000 each.
    // If Bisu locked at ₹40.01 (4001 paise). Remaining 5999 paise split 2 ways -> 2999 base + 1 remainder -> roomie1 gets 3000, roomie2 gets 2999.
    const participants = ['bisu', 'roomie1', 'roomie2'];
    const locked = new Set(['bisu']);
    const currentShares = { bisu: 4001, roomie1: 0, roomie2: 0 };

    const balanced = autoBalanceCustomSplit(10000, locked, currentShares, participants);
    expect(balanced.bisu).toBe(4001);
    expect(balanced.roomie1).toBe(3000);
    expect(balanced.roomie2).toBe(2999);
    expect(balanced.bisu + balanced.roomie1 + balanced.roomie2).toBe(10000);
  });
});


