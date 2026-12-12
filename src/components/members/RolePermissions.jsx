import { useEffect, useState } from 'react';
import { Check, Minus, RefreshCw, ShieldCheck } from 'lucide-react';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { CardHeader } from '../ui/Card';
import { Shimmer, SkeletonGroup } from '../ui/Skeleton';
import { memberService } from '../../services/memberService';
import { ROLES } from '../../utils/members';
import { getErrorMessage } from '../../utils/apiErrors';

// Wording and order only. Who may do what comes from the API.
const LABELS = {
  'trip:view': 'See the trip',
  'member:view': 'See the members',
  'expense:view': 'See expenses and splits',
  'balance:view': 'See balances and payments',
  'report:view': 'See and export reports',
  'activity:view': 'See the activity history',
  'expense:add': 'Add expenses',
  'expense:manage_own': 'Edit and delete their own expenses',
  'settlement:participate': 'Report payments, and confirm the ones they receive',
  'expense:manage_all': "Edit and delete everyone's expenses",
  'settlement:manage': "Cancel anyone's pending payment",
  'trip:manage_settings': 'Change trip settings, status and archive',
  'member:invite': 'Invite people',
  'trip:manage_members': 'Change roles, remove members, manage invitations',
  'trip:promote_admins': 'Make someone an admin',
  'trip:delete': 'Delete the trip (only the admin who created it)',
};

/** What admins, members and viewers may do in a trip. */
export function RolePermissions({ myRole }) {
  const [roles, setRoles] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setError(null);
    memberService.roles().then(
      (data) => current && setRoles(data),
      (reason) => current && setError(getErrorMessage(reason)),
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  const granted = new Set(roles?.flatMap((r) => r.permissions));
  const rows = [...Object.keys(LABELS).filter((p) => granted.has(p)), ...[...granted].filter((p) => !LABELS[p])];

  return (
    <>
      <CardHeader
        icon={ShieldCheck}
        title="Who can do what"
        description={ROLES[myRole] ? `You're ${myRole === 'admin' ? 'an' : 'a'} ${ROLES[myRole].label.toLowerCase()} of this trip.` : undefined}
      />
      {error && (
        <Alert variant="error" title="We couldn't load the permissions">
          <p>{error}</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        </Alert>
      )}
      {!error && !roles && (
        <SkeletonGroup label="Loading permissions" className="space-y-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Shimmer key={i} className="h-7 rounded-xl" />
          ))}
        </SkeletonGroup>
      )}
      {!error && roles && (
        <table className="w-full table-fixed text-sm">
          <caption className="sr-only">Permissions of each role</caption>
          <thead>
            <tr className="border-b border-brand-100">
              <th scope="col" className="py-2 text-left font-semibold text-ink-soft">
                Permission
              </th>
              {roles.map(({ role }) => (
                <th key={role} scope="col" className="w-14 py-2 text-center text-xs font-bold sm:w-24 sm:text-sm">
                  {ROLES[role]?.label ?? role}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((permission) => (
              <tr key={permission} className="border-b border-brand-50 last:border-0">
                <th scope="row" className="py-2.5 pr-2 text-left font-medium text-ink [overflow-wrap:anywhere]">
                  {LABELS[permission] ?? permission}
                </th>
                {roles.map(({ role, permissions }) => {
                  const yes = permissions.includes(permission);
                  const Icon = yes ? Check : Minus;
                  return (
                    <td key={role} className="py-2.5 text-center">
                      <Icon className={`mx-auto size-5 ${yes ? 'text-emerald-600' : 'text-slate-400'}`} aria-hidden="true" />
                      <span className="sr-only">{yes ? 'Yes' : 'No'}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
