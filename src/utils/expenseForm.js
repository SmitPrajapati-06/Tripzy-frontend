import { bpToInput, formatMinor, formatPercent, minorToInput, parseAmount, parsePercent, parseShares, sumMinor } from './money';

/*
 * Pure helpers for the Add/Edit expense form. The form keeps what the user
 * typed (strings); `buildExpensePayload` validates it and converts it into the
 * API payload (integer minor units). The server re-validates everything and
 * calculates the actual shares; the form only sends the split configuration.
 */

export const TITLE_MAX = 120;
export const NOTES_MAX = 2000;

export function emptyExpenseForm({ today, categoryId = 'food_dining', me, memberIds = [] }) {
  return {
    title: '',
    description: '',
    amount: '',
    categoryId,
    date: today,
    time: '',
    payerIds: me ? [me] : [],
    payerAmounts: {},
    participantIds: [...memberIds],
    splitType: 'equal',
    splitValues: {},
  };
}

/** Form values for an existing expense (edit). */
export function formFromExpense(expense) {
  const currency = expense.currency;
  const splitValues = {};
  expense.participants.forEach((p) => {
    if (p.split_value == null) return;
    if (expense.split_type === 'exact') splitValues[p.user.id] = minorToInput(p.split_value, currency);
    else if (expense.split_type === 'percentage') splitValues[p.user.id] = bpToInput(p.split_value);
    else splitValues[p.user.id] = String(p.split_value);
  });
  return {
    title: expense.title,
    description: expense.description ?? '',
    amount: minorToInput(expense.amount_minor, currency),
    categoryId: expense.category.id,
    date: expense.expense_date,
    time: expense.expense_time ? expense.expense_time.slice(0, 5) : '',
    payerIds: expense.payers.map((p) => p.user.id),
    payerAmounts: Object.fromEntries(expense.payers.map((p) => [p.user.id, minorToInput(p.amount_minor, currency)])),
    participantIds: expense.participants.map((p) => p.user.id),
    splitType: expense.split_type,
    splitValues,
  };
}

/** Live totals for the "Paid by" section. A single payer always pays the whole amount. */
export function payerAllocation(values, currency = 'INR') {
  const total = parseAmount(values.amount, { currency });
  const totalMinor = total.minor ?? null;
  if (values.payerIds.length <= 1) {
    return { totalMinor, allocatedMinor: totalMinor ?? 0, remainingMinor: 0, errors: {}, single: true };
  }
  const errors = {};
  const amounts = values.payerIds.map((id) => {
    const parsed = parseAmount(values.payerAmounts[id] ?? '', { currency });
    if (parsed.error) errors[id] = parsed.error;
    return parsed.minor ?? 0;
  });
  const allocatedMinor = sumMinor(amounts);
  return {
    totalMinor,
    allocatedMinor,
    remainingMinor: totalMinor === null ? null : totalMinor - allocatedMinor,
    errors,
    single: false,
  };
}

/** Live totals for custom amounts / percentages / shares. */
export function splitAllocation(values, currency = 'INR') {
  const { splitType, participantIds, splitValues } = values;
  if (splitType === 'equal') return { errors: {}, parsed: {}, total: null, target: null };
  const errors = {};
  const parsed = {};
  participantIds.forEach((id) => {
    const raw = splitValues[id] ?? '';
    let result;
    if (splitType === 'exact') result = parseAmount(raw, { currency, allowZero: true });
    else if (splitType === 'percentage') result = parsePercent(raw);
    else result = parseShares(raw);
    if (result.error) errors[id] = result.error;
    else parsed[id] = result.minor ?? result.bp ?? result.shares;
  });
  const total = sumMinor(Object.values(parsed));
  const amount = parseAmount(values.amount, { currency }).minor ?? null;
  const target = splitType === 'exact' ? amount : splitType === 'percentage' ? 10_000 : null;
  return { errors, parsed, total, target };
}

/**
 * Validate everything and build the API payload.
 * @returns {{ errors: Record<string,string>, payload: object|null }}
 */
