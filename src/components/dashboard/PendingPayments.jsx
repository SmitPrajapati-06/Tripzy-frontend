import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Check, HandCoins, Hourglass } from 'lucide-react';
import { Button, ButtonLink } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { UserAvatar } from '../avatar/UserAvatar';
import { SettlementActionDialog } from '../settlements/SettlementDialogs';
import { confirmSettlement } from '../../features/settlements/settlementsSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { selectCurrentUser } from '../../features/user/userSlice';
import { timeAgo } from '../../utils/format';
import { formatMinor } from '../../utils/money';
import { methodLabel } from '../../utils/settlements';

function Row({ payment: p, children, text }) {
  return (
    <li className="flex flex-col gap-3 rounded-2xl bg-surface p-3 ring-1 ring-brand-100 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <UserAvatar avatarId={p.other.avatar_id} name={p.other.full_name} size="sm" ring={false} />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{text}</p>
          <p className="truncate text-xs text-ink-soft">
            {p.trip.name} · {methodLabel(p.payment_method)} · {timeAgo(p.created_at)}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
    </li>
  );
}

export function PendingPayments({ actions }) {
  const dispatch = useDispatch();
  const me = useSelector(selectCurrentUser);
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const toConfirm = actions?.confirm_payments ?? [];
  const awaiting = actions?.awaiting_response ?? [];

  const confirm = async () => {
    setBusy(true);
    setError(null);
    const result = await dispatch(confirmSettlement({ tripId: confirming.trip.id, id: confirming.id }));
    setBusy(false);
    if (confirmSettlement.fulfilled.match(result)) {
      setConfirming(null);
      dispatch(toast.success('Both balances now include this payment.', 'Payment confirmed'));
    } else {
      setError(result.payload?.message ?? 'Something went wrong.');
    }
  };

  // The dialog stays even if a refresh empties the list underneath it.
  if (!toConfirm.length && !awaiting.length && !confirming) return null;
  return (
    <Card aria-label="Pending payments">
      <CardHeader icon={HandCoins} title="Pending payments" description="Payments only count once the receiver confirms them." />
      {toConfirm.length > 0 && (
        <>
          <h3 className="mb-2 text-sm font-bold text-ink">Waiting for you</h3>
          <ul className="space-y-2">
            {toConfirm.map((p) => {
              const amount = formatMinor(p.amount_minor, p.currency);
              return (
                <Row key={p.id} payment={p} text={`${p.other.full_name} says they paid you ${amount}`}>
                  <ButtonLink to={p.url} variant="secondary" size="sm" aria-label={`Review payment of ${amount} from ${p.other.full_name}`}>
                    Review
                  </ButtonLink>
                  <Button
                    size="sm"
                    icon={Check}
                    onClick={() => {
                      setError(null);
                      setConfirming(p);
                    }}
                    aria-label={`Confirm payment of ${amount} from ${p.other.full_name}`}
                  >
                    Confirm
                  </Button>
                </Row>
              );
            })}
          </ul>
        </>
      )}
      {awaiting.length > 0 && (
        <>
          <h3 className="mb-2 mt-4 flex items-center gap-1.5 text-sm font-bold text-ink">
            <Hourglass className="size-4 text-amber-600" aria-hidden="true" /> Waiting for others
          </h3>
          <ul className="space-y-2">
            {awaiting.map((p) => (
              <Row key={p.id} payment={p} text={`You told ${p.other.full_name} you paid ${formatMinor(p.amount_minor, p.currency)}`}>
                <ButtonLink to={p.url} variant="secondary" size="sm" aria-label={`View payment to ${p.other.full_name}`}>
                  View
                </ButtonLink>
              </Row>
            ))}
          </ul>
        </>
      )}
      <SettlementActionDialog
        action={confirming ? 'confirm' : null}
        settlement={confirming && { ...confirming, payer: confirming.other, receiver: me }}
        meId={me?.id}
        busy={busy}
        error={error}
        onSubmit={confirm}
        onClose={() => setConfirming(null)}
      />
    </Card>
  );
}
