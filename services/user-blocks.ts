import { apiJson, apiPage, apiVoid, type PagedResult } from './http';
import type { CommunityMember } from '../components/community/MemberLine';

/**
 * Blocking a Community member (backend `docs/community/forum.md` §3.3, §4.5, BE-M1): the blocked
 * member's posts and listings leave the blocker's lists, and they can't reply to the blocker's
 * topics or ask for their animals. Not announced to them. A repeated block returns the stored row.
 */

export type UserBlockDto = {
  id: number;
  blockedUserId: number;
  /** null when the account is closed. */
  blockedUser: CommunityMember | null;
  createdAt: string;
};

export function blockUser(userId: number): Promise<UserBlockDto> {
  return apiJson<UserBlockDto>('/api/user-blocks', {
    method: 'POST',
    body: { blockedUserId: userId },
    fallback: 'Failed to block this member.',
    context: 'blockUser',
  });
}

/** The caller's blocks, newest first. */
export function getBlockedUsersPage(
  page: number,
  perPage = 20
): Promise<PagedResult<UserBlockDto>> {
  return apiPage<UserBlockDto>('/api/user-blocks', {
    query: { Page: page, PerPage: perPage },
    fallback: 'Failed to load blocked members.',
    context: 'getBlockedUsersPage',
  });
}

export function unblockUser(blockId: number): Promise<void> {
  return apiVoid(`/api/user-blocks/${blockId}`, {
    method: 'DELETE',
    fallback: 'Failed to unblock this member.',
    context: 'unblockUser',
  });
}
