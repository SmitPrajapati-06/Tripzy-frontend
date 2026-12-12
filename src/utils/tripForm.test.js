import { describe, expect, it } from 'vitest';
import { diffTrip, emptyTripValues, toTripPayload, tripToFormValues, tripValidators as v } from './tripForm';
import { formatDateRange, formatMoney, timelineText } from './trips';
import { makeTrip } from '../test/trips';

describe('trip form validation', () => {
  it('requires and limits text fields', () => {
    expect(v.name('   ')).toBe('Trip name is required');
    expect(v.name('a'.repeat(101))).toMatch(/at most 100/);
    expect(v.name('  Goa  ')).toBeNull();
    expect(v.destination('')).toBe('Destination is required');
    expect(v.description('x'.repeat(2001))).toMatch(/at most 2000/);
  });

  it('checks covers against the bundled catalogue', () => {
    expect(v.coverId('')).toBe('Choose a cover image');
    expect(v.coverId('cover-unknown')).toBe('Choose a cover image');
    expect(v.coverId('cover-beach')).toBeNull();
  });

  it('checks dates and their order', () => {
    expect(v.startDate('')).toBe('Start date is required');
    expect(v.startDate('1999-12-31')).toMatch(/between 2000 and 2100/);
    expect(v.endDate('2030-01-01', { startDate: '2030-01-02' })).toMatch(/earlier than the start/);
    expect(v.endDate('2030-01-02', { startDate: '2030-01-02' })).toBeNull();
  });

  it('accepts optional, non-negative budgets with up to two decimals', () => {
    expect(v.budget('')).toBeNull();
    expect(v.budget('45,000.50')).toBeNull();
    expect(v.budget('-1')).toBe('Budget cannot be negative');
    expect(v.budget('1.234')).toMatch(/2 decimal/);
    expect(v.budget('abc')).toMatch(/2 decimal/);
    expect(v.budget('99999999999')).toBeTruthy();
  });
});

describe('payload helpers', () => {
  it('normalises the payload like the backend', () => {
    const payload = toTripPayload({
      ...emptyTripValues,
      name: '  Goa   Trip ',
      destination: 'Goa ',
      description: '  ',
      coverId: 'cover-beach',
      startDate: '2030-01-01',
      endDate: '2030-01-02',
      budget: '₹ 1,000',
    });
    expect(payload).toEqual({
      name: 'Goa Trip',
      destination: 'Goa',
      description: null,
      cover_id: 'cover-beach',
      start_date: '2030-01-01',
      end_date: '2030-01-02',
      estimated_budget: '1000',
      currency: 'INR',
    });
  });

  it('round-trips a trip and diffs only real changes', () => {
    const trip = makeTrip({ estimated_budget: '45000.00', description: 'Hi' });
    const same = toTripPayload(tripToFormValues(trip));
    expect(diffTrip(trip, same)).toEqual({});
    expect(diffTrip(trip, { ...same, estimated_budget: null, name: 'New' })).toEqual({ estimated_budget: null, name: 'New' });
  });
});

describe('display helpers', () => {
  it('formats INR amounts and date ranges', () => {
    expect(formatMoney('45000.00')).toBe('₹45,000');
    expect(formatMoney('1234567.5')).toBe('₹12,34,567.50');
    expect(formatMoney(null)).toBeNull();
    expect(formatDateRange('2030-03-10', '2030-03-14')).toContain('–');
    expect(formatDateRange(null, '2030-03-14')).toBe('—');
  });

  it('describes the timeline from real dates', () => {
    const trip = makeTrip({ start_date: '2030-03-10', end_date: '2030-03-14', status: 'upcoming' });
    expect(timelineText(trip, '2030-03-09')).toBe('Starts tomorrow');
    expect(timelineText(trip, '2030-03-01')).toBe('Starts in 9 days');
    expect(timelineText({ ...trip, status: 'active' }, '2030-03-12')).toBe('Day 3 of 5');
    expect(timelineText({ ...trip, status: 'completed' }, '2030-03-12')).toBe('Trip completed');
  });
});
