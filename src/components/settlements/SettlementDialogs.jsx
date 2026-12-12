import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { ArrowLeft, Info, Send, ShieldAlert } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { TextField } from '../ui/TextField';
import { TextArea } from '../ui/TextArea';
import { Alert } from '../ui/Alert';
import { createSettlement } from '../../features/settlements/settlementsSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { formatMinor, minorToInput, parseAmount } from '../../utils/money';
import { PAYMENT_METHODS, methodLabel, outstandingBetween } from '../../utils/settlements';
import { newRequestId } from '../../utils/trips';

export const VERIFY_NOTE =
  'Tripzy records payments you report. It doesn’t move money and can’t check bank, UPI or cash transfers, so only record payments that really happened.';

const blank = (direction = 'paid') => ({ direction, personId: '', amount: '', method: 'upi', reference: '', note: '' });

/**
 * Record a payment. "I paid" reports it (pending until the receiver confirms);
 * "I received" records it as confirmed. Two steps: details, then review.
 * The amount limit shown is a hint from the server's balances; the server
 * checks it again.
 */
export function RecordPaymentDialog({ open, onClose, trip, balances, meId, prefill }) {
  const dispatch = useDispatch();
  const currency = balances?.currency ?? trip.currency;
  const [values, setValues] = useState(blank());
  const [errors, setErrors] = useState({});
  const [step, setStep] = useState('form');
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState(null);
  const key = useRef(null);

  useEffect(() => {
    if (!open) return;
    key.current = newRequestId(); // one key per dialog: a retried submit never records twice
    setStep('form');
    setErrors({});
    setServerError(null);
    if (prefill) {
      const youPay = prefill.payer.id === meId;
      setValues({
        ...blank(youPay ? 'paid' : 'received'),
        personId: youPay ? prefill.receiver.id : prefill.payer.id,
        amount: minorToInput(prefill.remaining_minor, currency),
      });
    } else {
      setValues(blank());
    }
  }, [open, prefill, meId, currency]);

  const members = balances?.members ?? [];
  const paid = values.direction === 'paid';
  const people = useMemo(
    () =>
      members
        .filter((m) => m.user.id !== meId)
        // Reporting a payment needs someone who can confirm it (an active admin or member).
        .filter((m) => !paid || (m.is_active_member && m.role !== 'viewer'))
        .sort((a, b) => (paid ? b.adjusted_minor - a.adjusted_minor : a.adjusted_minor - b.adjusted_minor)),
    [members, meId, paid],
  );
  const person = members.find((m) => m.user.id === values.personId);
  const limit = person ? (paid ? outstandingBetween(balances, meId, person.user.id) : outstandingBetween(balances, person.user.id, meId)) : null;
  const set = (field) => (event) => {
    setValues((v) => ({ ...v, [field]: event.target.value, ...(field === 'direction' ? { personId: '' } : {}) }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const validate = () => {
    const next = {};
    if (!values.personId) next.personId = paid ? 'Choose who you paid' : 'Choose who paid you';
    const amount = parseAmount(values.amount, { currency });
    if (amount.error) next.amount = amount.error;
    else if (limit !== null && amount.minor > limit) {
      next.amount = limit > 0 ? `The most you can record here is ${formatMinor(limit, currency)}` : 'Nothing is outstanding between you two right now';
    }
    if (values.reference.trim().length > 100) next.reference = 'Use at most 100 characters';
    if (values.note.trim().length > 500) next.note = 'Use at most 500 characters';
    setErrors(next);
    return Object.keys(next).length ? null : amount.minor;
  };

  const review = (event) => {
    event.preventDefault();
    if (validate() !== null) setStep('review');
  };

  const submit = async () => {
    const amountMinor = validate();
    if (amountMinor === null) {
      setStep('form');
      return;
    }
    setSaving(true);
    setServerError(null);
    const payload = {
      payer_id: paid ? meId : values.personId,
      receiver_id: paid ? values.personId : meId,
      amount_minor: amountMinor,
      payment_method: values.method,
      reference: values.reference.trim() || null,
      note: values.note.trim() || null,
    };
    const result = await dispatch(createSettlement({ tripId: trip.id, payload, idempotencyKey: key.current }));
    setSaving(false);
    if (createSettlement.fulfilled.match(result)) {
      dispatch(
        toast.success(
          paid ? `${person.user.full_name} will be asked to confirm it.` : 'It now counts towards both balances.',
          paid ? 'Payment reported' : 'Payment recorded',
        ),
      );
      onClose();
      return;
    }
    const error = result.payload ?? { message: 'The payment could not be saved.' };
    const fields = error.fieldErrors ?? {};
    setErrors({
      personId: fields.receiver_id ?? fields.payer_id,
      amount: fields.amount_minor,
      reference: fields.reference,
      note: fields.note,
    });
    setServerError(error.message);
    setStep('form');
    key.current = newRequestId(); // the server refused it: a corrected submit is a new request
  };

  const close = () => !saving && onClose();
  const amountPreview = parseAmount(values.amount, { currency });
  const name = person?.user.full_name ?? '';

  return (
    <Dialog
      open={open}
      onClose={close}
      title={step === 'review' ? 'Check the payment' : 'Record a payment'}
      description={step === 'review' ? 'Nothing is saved until you confirm.' : 'For money you’ve already paid or received outside Tripzy.'}
      footer={
        step === 'review' ? (
          <>
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setStep('form')} disabled={saving}>
              Back
            </Button>
            <Button icon={Send} loading={saving} loadingText="Saving…" onClick={submit}>
              {paid ? 'Report payment' : 'Record payment'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" form="record-payment-form">
              Review
            </Button>
          </>
        )
      }
    >
      {serverError && (
        <Alert variant="error" title="Not saved" className="mb-4">
          <p>{serverError}</p>
        </Alert>
      )}
      {step === 'review' ? (
        <div className="space-y-4">
          <dl className="space-y-2 rounded-2xl bg-brand-50/70 p-4 text-sm ring-1 ring-brand-100">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-soft">{paid ? 'You paid' : 'You received from'}</dt>
              <dd className="text-right font-semibold text-ink [overflow-wrap:anywhere]">{name}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-soft">Amount</dt>
              <dd className="font-extrabold tabular-nums text-ink">{formatMinor(amountPreview.minor, currency)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-soft">Method</dt>
              <dd className="font-semibold text-ink">{methodLabel(values.method)}</dd>
            </div>
            {values.reference.trim() && (
              <div className="flex justify-between gap-3">
                <dt className="text-ink-soft">Reference</dt>
                <dd className="text-right font-semibold text-ink [overflow-wrap:anywhere]">{values.reference.trim()}</dd>
              </div>
            )}
          </dl>
          <p className="text-sm text-ink">
            {paid
              ? `${name} will be asked to confirm they received it. Balances change only after they confirm.`
              : `This counts as confirmed straight away, because you're the one who received it. ${name} will be notified.`}
          </p>
          <p className="flex items-start gap-2 text-xs text-ink-soft">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" /> {VERIFY_NOTE}
          </p>
        </div>
      ) : (
        <form id="record-payment-form" className="space-y-4" onSubmit={review} noValidate>
          <div role="radiogroup" aria-label="Direction" className="grid grid-cols-2 gap-1 rounded-full bg-brand-50 p-1 ring-1 ring-brand-100">
            {[
              ['paid', 'I paid someone'],
              ['received', 'I received money'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={values.direction === value}
                onClick={() => set('direction')({ target: { value } })}
                className={`rounded-full px-3 py-2 text-sm font-semibold transition ${
                  values.direction === value ? 'bg-white text-brand-700 shadow-soft' : 'text-ink-soft hover:text-brand-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <Select
            label={paid ? 'Who did you pay?' : 'Who paid you?'}
            value={values.personId}
            onChange={set('personId')}
            error={errors.personId}
            data-autofocus
            options={[
              { value: '', label: people.length ? 'Choose a person' : 'No one available' },
              ...people.map((m) => ({
                value: m.user.id,
                label: `${m.user.full_name}${m.is_active_member ? '' : ' (left)'} · ${
                  m.status === 'settled' ? 'settled' : m.status === 'owes' ? `owes ${formatMinor(-m.adjusted_minor, currency)}` : `gets back ${formatMinor(m.adjusted_minor, currency)}`
                }`,
              })),
            ]}
          />
          <TextField
            label={`Amount (${currency})`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={values.amount}
            onChange={set('amount')}
            error={errors.amount}
            hint={limit !== null ? (limit > 0 ? `Up to ${formatMinor(limit, currency)} is outstanding between you two.` : 'Nothing is outstanding between you two right now.') : undefined}
          />
          <Select label="Payment method" value={values.method} onChange={set('method')} options={PAYMENT_METHODS} />
          <TextField
            label="Reference (optional)"
            placeholder="UPI or bank transaction ID"
            maxLength={100}
            value={values.reference}
            onChange={set('reference')}
            error={errors.reference}
          />
          <TextArea label="Note (optional)" rows={2} maxLength={500} value={values.note} onChange={set('note')} error={errors.note} />
          <p className="flex items-start gap-2 text-xs text-ink-soft">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {VERIFY_NOTE}
          </p>
        </form>
      )}
    </Dialog>
  );
}

const REASON_COPY = {
  confirm: {
    title: 'Confirm you received this payment?',
    button: 'Yes, I received it',
    busy: 'Confirming…',
    tone: 'primary',
  },
  reject: {
    title: 'Reject this payment?',
    button: 'Reject payment',
    busy: 'Rejecting…',
    label: 'Why are you rejecting it?',
    placeholder: 'For example: I haven’t received it yet',
    required: true,
    tone: 'danger',
  },
  cancel: {
    title: 'Cancel this reported payment?',
    button: 'Cancel payment',
    busy: 'Cancelling…',
    label: 'Reason (optional)',
    placeholder: 'For example: wrong amount',
    required: false,
    tone: 'danger',
  },
  reverse: {
    title: 'Reverse this confirmed payment?',
    button: 'Reverse payment',
    busy: 'Reversing…',
    label: 'Why are you reversing it?',
    placeholder: 'For example: it was recorded twice',
    required: true,
    tone: 'danger',
  },
};

/** Confirm / reject / cancel / reverse, with a reason where one is needed. */
export function SettlementActionDialog({ action, settlement, meId, busy, error, onSubmit, onClose }) {
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState(null);
  useEffect(() => {
    setReason('');
    setFieldError(null);
  }, [action, settlement?.id]);
  if (!action || !settlement) return null;
  const copy = REASON_COPY[action];
  const amount = formatMinor(settlement.amount_minor, settlement.currency);
  const payer = settlement.payer.id === meId ? 'you' : settlement.payer.full_name;
  const receiver = settlement.receiver.id === meId ? 'you' : settlement.receiver.full_name;
  const description = {
    confirm: `${settlement.payer.full_name} says they paid you ${amount} by ${methodLabel(settlement.payment_method)}. Confirm only if the money has reached you: it then counts towards both balances.`,
    reject: `The payment of ${amount} from ${payer} stays in the history as rejected and doesn't change any balance.`,
    cancel: `The payment of ${amount} from ${payer} to ${receiver} stays in the history as cancelled and doesn't change any balance.`,
    reverse: `The payment of ${amount} from ${payer} will no longer count towards the balances. It stays in the history as reversed.`,
  }[action];
  const submit = (event) => {
    event.preventDefault();
    const text = reason.trim();
    if (copy.required && text.length < 3) {
      setFieldError('Give a reason (at least 3 characters)');
      return;
    }
    onSubmit(text || null);
  };
  const close = () => !busy && onClose();
  return (
    <Dialog
      open
      onClose={close}
      title={copy.title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            Go back
          </Button>
          <Button
            type="submit"
            form="settlement-action-form"
            variant={copy.tone === 'danger' ? 'dangerSolid' : 'primary'}
            loading={busy}
            loadingText={copy.busy}
          >
            {copy.button}
          </Button>
        </>
      }
    >
      <form id="settlement-action-form" onSubmit={submit} noValidate className="space-y-3">
        {error && (
          <Alert variant="error" title="That didn't work">
            <p>{error}</p>
          </Alert>
        )}
        {copy.label && (
          <TextArea
            label={copy.label}
            rows={2}
            maxLength={300}
            placeholder={copy.placeholder}
            value={reason}
            data-autofocus
            onChange={(e) => {
              setReason(e.target.value);
              setFieldError(null);
            }}
            error={fieldError}
          />
        )}
        {action === 'confirm' && <p className="text-xs text-ink-soft">{VERIFY_NOTE}</p>}
      </form>
    </Dialog>
  );
}
