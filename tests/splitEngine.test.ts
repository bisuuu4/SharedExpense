import { describe, it, expect } from 'vitest';
import { calculateEqualSplit, validateCustomSplit } from '../src/domain/splitEngine';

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
});

