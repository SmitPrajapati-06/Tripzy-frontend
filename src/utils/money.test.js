import { describe, expect, it } from 'vitest';
import { bpToInput, formatMinor, formatPercent, minorToInput, parseAmount, parsePercent, parseShares, sumMinor } from './money';
import { buildExpensePayload, diffPayload, formFromExpense, payerAllocation, splitAllocation, touchesMoney } from './expenseForm';

describe('parseAmount', () => {
  it.each([
    ['0.01', 1],
    ['100.25', 10_025],
    ['1,000.50', 100_050],
    ['99999.99', 9_999_999],
    ['₹ 2,000', 200_000],
    ['  12.5 ', 1_250],
    ['.5', 50],
    ['007', 700],
    ['10000000', 1_000_000_000],
  ])('parses %s exactly as %i paise', (input, minor) => {
    expect(parseAmount(input)).toEqual({ minor });
  });

  it.each([
    ['', 'Enter an amount'],
    ['0', 'Amount must be greater than zero'],
    ['0.00', 'Amount must be greater than zero'],
    ['-5', "Amount can't be negative"],
    ['1.005', 'Use at most 2 decimal places'],
    ['100.255', 'Use at most 2 decimal places'],
    ['1e3', 'Enter a valid amount, like 1250 or 1250.50'],
    ['NaN', 'Enter a valid amount, like 1250 or 1250.50'],
    ['Infinity', 'Enter a valid amount, like 1250 or 1250.50'],
    ['12.3.4', 'Enter a valid amount, like 1250 or 1250.50'],
    ['10000000.01', 'The maximum is ₹1,00,00,000.00'],
  ])('rejects %j without rounding', (input, error) => {
    expect(parseAmount(input)).toEqual({ error });
  });

  it('never loses precision where floats would (0.1 + 0.2)', () => {
    expect(sumMinor([parseAmount('0.1').minor, parseAmount('0.2').minor])).toBe(parseAmount('0.3').minor);
  });
});

describe('formatMinor', () => {
  it.each([
    [1, '₹0.01'],
    [10_025, '₹100.25'],
    [100_050, '₹1,000.50'],
    [9_999_999, '₹99,999.99'],
    [1_000_000_000, '₹1,00,00,000.00'],
    [-2_500, '-₹25.00'],
  ])('formats %i as %s', (minor, text) => {
    expect(formatMinor(minor)).toBe(text);
  });

  it('can hide a zero fraction and rejects non-integers', () => {
    expect(formatMinor(200_000, 'INR', { hideZeroFraction: true })).toBe('₹2,000');
    expect(formatMinor(200_050, 'INR', { hideZeroFraction: true })).toBe('₹2,000.50');
    expect(formatMinor(1.5)).toBe('—');
    expect(formatMinor(null)).toBe('—');
  });

  it('round-trips through the edit input', () => {
    [1, 10_025, 100_050, 200_000].forEach((minor) => expect(parseAmount(minorToInput(minor)).minor).toBe(minor));
  });
});

describe('percentages and shares', () => {
  it('parses basis points exactly', () => {
    expect(parsePercent('33.33')).toEqual({ bp: 3_333 });
    expect(parsePercent('50%')).toEqual({ bp: 5_000 });
    expect(parsePercent('100.01').error).toBeTruthy();
    expect(parsePercent('12.345').error).toBeTruthy();
    expect(parsePercent('0')).toEqual({ bp: 0 }); // 0% is allowed (Phase 5)
    expect(formatPercent(3_333)).toBe('33.33%');
    expect(formatPercent(2_550)).toBe('25.5%');
    expect(bpToInput(5_000)).toBe('50');
  });

  it('accepts whole-number shares only', () => {
    expect(parseShares('2')).toEqual({ shares: 2 });
    expect(parseShares('1.5').error).toBeTruthy();
    expect(parseShares('0')).toEqual({ shares: 0 }); // 0 shares is allowed; the total must be > 0
    expect(parseShares('-1').error).toBeTruthy();
  });
});

// --- Form -----------------------------------------------------------------------------------

const base = {
  title: 'Dinner',
  description: '',
  amount: '5,000',
  categoryId: 'food_dining',
  date: '2030-03-10',
  time: '',
  payerIds: ['a'],
  payerAmounts: {},
  participantIds: ['a', 'b', 'c'],
  splitType: 'equal',
  splitValues: {},
};

