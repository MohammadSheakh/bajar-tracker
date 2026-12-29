'use client';

import { useState } from 'react';
import { Check, Clock, Trash2, UserPlus, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { api, isOfflineOrServerDown } from '@/lib/api';
import type { FamilyMember, FamilyOverview, InviteEmailResult } from '@/lib/types';

function parseEmailTokens(raw: string): { valid: string[]; invalid: string[] } {
  const tokens = Array.from(
    new Set(
      raw
        .split(/[\s,;]+/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  );
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const t of tokens) {
    if (emailRe.test(t)) valid.push(t);
    else invalid.push(t);
  }
  return { valid, invalid };
}

function resultBadgeStyle(status: InviteEmailResult['status']): string {
  switch (status) {
    case 'invited':
    case 'accepted_mutual':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'not_found':
    case 'self':
      return 'border-rose-200 bg-rose-50 text-rose-800';
    default:
      return 'border-hairline bg-surface text-ink-secondary';
  }
}

function resultStatusLabel(status: InviteEmailResult['status']): string {
  switch (status) {
    case 'invited':
      return 'Invited';
    case 'accepted_mutual':
      return 'Connected';
    case 'already_connected':
      return 'Already connected';
    case 'already_invited':
      return 'Pending';
    case 'not_found':
      return 'Not registered';
    case 'self':
      return 'Your email';
  }
}

export function FamilySettingsSection({
  overview,
  isOffline,
  busy: externalBusy,
  onOverviewChange,
  onMembershipChanged,
  onRequestRemoveMember,
  onSessionError,
}: {
  overview: FamilyOverview;
  isOffline: boolean;
  busy?: boolean;
  onOverviewChange: (next: FamilyOverview) => void;
  onMembershipChanged: () => Promise<void> | void;
  onRequestRemoveMember: (member: FamilyMember) => void;
  onSessionError: (err: unknown) => boolean;
}) {
  const [emailsInput, setEmailsInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<InviteEmailResult[]>([]);

  const disabled = Boolean(submitting || externalBusy || isOffline);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const { valid, invalid } = parseEmailTokens(emailsInput);
    if (invalid.length > 0) {
      setError(`Invalid email format: ${invalid.join(', ')}`);
      return;
    }
    if (valid.length === 0) {
      setError('Enter one or more email addresses separated by commas or new lines.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await api.inviteFamily(valid);
      onOverviewChange(res.overview);
      setResults(res.results);
      if (res.results.some((r) => r.status === 'accepted_mutual')) {
        await onMembershipChanged();
      }
      if (res.results.every((r) => r.status === 'invited' || r.status === 'accepted_mutual')) {
        setEmailsInput('');
      }
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setError('Server unreachable. Reconnect to send family invitations.');
      } else if (!onSessionError(err)) {
        setError(err?.message || 'Could not send family invitations. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (
    action: () => Promise<{ overview: FamilyOverview }>,
    refreshCatalog: boolean,
  ) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await action();
      onOverviewChange(res.overview);
      if (refreshCatalog) {
        await onMembershipChanged();
      }
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setError('Server unreachable. Reconnect and try again.');
      } else if (!onSessionError(err)) {
        setError(err?.message || 'Could not update family request. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 border-t border-hairline pt-5">
      <div>
        <div className="flex items-center gap-2">
          <Users className="h-3.5 w-3.5 text-ink-secondary" strokeWidth={1.5} />
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            Family sharing
          </p>
        </div>
        <p className="mt-0.5 text-sm text-ink-secondary">
          Invite registered accounts by email to share and edit lists together. Both members see and edit the same lists once accepted.
        </p>
      </div>

      {isOffline && (
        <p className="rounded-ferio border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
          You are offline. Reconnect to invite members or respond to requests.
        </p>
      )}

      {overview.incoming.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
            Incoming invitations ({overview.incoming.length})
          </p>
          <div className="divide-y divide-hairline rounded-ferio border border-ink/25 bg-surface">
            {overview.incoming.map((inv) => (
              <div
                key={inv.connectionId}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    {inv.name} <span className="font-normal text-ink-secondary">({inv.email})</span>
                  </p>
                  <p className="text-xs text-ink-secondary">Sent you a family member request</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    disabled={disabled}
                    onClick={() => void handleAction(() => api.acceptFamilyInvitation(inv.connectionId), true)}
                    className="px-3 py-1.5 text-xs"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Accept
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={disabled}
                    onClick={() => void handleAction(() => api.declineFamilyInvitation(inv.connectionId), false)}
                    className="px-3 py-1.5 text-xs"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleInvite} className="space-y-2.5">
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
            Invite by email (supports multiple emails)
          </span>
          <Textarea
            rows={2}
            value={emailsInput}
            onChange={(e) => setEmailsInput(e.target.value)}
            disabled={isOffline || submitting}
            placeholder="partner@gmail.com, sibling@gmail.com"
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-ink-secondary">
            Separate multiple addresses with commas, spaces, or new lines.
          </span>
          <Button type="submit" disabled={disabled || !emailsInput.trim()} className="px-3.5 py-2 text-xs">
            <UserPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
            {submitting ? 'Sending...' : 'Send invitations'}
          </Button>
        </div>
      </form>

      {error && (
        <p className="rounded-ferio border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </p>
      )}

      {results.length > 0 && (
        <div className="divide-y divide-hairline rounded-ferio border border-hairline bg-paper text-xs">
          {results.map((r) => (
            <div key={r.email} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium text-ink">{r.email}</p>
                <p className="text-ink-secondary">{r.message}</p>
              </div>
              <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${resultBadgeStyle(r.status)}`}>
                {resultStatusLabel(r.status)}
              </span>
            </div>
          ))}
        </div>
      )}

      {overview.outgoing.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
            Sent invitations ({overview.outgoing.length})
          </p>
          <div className="divide-y divide-hairline rounded-ferio border border-hairline bg-surface text-sm">
            {overview.outgoing.map((inv) => (
              <div
                key={inv.connectionId}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{inv.name}</p>
                  <p className="truncate text-xs text-ink-secondary">{inv.email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-hairline bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                    <Clock className="h-3 w-3" strokeWidth={1.5} />
                    Pending
                  </span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void handleAction(() => api.cancelFamilyInvitation(inv.connectionId), false)}
                    className="text-xs font-medium text-ink-secondary hover:text-ink disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
          Connected members ({overview.members.length})
        </p>
        {overview.members.length === 0 ? (
          <p className="rounded-ferio border border-hairline bg-surface px-4 py-3 text-xs text-ink-secondary">
            No connected family members yet.
          </p>
        ) : (
          <div className="divide-y divide-hairline rounded-ferio border border-hairline bg-surface text-sm">
            {overview.members.map((member) => (
              <div
                key={member.connectionId}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{member.name}</p>
                  <p className="truncate text-xs text-ink-secondary">{member.email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                    Connected
                  </span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRequestRemoveMember(member)}
                    title={`Remove ${member.name}`}
                    aria-label={`Remove family member ${member.name}`}
                    className="rounded p-1.5 text-ink-secondary transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