export function buildExpensePayload(values, { currency = 'INR', categories = [] } = {}) {
  const errors = {};
  const title = values.title.trim().replace(/\s+/g, ' ');
  if (!title) errors.title = 'Give the expense a title';
  else if (title.length > TITLE_MAX) errors.title = `Keep the title under ${TITLE_MAX} characters`;
  if (values.description.length > NOTES_MAX) errors.description = `Notes can be at most ${NOTES_MAX} characters`;

  const amount = parseAmount(values.amount, { currency });
  if (amount.error) errors.amount = amount.error;

  if (!values.categoryId || (categories.length && !categories.some((c) => c.id === values.categoryId))) {
    errors.categoryId = 'Choose a category';
  }
  if (!values.date) errors.date = 'Choose the date of the expense';
  if (values.time && !/^\d{2}:\d{2}$/.test(values.time)) errors.time = 'Use a time like 19:30';

  let payers = [];
  if (!values.payerIds.length) {
    errors.payers = 'Choose who paid';
  } else if (!amount.error) {
    const allocation = payerAllocation(values, currency);
    if (allocation.single) {
      payers = [{ user_id: values.payerIds[0], amount_minor: amount.minor }];
    } else if (Object.values(allocation.errors).some((e) => e !== 'Enter an amount')) {
      errors.payers = 'Enter a valid amount for each payer';
      errors.payerAmounts = allocation.errors;
    } else if (allocation.remainingMinor === 0 && Object.keys(allocation.errors).length) {
      errors.payers = 'Enter how much each person paid, or unselect them';
      errors.payerAmounts = allocation.errors;
    } else if (allocation.remainingMinor !== 0) {
      // Empty boxes count as zero here: saying what's left to assign helps more.
      const gap = allocation.remainingMinor;
      errors.payers =
        gap > 0
          ? `${formatMinor(gap, currency)} still to assign — contributions must add up to ${formatMinor(amount.minor, currency)}`
          : `${formatMinor(-gap, currency)} too much — contributions must add up to ${formatMinor(amount.minor, currency)}`;
    } else {
      payers = values.payerIds.map((id) => ({
        user_id: id,
        amount_minor: parseAmount(values.payerAmounts[id], { currency }).minor,
      }));
    }
  }

  let participants = [];
  if (!values.participantIds.length) {
    errors.participants = 'Choose at least one person who shared this expense';
  } else if (values.splitType === 'equal') {
    participants = values.participantIds.map((id) => ({ user_id: id }));
  } else {
    const split = splitAllocation(values, currency);
    if (Object.keys(split.errors).length) {
      errors.split = values.splitType === 'shares' ? 'Enter valid share values' : 'Fill in a value for every participant';
      errors.splitValues = split.errors;
    } else if (values.splitType === 'exact' && !amount.error && split.total !== split.target) {
      const gap = split.target - split.total;
      errors.split =
        gap > 0
          ? `${formatMinor(gap, currency)} remaining to allocate`
          : `${formatMinor(-gap, currency)} more than the expense total`;
    } else if (values.splitType === 'percentage' && split.total !== 10_000) {
      errors.split = `Your percentages must total 100% (currently ${formatPercent(split.total)})`;
    } else if (values.splitType === 'shares' && split.total <= 0) {
      errors.split = 'Enter valid share values — at least one person needs a share above zero';
    } else {
      participants = values.participantIds.map((id) => ({ user_id: id, split_value: split.parsed[id] }));
    }
  }

  if (Object.keys(errors).length) return { errors, payload: null };
  return {
    errors,
    payload: {
      title,
      description: values.description.trim() ? values.description : null,
      amount_minor: amount.minor,
      currency,
      category_id: values.categoryId,
      expense_date: values.date,
      expense_time: values.time || null,
      split_type: values.splitType,
      payers,
      participants,
    },
  };
}

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/** Payload fields that differ from the saved expense (for PATCH). */
export function diffPayload(payload, expense) {
  const changes = {};
  const plain = {
    title: expense.title,
    description: expense.description ?? null,
    category_id: expense.category.id,
    expense_date: expense.expense_date,
    expense_time: expense.expense_time ? expense.expense_time.slice(0, 5) : null,
    amount_minor: expense.amount_minor,
    split_type: expense.split_type,
  };
  Object.entries(plain).forEach(([key, old]) => {
    if (payload[key] !== old) changes[key] = payload[key];
  });
  const oldPayers = expense.payers.map((p) => `${p.user.id}:${p.amount_minor}`);
  const newPayers = payload.payers.map((p) => `${p.user_id}:${p.amount_minor}`);
  if (!sameSet(oldPayers, newPayers)) changes.payers = payload.payers;
  const oldParts = expense.participants.map((p) => `${p.user.id}:${p.split_value ?? ''}`);
  const newParts = payload.participants.map((p) => `${p.user_id}:${p.split_value ?? ''}`);
  if (!sameSet(oldParts, newParts)) changes.participants = payload.participants;
  // Payers/participants must be resent with an amount or split change so the
  // server validates them together.
  if ('amount_minor' in changes || 'split_type' in changes) {
    changes.payers = payload.payers;
    changes.participants = payload.participants;
  }
  return changes;
}

export const FINANCIAL_FIELDS = ['amount_minor', 'payers', 'participants', 'split_type'];
export const touchesMoney = (changes) => FINANCIAL_FIELDS.some((f) => f in changes);

/** Payers and participants as the split preview needs them, or null if not valid yet. */
export function previewInput(values, currency = 'INR') {
  const amount = parseAmount(values.amount, { currency });
  if (amount.error || !values.participantIds.length) return null;
  let payers = [];
  if (values.payerIds.length === 1) payers = [{ user_id: values.payerIds[0], amount_minor: amount.minor }];
  else if (values.payerIds.length > 1) {
    const allocation = payerAllocation(values, currency);
    if (allocation.remainingMinor === 0 && !Object.keys(allocation.errors).length) {
      payers = values.payerIds.map((id) => ({ user_id: id, amount_minor: parseAmount(values.payerAmounts[id], { currency }).minor }));
    }
  }
  const split = splitAllocation(values, currency);
  if (values.splitType !== 'equal' && Object.keys(split.errors).length) return null;
  return {
    amountMinor: amount.minor,
    splitType: values.splitType,
    payers,
    participants: values.participantIds.map((id) => ({ user_id: id, split_value: split.parsed[id] })),
  };
}
