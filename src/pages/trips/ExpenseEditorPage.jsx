import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate, useOutletContext, useParams } from 'react-router';
import { Lock, RefreshCw, Save, SearchX } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button, ButtonLink } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { TripTabSkeleton } from '../../components/skeletons';
import { TextArea } from '../../components/ui/TextArea';
import { TextField } from '../../components/ui/TextField';
import { BackLink } from '../../components/trips/TripsHeader';
import {
  CategoryPicker,
  FormSection,
  MoneyInput,
  ParticipantsPicker,
  PayersEditor,
  SplitEditor,
} from '../../components/expenses/ExpenseFormSections';
import {
  createExpense,
  fetchExpense,
  fetchExpenseCategories,
  selectExpenseById,
  selectExpenseCategories,
  selectExpenseDetail,
  updateExpense,
} from '../../features/expenses/expensesSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useTripMembers } from '../../hooks/useTripMembers';
import {
  NOTES_MAX,
  TITLE_MAX,
  buildExpensePayload,
  diffPayload,
  emptyExpenseForm,
  formFromExpense,
  touchesMoney,
} from '../../utils/expenseForm';
import { SPLIT_TYPES, canAddExpense, formatExpenseDate } from '../../utils/expenses';
import { formatMinor, parseAmount } from '../../utils/money';
import { newRequestId, todayISO } from '../../utils/trips';

// Server field -> form field / section.
const SERVER_FIELDS = {
  title: 'title',
  description: 'description',
  amount_minor: 'amount',
  currency: 'amount',
  category_id: 'categoryId',
  expense_date: 'date',
  expense_time: 'time',
  payers: 'payers',
  participants: 'participants',
};
const SECTION_FOR = {
  title: 'expense-info',
  description: 'expense-info',
  amount: 'expense-amount',
  categoryId: 'expense-amount',
  date: 'expense-amount',
  time: 'expense-amount',
  payers: 'expense-payers',
  participants: 'expense-participants',
  split: 'expense-split',
};
const CHANGE_LABELS = {
  title: 'Title',
  description: 'Notes',
  amount_minor: 'Amount',
  category_id: 'Category',
  expense_date: 'Date',
  expense_time: 'Time',
  split_type: 'Split method',
  payers: 'Who paid',
  participants: 'Participants',
};

function ReviewRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-semibold text-ink [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

export default function ExpenseEditorPage() {
  const { trip } = useOutletContext();
  const { expenseId } = useParams();
  const { pathname } = useLocation();
  const editing = Boolean(expenseId);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currency = trip.currency;
  const listPath = `/trips/${trip.id}/expenses`;

  const categories = useSelector(selectExpenseCategories);
  const expense = useSelector(selectExpenseById(expenseId));
  const detail = useSelector(selectExpenseDetail(expenseId));
  const { users: members, status: membersStatus, error: membersError, retry: retryMembers } = useTripMembers(trip.id);

  const [values, setValues] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [pending, setPending] = useState(null); // changes awaiting confirmation
  const idempotencyKey = useRef(newRequestId());
  const here = useRef(true); // still on this page when the reply comes?
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  useDocumentTitle(editing ? `Edit expense · ${trip.name}` : `Add expense · ${trip.name}`);

  useEffect(() => {
    dispatch(fetchExpenseCategories({ tripId: trip.id }));
  }, [dispatch, trip.id]);
  useEffect(() => {
    if (editing) dispatch(fetchExpense({ tripId: trip.id, id: expenseId }));
  }, [dispatch, editing, trip.id, expenseId]);

  // Initialise the form once its data is available.
  useEffect(() => {
    if (values) return;
    if (editing && expense && detail.status === 'succeeded') setValues(formFromExpense(expense));
    if (!editing && membersStatus === 'succeeded') {
      const me = members.find((m) => m.is_me)?.id;
      setValues(emptyExpenseForm({ today: todayISO(), me, memberIds: members.map((m) => m.id) }));
    }
  }, [values, editing, expense, detail.status, membersStatus, members]);

  // Everyone who can be picked: active members, plus (when editing) people
  // already on this expense who have since left the trip.
  const people = useMemo(() => {
    const list = members.map((m) => ({ ...m, former: false }));
    if (editing && expense) {
      const known = new Set(list.map((p) => p.id));
      [...expense.payers, ...expense.participants].forEach(({ user, is_active_member: active }) => {
        if (!active && !known.has(user.id)) {
          known.add(user.id);
          list.push({ ...user, former: true });
        }
      });
    }
    return list;
  }, [members, editing, expense]);

  const result = useMemo(
    () => (values ? buildExpensePayload(values, { currency, categories: categories.items }) : { errors: {}, payload: null }),
    [values, currency, categories.items],
  );
  const errors = submitted ? { ...result.errors, ...serverErrors } : serverErrors;

  const set = (field) => (value) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (serverErrors[field]) setServerErrors(({ [field]: _omit, ...rest }) => rest);
  };

  // --- Guards ------------------------------------------------------------------------------

  if (!editing && !canAddExpense(trip)) {
    return (
      <div className="mx-auto max-w-xl py-6">
        <EmptyState icon={Lock} title="You can’t add expenses here" description={trip.status === 'archived' ? 'This trip is archived and read-only.' : 'Viewers can see expenses but not add them.'}>
          <ButtonLink to={listPath}>Back to expenses</ButtonLink>
        </EmptyState>
      </div>
    );
  }
  if (editing && ((detail.status === 'failed' && detail.error?.status === 404) || detail.status === 'deleted')) {
    return (
      <div className="mx-auto max-w-xl py-6">
        <EmptyState icon={SearchX} title="Expense not found" description="It may have been deleted.">
          <ButtonLink to={listPath}>Back to expenses</ButtonLink>
        </EmptyState>
      </div>
    );
  }
  if (editing && expense && !expense.can_edit) {
    return (
      <div className="mx-auto max-w-xl py-6">
        <EmptyState icon={Lock} title="You can’t edit this expense" description="Only trip admins and the person who added an expense can change it.">
          <ButtonLink to={`${listPath}/${expense.id}`}>View expense</ButtonLink>
        </EmptyState>
      </div>
    );
  }
  const loadError = (editing && detail.status === 'failed' && detail.error) || (membersStatus === 'failed' && membersError) || categories.error;
  if (loadError) {
    return (
      <Alert variant="error" title="We couldn't load the form">
        <p>{loadError.message}</p>
        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          className="mt-3"
          onClick={() => {
            retryMembers();
            dispatch(fetchExpenseCategories({ tripId: trip.id }));
            if (editing) dispatch(fetchExpense({ tripId: trip.id, id: expenseId }));
          }}
        >
          Try again
        </Button>
      </Alert>
    );
  }
  if (!values || categories.status !== 'succeeded' || membersStatus !== 'succeeded') {
    return <TripTabSkeleton pathname={pathname} label="Loading form" />;
  }

  // --- Saving ----------------------------------------------------------------------------------

  const applyServerError = (payload) => {
    if (payload?.code === 'expense_modified') {
      setConflict(true);
      return;
    }
    const mapped = {};
    Object.entries(payload?.fieldErrors ?? {}).forEach(([field, message]) => {
      const key = SERVER_FIELDS[field];
      if (key === 'participants' && values.splitType !== 'equal' && payload.code === 'invalid_split') mapped.split = message;
      else if (key) mapped[key] = message;
    });
    setServerErrors(mapped);
    const first = Object.keys(mapped)[0];
    if (first) document.getElementById(SECTION_FOR[first])?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    dispatch(toast.error(payload?.message ?? 'The expense could not be saved.', 'Not saved'));
  };

  const save = async (changes) => {
    setBusy(true);
    const action = editing
      ? await dispatch(updateExpense({ tripId: trip.id, id: expense.id, changes: { version: expense.version, ...changes } }))
      : await dispatch(createExpense({ tripId: trip.id, payload: changes, idempotencyKey: idempotencyKey.current }));
    setBusy(false);
    setPending(null);
    const thunk = editing ? updateExpense : createExpense;
    if (thunk.fulfilled.match(action)) {
      dispatch(toast.success(editing ? 'Your changes were saved.' : `“${action.payload.title}” was added.`, editing ? 'Expense updated' : 'Expense added'));
      if (here.current) navigate(`${listPath}/${action.payload.id}`, { replace: true });
    } else {
      applyServerError(action.payload);
    }
  };

  const onSubmit = (event) => {
    event.preventDefault();
    if (busy) return; // no double submission
    setSubmitted(true);
    setServerErrors({});
    if (!result.payload) {
      const first = Object.keys(result.errors)[0];
      document.getElementById(SECTION_FOR[first] ?? 'expense-info')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (!editing) {
      save(result.payload);
      return;
    }
    const changes = diffPayload(result.payload, expense);
    if (!Object.keys(changes).length) {
      dispatch(toast.info('Nothing changed.'));
      navigate(`${listPath}/${expense.id}`);
      return;
    }
    if (touchesMoney(changes)) setPending(changes);
    else save(changes);
  };

  const reloadLatest = async () => {
    setConflict(false);
    const action = await dispatch(fetchExpense({ tripId: trip.id, id: expense.id }));
    if (fetchExpense.fulfilled.match(action)) {
      setValues(formFromExpense(action.payload));
      setSubmitted(false);
      setServerErrors({});
    }
  };

  const amount = parseAmount(values.amount, { currency });
  const category = categories.items.find((c) => c.id === values.categoryId);
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  const errorList = Object.entries(errors).filter(([, message]) => typeof message === 'string');

  return (
    <div className="mx-auto max-w-3xl animate-fade-up">
      <BackLink to={editing ? `${listPath}/${expense.id}` : listPath}>{editing ? 'Back to expense' : 'Back to expenses'}</BackLink>
      <h2 className="mb-1 text-2xl font-extrabold tracking-tight text-ink">{editing ? 'Edit expense' : 'Add an expense'}</h2>
      <p className="mb-6 text-sm text-ink-soft">
        {editing
          ? `Last changed ${expense.updated_by ? `by ${expense.updated_by.full_name}` : `by ${expense.created_by.full_name}`}.`
          : 'Record what was spent, who paid and who it was for.'}
      </p>

      {conflict && (
        <Alert variant="warning" title="Someone else changed this expense" className="mb-5">
          <p>Your edits weren’t saved, so nothing was overwritten. Load the latest version, then make your changes again.</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={reloadLatest}>
            Load latest version
          </Button>
        </Alert>
      )}

      <form noValidate onSubmit={onSubmit} className="space-y-5" aria-busy={busy || undefined}>
        <FormSection step={1} id="expense-info" title="Expense information" invalid={Boolean(errors.title || errors.description)}>
          <div className="space-y-4">
            <TextField
              label="Title"
              placeholder="e.g. Dinner at Fisherman’s Wharf"
              value={values.title}
              maxLength={TITLE_MAX + 20}
              onChange={(e) => set('title')(e.target.value)}
              error={errors.title}
              autoFocus={!editing}
            />
            <TextArea
              label="Notes (optional)"
              placeholder="Anything worth remembering about this expense"
              rows={3}
              maxLength={NOTES_MAX}
              value={values.description}
              onChange={(e) => set('description')(e.target.value)}
              error={errors.description}
            />
          </div>
        </FormSection>

        <FormSection step={2} id="expense-amount" title="Amount and category" invalid={Boolean(errors.amount || errors.categoryId || errors.date || errors.time)}>
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
              <MoneyInput
                label={`Amount (${currency})`}
                placeholder="0.00"
                value={values.amount}
                onChange={set('amount')}
                error={errors.amount}
                hint="Up to 2 decimal places"
              />
              <TextField label="Date" type="date" value={values.date} onChange={(e) => set('date')(e.target.value)} error={errors.date} />
              <TextField label="Time (optional)" type="time" value={values.time} onChange={(e) => set('time')(e.target.value)} error={errors.time} />
            </div>
            <CategoryPicker categories={categories.items} value={values.categoryId} onChange={set('categoryId')} error={errors.categoryId} />
          </div>
        </FormSection>

        <FormSection step={3} id="expense-payers" title="Paid by" description="Who actually paid? Select several people if the bill was shared at the till." invalid={Boolean(errors.payers)}>
          <PayersEditor people={people} values={values} setValues={setValues} currency={currency} showErrors={submitted} error={errors.payers} />
        </FormSection>

        <FormSection step={4} id="expense-participants" title="Participants" description="Who was this expense for? Only they will share it." invalid={Boolean(errors.participants)}>
          <ParticipantsPicker people={people} values={values} setValues={setValues} showErrors={submitted || Boolean(serverErrors.participants)} error={errors.participants} />
        </FormSection>

        <FormSection step={5} id="expense-split" title="Split" invalid={Boolean(errors.split)}>
          <SplitEditor people={people} values={values} setValues={setValues} currency={currency} showErrors={submitted || Boolean(serverErrors.split)} error={errors.split} />
        </FormSection>

        <FormSection step={6} id="expense-review" title="Review and save">
          <dl className="divide-y divide-brand-100">
            <ReviewRow label="Expense">{values.title.trim() || '—'}</ReviewRow>
            <ReviewRow label="Amount">{amount.minor ? formatMinor(amount.minor, currency) : '—'}</ReviewRow>
            <ReviewRow label="Category">{category?.name ?? '—'}</ReviewRow>
            <ReviewRow label="Date">{values.date ? formatExpenseDate(values.date, values.time || null) : '—'}</ReviewRow>
            <ReviewRow label="Paid by">{values.payerIds.map((id) => byId[id]?.full_name ?? 'Former member').join(', ') || '—'}</ReviewRow>
            <ReviewRow label="Shared by">
              {values.participantIds.length} {values.participantIds.length === 1 ? 'person' : 'people'} · {SPLIT_TYPES[values.splitType].short}
            </ReviewRow>
          </dl>
          {errorList.length > 0 && (
            <Alert variant="error" title="Please fix the following" className="mt-4">
              <ul className="list-disc pl-4">
                {errorList.map(([field, message]) => (
                  <li key={field}>{message}</li>
                ))}
              </ul>
            </Alert>
          )}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <ButtonLink to={editing ? `${listPath}/${expense.id}` : listPath} variant="secondary">
              Cancel
            </ButtonLink>
            <Button type="submit" icon={Save} loading={busy} loadingText="Saving…" disabled={conflict}>
              {editing ? 'Save changes' : 'Save expense'}
            </Button>
          </div>
        </FormSection>
      </form>

      <ConfirmDialog
        open={Boolean(pending)}
        tone="primary"
        title="Update financial details?"
        description="You're changing how much was spent or how it's shared. The previous values stay in the expense's history."
        confirmLabel="Yes, update"
        busyLabel="Saving…"
        icon={Save}
        busy={busy}
        onConfirm={() => save(pending)}
        onClose={() => setPending(null)}
      >
        <ul className="space-y-1 rounded-2xl bg-brand-50/60 p-3 text-sm ring-1 ring-brand-100">
          {Object.keys(pending ?? {}).map((key) => (
            <li key={key} className="flex justify-between gap-3">
              <span className="text-ink-soft">{CHANGE_LABELS[key] ?? key}</span>
              <span className="font-semibold text-ink">
                {key === 'amount_minor' ? `${formatMinor(expense?.amount_minor, currency)} → ${formatMinor(pending[key], currency)}` : 'changed'}
              </span>
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    </div>
  );
}
