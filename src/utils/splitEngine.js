/*
 * Live split PREVIEW for the expense form. It is an estimate for the user's
 * benefit only: the server calculates and stores the authoritative split, and
 * the details page always shows the server's result.
 *
 * It mirrors the backend engine (backend/app/services/splitting) exactly, so
 * the preview matches what will be saved:
 * - integer minor units only, with BigInt for every product and division;
 * - largest-remainder distribution: floor every exact share, then give the
 *   leftover minor units one by one to the largest fractional remainders,
 *   ties broken by user id (ascending string order, same as the server).
 */

const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Split `amountMinor` in proportion to `weights` ([[userId, weight], ...]).
 * @returns {Record<string, {share: number, adjustment: number}>}
 */
export function largestRemainder(amountMinor, weights) {
  const amount = BigInt(amountMinor);
  const total = weights.reduce((sum, [, w]) => sum + BigInt(w), 0n);
  if (amount < 0n || total <= 0n || weights.some(([, w]) => w < 0)) return null;
  const floors = {};
  const remainders = [];
  weights.forEach(([id, w]) => {
    const product = amount * BigInt(w);
    floors[id] = product / total;
    const remainder = product % total;
    if (remainder > 0n) remainders.push([remainder, id]);
  });
  let leftover = amount - Object.values(floors).reduce((s, v) => s + v, 0n);
  remainders.sort((a, b) => (a[0] === b[0] ? byId(a[1], b[1]) : a[0] > b[0] ? -1 : 1));
  const bonus = new Set();
  for (const [, id] of remainders) {
    if (leftover <= 0n) break;
    bonus.add(id);
    leftover -= 1n;
  }
  return Object.fromEntries(
    weights.map(([id]) => [id, { share: Number(floors[id] + (bonus.has(id) ? 1n : 0n)), adjustment: bonus.has(id) ? 1 : 0 }]),
  );
}

/**
 * Estimate shares and per-expense nets from a valid form state.
 * @param {{amountMinor:number, splitType:string, participants:{user_id:string, split_value?:number}[], payers:{user_id:string, amount_minor:number}[]}} input
 * @returns {{ rows: Record<string, {share:number, paid:number, net:number, adjustment:number, isParticipant:boolean}>, remainder:number } | null}
 */
export function estimateSplit({ amountMinor, splitType, participants, payers = [] }) {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0 || !participants.length) return null;
  const people = [...participants].sort((a, b) => byId(a.user_id, b.user_id));
  let shares;
  if (splitType === 'equal') {
    shares = largestRemainder(amountMinor, people.map((p) => [p.user_id, 1]));
  } else if (splitType === 'exact') {
    if (people.some((p) => !Number.isInteger(p.split_value))) return null;
    if (people.reduce((s, p) => s + p.split_value, 0) !== amountMinor) return null;
    shares = Object.fromEntries(people.map((p) => [p.user_id, { share: p.split_value, adjustment: 0 }]));
  } else {
    if (people.some((p) => !Number.isInteger(p.split_value))) return null;
    if (splitType === 'percentage' && people.reduce((s, p) => s + p.split_value, 0) !== 10_000) return null;
    shares = largestRemainder(amountMinor, people.map((p) => [p.user_id, p.split_value]));
  }
  if (!shares) return null;
  const paid = Object.fromEntries(payers.map((p) => [p.user_id, p.amount_minor]));
  const rows = {};
  new Set([...Object.keys(shares), ...Object.keys(paid)]).forEach((id) => {
    const share = shares[id]?.share ?? 0;
    const payment = paid[id] ?? 0;
    rows[id] = { share, paid: payment, net: payment - share, adjustment: shares[id]?.adjustment ?? 0, isParticipant: id in shares };
  });
  return { rows, remainder: Object.values(shares).reduce((s, r) => s + r.adjustment, 0) };
}
