import { describe, expect, it } from 'vitest';
import { estimateSplit, largestRemainder } from './splitEngine';
import { previewInput } from './expenseForm';

// Ids sort as A < B < C, like the backend's tie-break (ascending user id).
const A = '00000000-0000-0000-0000-000000000001';
const B = '00000000-0000-0000-0000-000000000002';
const C = '00000000-0000-0000-0000-000000000003';
const shares = (estimate) => Object.fromEntries(Object.entries(estimate.rows).filter(([, r]) => r.isParticipant).map(([id, r]) => [id, r.share]));

describe('largestRemainder', () => {
  it('splits ₹1,000 three ways exactly', () => {
    expect(largestRemainder(100_000, [[A, 1], [B, 1], [C, 1]])).toEqual({
      [A]: { share: 33_334, adjustment: 1 },
      [B]: { share: 33_333, adjustment: 0 },
      [C]: { share: 33_333, adjustment: 0 },
    });
  });

  it.each([
    [1, [1, 0, 0]],
    [2, [1, 1, 0]],
    [100, [34, 33, 33]],
  ])('%i paise among three people', (amount, expected) => {
    const result = largestRemainder(amount, [[C, 1], [A, 1], [B, 1]]);
    expect([A, B, C].map((id) => result[id].share)).toEqual(expected);
  });

  it('gives the leftover to the largest fraction first, and nothing to zero weights', () => {
    expect(largestRemainder(10, [[A, 1], [B, 2]])).toEqual({ [A]: { share: 3, adjustment: 0 }, [B]: { share: 7, adjustment: 1 } });
    expect(largestRemainder(100, [[A, 0], [B, 1], [C, 2]])).toEqual({
      [A]: { share: 0, adjustment: 0 },
      [B]: { share: 33, adjustment: 0 },
      [C]: { share: 67, adjustment: 1 },
    });
  });

  it('stays exact far beyond float precision', () => {
    const result = largestRemainder(Number.MAX_SAFE_INTEGER, [[A, 1], [B, 1], [C, 1]]);
    expect(Object.values(result).reduce((s, r) => s + BigInt(r.share), 0n)).toBe(BigInt(Number.MAX_SAFE_INTEGER));
  });

  it('rejects invalid weights', () => {
    expect(largestRemainder(100, [[A, 0], [B, 0]])).toBeNull();
    expect(largestRemainder(100, [[A, -1], [B, 2]])).toBeNull();
  });
});

describe('estimateSplit', () => {
  it('computes per-expense nets with multiple payers', () => {
    const estimate = estimateSplit({
      amountMinor: 300_000,
      splitType: 'equal',
      payers: [{ user_id: A, amount_minor: 200_000 }, { user_id: B, amount_minor: 100_000 }],
      participants: [{ user_id: A }, { user_id: B }, { user_id: C }],
    });
    expect(Object.fromEntries(Object.entries(estimate.rows).map(([id, r]) => [id, r.net]))).toEqual({ [A]: 100_000, [B]: 0, [C]: -100_000 });
  });

  it('handles every split type', () => {
    const people = (values) => [A, B, C].map((id, i) => ({ user_id: id, split_value: values[i] }));
    expect(shares(estimateSplit({ amountMinor: 200_000, splitType: 'exact', participants: people([50_000, 70_000, 80_000]) }))).toEqual({ [A]: 50_000, [B]: 70_000, [C]: 80_000 });
    expect(shares(estimateSplit({ amountMinor: 100_000, splitType: 'percentage', participants: people([5_000, 3_000, 2_000]) }))).toEqual({ [A]: 50_000, [B]: 30_000, [C]: 20_000 });
    expect(shares(estimateSplit({ amountMinor: 120_000, splitType: 'shares', participants: people([1, 2, 3]) }))).toEqual({ [A]: 20_000, [B]: 40_000, [C]: 60_000 });
  });

  it('returns null until the configuration is valid', () => {
    expect(estimateSplit({ amountMinor: 1_000, splitType: 'percentage', participants: [{ user_id: A, split_value: 9_000 }] })).toBeNull();
    expect(estimateSplit({ amountMinor: 1_000, splitType: 'exact', participants: [{ user_id: A, split_value: 900 }] })).toBeNull();
    expect(estimateSplit({ amountMinor: 0, splitType: 'equal', participants: [{ user_id: A }] })).toBeNull();
  });

  it('gives a non-participating payer no share and a positive net', () => {
    const estimate = estimateSplit({ amountMinor: 90_000, splitType: 'equal', payers: [{ user_id: C, amount_minor: 90_000 }], participants: [{ user_id: A }, { user_id: B }] });
    expect(estimate.rows[C]).toEqual({ share: 0, paid: 90_000, net: 90_000, adjustment: 0, isParticipant: false });
  });

  it('builds its input from the form values', () => {
    const input = previewInput({
      amount: '1,000',
      payerIds: [A],
      payerAmounts: {},
      participantIds: [A, B, C],
      splitType: 'equal',
      splitValues: {},
    });
    expect(input).toMatchObject({ amountMinor: 100_000, payers: [{ user_id: A, amount_minor: 100_000 }] });
    expect(shares(estimateSplit(input))[A]).toBe(33_334);
  });
});
