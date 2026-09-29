import { describe, it, expect } from 'vitest';
import { evaluateMathExpression, containsMathOperator } from '../src/utils/mathParser';

describe('Inline Math Expression Evaluator Unit Tests', () => {
  it('evaluates basic addition, subtraction, multiplication, division', () => {
    expect(evaluateMathExpression('183+347')).toBe(530);
    expect(evaluateMathExpression('50*3')).toBe(150);
    expect(evaluateMathExpression('1200-150')).toBe(1050);
    expect(evaluateMathExpression('100/4')).toBe(25);
  });

  it('respects operator precedence (* and / over + and -)', () => {
    expect(evaluateMathExpression('10+20*3')).toBe(70);
    expect(evaluateMathExpression('100-20/4')).toBe(95);
  });

  it('evaluates expressions with parentheses ()', () => {
    expect(evaluateMathExpression('(100-20)/4')).toBe(20);
    expect(evaluateMathExpression('(10+20)*(5-2)')).toBe(90);
  });

  it('evaluates decimal numbers correctly', () => {
    expect(evaluateMathExpression('15.5+4.5')).toBe(20);
    expect(evaluateMathExpression('10.25 * 4')).toBe(41);
  });

  it('returns null on invalid input, division by zero, or invalid syntax', () => {
    expect(evaluateMathExpression('10++5')).toBeNull();
    expect(evaluateMathExpression('abc')).toBeNull();
    expect(evaluateMathExpression('10/0')).toBeNull();
    expect(evaluateMathExpression('(10+5')).toBeNull();
    expect(evaluateMathExpression('')).toBeNull();
  });

  it('correctly identifies whether string contains math operators', () => {
    expect(containsMathOperator('183+347')).toBe(true);
    expect(containsMathOperator('500')).toBe(false);
    expect(containsMathOperator('10*5')).toBe(true);
  });
});
