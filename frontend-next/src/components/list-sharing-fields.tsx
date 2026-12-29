'use client';

import { Lock, Users } from 'lucide-react';
import type { FamilyMember, ListFamilyShareScope } from '@/lib/types';

interface ListSharingFieldsProps {
  isOwner: boolean;
  ownerName?: string | null;
  isPublic: boolean;
  familyShareScope: ListFamilyShareScope;
  sharedMemberIds: string[];
  familyMembers: FamilyMember[];
  onChangePublic: (next: boolean) => void;
  onChangeFamilyScope: (next: ListFamilyShareScope) => void;
  onChangeSharedMemberIds: (next: string[]) => void;
}

/**
 * Ferio-styled visibility and per-list family sharing checklists for Create / Edit list drawers.
 */
export function ListSharingFields({
  isOwner,
  ownerName,
  isPublic,
  familyShareScope,
  sharedMemberIds,
  familyMembers,
  onChangePublic,
  onChangeFamilyScope,
  onChangeSharedMemberIds,
}: ListSharingFieldsProps) {
  if (!isOwner) {
    return (
      <div className="rounded-ferio border border-hairline bg-surface px-3 py-2.5 text-xs text-ink-secondary">
        Shared family list owned by <span className="font-medium text-ink">{ownerName || 'family member'}</span>. Both of you can view and edit items together. Only the list owner can change sharing settings.
      </div>
    );
  }

  const toggleMember = (memberUserId: string) => {
    const exists = sharedMemberIds.includes(memberUserId);
    const next = exists
      ? sharedMemberIds.filter((id) => id !== memberUserId)
      : [...sharedMemberIds, memberUserId];
    onChangeSharedMemberIds(next);
  };

  return (
    <div className="space-y-3 rounded-ferio border border-hairline bg-surface p-3">
      <div className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
          Public Explore
        </p>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => onChangePublic(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-hairline accent-ink"
          />
          <span>Make list public (other logged-in users can view and save it in Explore)</span>
        </label>
      </div>

      <div className="space-y-2 border-t border-hairline pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
            Family Sharing
          </p>
          {familyMembers.length > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-secondary">
              <Users className="h-3 w-3" strokeWidth={1.5} />
              {familyMembers.length} connected
            </span>
          )}
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={familyShareScope === 'ALL'}
            onChange={(e) => onChangeFamilyScope(e.target.checked ? 'ALL' : 'NONE')}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-hairline accent-ink"
          />
          <span>Share with all family members</span>
        </label>

        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={familyShareScope === 'SELECTED'}
            onChange={(e) => onChangeFamilyScope(e.target.checked ? 'SELECTED' : 'NONE')}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-hairline accent-ink"
          />
          <span>Share with specific family members</span>
        </label>

        {familyShareScope === 'SELECTED' && (
          <div className="ml-6 space-y-1.5 rounded-ferio border border-hairline bg-paper p-2.5">
            {familyMembers.length === 0 ? (
              <p className="text-xs text-ink-secondary">
                No connected family members yet. Add members in Settings to share selectively.
              </p>
            ) : (
              <>
                {familyMembers.map((member) => {
                  const checked = sharedMemberIds.includes(member.userId);
                  return (
                    <label
                      key={member.userId}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded px-1 py-1 text-xs hover:bg-surface"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMember(member.userId)}
                          className="h-3.5 w-3.5 shrink-0 rounded border-hairline accent-ink"
                        />
                        <span className="truncate font-medium text-ink">{member.name}</span>
                      </span>
                      <span className="shrink-0 truncate text-[11px] text-ink-secondary">{member.email}</span>
                    </label>
                  );
                })}
                {sharedMemberIds.length === 0 && (
                  <p className="pt-0.5 text-[11px] text-ink-secondary">
                    Select one or more members above. Leaving everyone unchecked keeps this list private to you.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {familyShareScope === 'NONE' && (
          <p className="flex items-center gap-1.5 pl-6 text-xs text-ink-secondary">
            <Lock className="h-3 w-3 shrink-0" strokeWidth={1.5} />
            Private to you — family members cannot see or edit this list.
          </p>
        )}
      </div>
    </div>
  );
}