describe('buildExpensePayload', () => {
  it('builds a single-payer payload in minor units', () => {
    const { errors, payload } = buildExpensePayload(base);
    expect(errors).toEqual({});
    expect(payload).toMatchObject({
      title: 'Dinner',
      amount_minor: 500_000,
      payers: [{ user_id: 'a', amount_minor: 500_000 }],
      participants: [{ user_id: 'a' }, { user_id: 'b' }, { user_id: 'c' }],
      split_type: 'equal',
      expense_time: null,
      description: null,
    });
  });

  it('requires multiple payer contributions to add up exactly', () => {
    const values = { ...base, payerIds: ['a', 'b'], payerAmounts: { a: '3000', b: '1999.99' } };
    expect(payerAllocation(values).remainingMinor).toBe(1);
    expect(buildExpensePayload(values).errors.payers).toBe('₹0.01 still to assign — contributions must add up to ₹5,000.00');
    const over = { ...values, payerAmounts: { a: '3000', b: '2000.50' } };
    expect(buildExpensePayload(over).errors.payers).toMatch(/^₹0.50 too much/);
    const ok = buildExpensePayload({ ...values, payerAmounts: { a: '3000', b: '2000' } });
    expect(ok.payload.payers).toEqual([
      { user_id: 'a', amount_minor: 300_000 },
      { user_id: 'b', amount_minor: 200_000 },
    ]);
  });

  it('reports missing fields', () => {
    const { errors } = buildExpensePayload({ ...base, title: ' ', amount: '', payerIds: [], participantIds: [], date: '' });
    expect(Object.keys(errors).sort()).toEqual(['amount', 'date', 'participants', 'payers', 'title']);
  });

  it('validates split configurations', () => {
    const exact = { ...base, amount: '100', splitType: 'exact', splitValues: { a: '50', b: '30', c: '20' } };
    expect(buildExpensePayload(exact).payload.participants.map((p) => p.split_value)).toEqual([5_000, 3_000, 2_000]);
    expect(buildExpensePayload({ ...exact, splitValues: { a: '50', b: '30', c: '10' } }).errors.split).toBe('₹10.00 remaining to allocate');
    expect(buildExpensePayload({ ...exact, splitValues: { a: '50', b: '30', c: '30' } }).errors.split).toBe('₹10.00 more than the expense total');
    expect(buildExpensePayload({ ...exact, splitValues: { a: '0', b: '50', c: '50' } }).payload.participants[0].split_value).toBe(0);
    const pct = { ...base, splitType: 'percentage', splitValues: { a: '33.33', b: '33.33', c: '33.34' } };
    expect(splitAllocation(pct).total).toBe(10_000);
    expect(buildExpensePayload(pct).errors).toEqual({});
    expect(buildExpensePayload({ ...pct, splitValues: { a: '33.33', b: '33.33', c: '33.33' } }).errors.split).toBe(
      'Your percentages must total 100% (currently 99.99%)',
    );
    const shares = { ...base, splitType: 'shares', splitValues: { a: '2', b: '1' } };
    expect(buildExpensePayload(shares).errors.splitValues).toEqual({ c: 'Use a whole number' });
    expect(buildExpensePayload(shares).errors.split).toBe('Enter valid share values');
    expect(buildExpensePayload({ ...shares, splitValues: { a: '0', b: '0', c: '0' } }).errors.split).toMatch(/^Enter valid share values/);
  });
});

describe('editing', () => {
  const expense = {
    title: 'Dinner',
    description: null,
    amount_minor: 200_000,
    currency: 'INR',
    category: { id: 'food_dining' },
    expense_date: '2030-03-10',
    expense_time: '20:45:00',
    split_type: 'equal',
    payers: [
      { user: { id: 'a' }, amount_minor: 100_000 },
      { user: { id: 'b' }, amount_minor: 100_000 },
    ],
    participants: [{ user: { id: 'a' }, split_value: null }, { user: { id: 'b' }, split_value: null }],
  };

  it('prefills the form and detects only real changes', () => {
    const values = formFromExpense(expense);
    expect(values).toMatchObject({ amount: '2000', time: '20:45', payerIds: ['a', 'b'], payerAmounts: { a: '1000', b: '1000' } });
    const same = buildExpensePayload(values).payload;
    expect(diffPayload(same, expense)).toEqual({});

    const changed = buildExpensePayload({ ...values, amount: '3000', payerAmounts: { a: '2000', b: '1000' } }).payload;
    const changes = diffPayload(changed, expense);
    expect(changes.amount_minor).toBe(300_000);
    expect(changes.payers).toHaveLength(2);
    expect(touchesMoney(changes)).toBe(true);
    expect(touchesMoney(diffPayload({ ...same, title: 'Lunch' }, expense))).toBe(false);
  });
});
