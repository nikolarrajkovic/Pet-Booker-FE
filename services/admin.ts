import { apiJson, apiList, apiVoid } from './http';
import type { AddressDto, ServiceProviderDto } from './service-providers';

// ── Partner moderation ────────────────────────────────────────────────────────────────────────
// Timeout pauses a partner's new business until a date (their existing bookings stay); a ban cuts
// them off — no sign-in, services hidden, bookings not yet started called off. Each carries a
// reason the partner is told. Every call answers with the updated provider.

/** Backend `ProviderModerationActionType`. */
export const ModerationAction = { TimedOut: 0, TimeoutLifted: 1, Banned: 2, Unbanned: 3 } as const;
export type ModerationActionValue = (typeof ModerationAction)[keyof typeof ModerationAction];

export type ModerationHistoryEntry = {
  id: number;
  serviceProviderId: number;
  action: ModerationActionValue;
  reason?: string | null;
  /** The end the admin set, for a timeout. */
  timedOutUntil?: string | null;
  decidedByName?: string | null;
  createdAt: string;
};

/** Pauses the partner until `until` (at most 365 days away); `reason` is 10–1000 characters. */
export function timeoutPartner(
  id: number,
  until: Date,
  reason: string
): Promise<ServiceProviderDto> {
  return apiJson<ServiceProviderDto>(`/admin/service-providers/${id}/timeout`, {
    method: 'POST',
    body: { until: until.toISOString(), reason: reason.trim() },
    fallback: 'Failed to put the partner on timeout.',
    context: 'timeoutPartner',
  });
}

export function liftPartnerTimeout(id: number, reason?: string): Promise<ServiceProviderDto> {
  return apiJson<ServiceProviderDto>(`/admin/service-providers/${id}/lift-timeout`, {
    method: 'POST',
    body: { reason: reason?.trim() || null },
    fallback: 'Failed to lift the timeout.',
    context: 'liftPartnerTimeout',
  });
}

export function banPartner(id: number, reason: string): Promise<ServiceProviderDto> {
  return apiJson<ServiceProviderDto>(`/admin/service-providers/${id}/ban`, {
    method: 'POST',
    body: { reason: reason.trim() },
    fallback: 'Failed to ban the partner.',
    context: 'banPartner',
  });
}

export function unbanPartner(id: number, reason?: string): Promise<ServiceProviderDto> {
  return apiJson<ServiceProviderDto>(`/admin/service-providers/${id}/unban`, {
    method: 'POST',
    body: { reason: reason?.trim() || null },
    fallback: 'Failed to unban the partner.',
    context: 'unbanPartner',
  });
}

/** Every timeout, ban and lift on a partner, newest first. */
export function getModerationHistory(serviceProviderId: number): Promise<ModerationHistoryEntry[]> {
  return apiList<ModerationHistoryEntry>('/api/provider-moderation-actions', {
    query: { ServiceProviderId: serviceProviderId, Page: 1, PerPage: 100 },
    fallback: 'Failed to load the moderation history.',
    context: 'getModerationHistory',
  });
}

/** Admin → Add Partner: the partner and the language their invite email is written in. */
export type InvitePartnerPayload = {
  name: string;
  email: string;
  phone?: string | null;
  /** ServiceProviderType (from /enums): the main type, the first of `offeredTypes`. */
  type: number;
  /** Every kind of service the partner offers; each service they add picks one. */
  offeredTypes: number[];
  yearsOfExperience?: number | null;
  about?: string | null;
  address?: AddressDto | null;
  language: string;
};

export type InvitePartnerResult = {
  providerProfileId: number;
  serviceProviderId: number;
  email: string;
  inviteSent: boolean;
};

/**
 * Adds a partner on their behalf and emails them an invite to set their password
 * (`POST /admin/partners/invite`). The partner is created approved, and is all or nothing: a taken
 * email (or any other refusal) leaves nothing behind.
 */
export function invitePartner(payload: InvitePartnerPayload): Promise<InvitePartnerResult> {
  return apiJson<InvitePartnerResult>('/admin/partners/invite', {
    method: 'POST',
    body: payload,
    fallback: 'Failed to add the partner.',
    context: 'invitePartner',
  });
}

/**
 * Admin-only endpoints. All require the caller to have the Admin role
 * (enforced server-side via the Bearer token).
 */

// The decline endpoints share a DeclineReasonRequest body whose `reason` is
// REQUIRED and must be at least 10 characters (verified live: null → 400, a
// 1–9 char reason → 422). Normalise here so a blank/too-short reason from any
// caller falls back to a valid generic one instead of failing the request.
function ensureReason(reason: string | undefined, fallback: string): string {
  const trimmed = (reason ?? '').trim();
  return trimmed.length >= 10 ? trimmed : fallback;
}

/** POSTs a bodiless moderation action (the `/approve` endpoints). */
function approveAction(path: string, fallback: string, context: string): Promise<void> {
  return apiVoid(path, { method: 'POST', fallback, context });
}

/** POSTs a moderation action carrying the shared `{ reason }` body (the `/decline` endpoints). */
function declineAction(
  path: string,
  reason: string | undefined,
  reasonFallback: string,
  fallback: string,
  context: string
): Promise<void> {
  return apiVoid(path, {
    method: 'POST',
    body: { reason: ensureReason(reason, reasonFallback) },
    fallback,
    context,
  });
}

/** Approves a partner application / service provider. */
export function approveServiceProvider(serviceProviderId: number): Promise<void> {
  return approveAction(
    `/admin/service-providers/${serviceProviderId}/approve`,
    'Failed to approve provider.',
    'approveServiceProvider'
  );
}

/**
 * Declines a partner application / service provider (sets approvalStatus =
 * Declined with an optional reason). The record is kept — this replaces the
 * old "reject = delete the provider" workaround.
 */
export function declineServiceProvider(serviceProviderId: number, reason?: string): Promise<void> {
  return declineAction(
    `/admin/service-providers/${serviceProviderId}/decline`,
    reason,
    'Application declined by admin.',
    'Failed to decline provider.',
    'declineServiceProvider'
  );
}

/** Approves a single certificate attached to a provider application. */
export function approveCertificate(certificateId: number): Promise<void> {
  return approveAction(
    `/admin/certificates/${certificateId}/approve`,
    'Failed to approve certificate.',
    'approveCertificate'
  );
}

/** Declines a single certificate attached to a provider application. */
export function declineCertificate(certificateId: number, reason?: string): Promise<void> {
  return declineAction(
    `/admin/certificates/${certificateId}/decline`,
    reason,
    'Certificate declined by admin.',
    'Failed to decline certificate.',
    'declineCertificate'
  );
}

/**
 * Approves a single user-submitted review (sets approvalStatus = Approved so it
 * becomes publicly visible). Verified live: POST returns 200.
 */
export function approveReview(reviewId: number): Promise<void> {
  return approveAction(
    `/admin/reviews/${reviewId}/approve`,
    'Failed to approve review.',
    'approveReview'
  );
}

/**
 * Declines a single review (sets approvalStatus = Declined and stores an optional
 * reason). The record is kept; declined reviews never surface to users.
 */
export function declineReview(reviewId: number, reason?: string): Promise<void> {
  return declineAction(
    `/admin/reviews/${reviewId}/decline`,
    reason,
    'Review declined by moderator.',
    'Failed to decline review.',
    'declineReview'
  );
}

/** Bulk-approves multiple reviews in one call (POST /admin/reviews/approve, `{ ids }`). */
export function approveReviews(reviewIds: number[]): Promise<void> {
  return apiVoid('/admin/reviews/approve', {
    method: 'POST',
    body: { ids: reviewIds },
    fallback: 'Failed to approve reviews.',
    context: 'approveReviews',
  });
}

/**
 * Approves a Community adoption listing: a Pending or Declined listing that is open and not taken
 * down becomes public, and its lister is told (adoption-backend.md §6, A3).
 */
export function approveAdoptionListing(listingId: number): Promise<void> {
  return approveAction(
    `/admin/adoption-listings/${listingId}/approve`,
    'Failed to approve the listing.',
    'approveAdoptionListing'
  );
}

/**
 * Declines an adoption listing with a reason of 10–1000 characters. `takeDown: false` asks for
 * changes (only while the listing has no open request; it stays open and hidden); `true` takes it
 * down for good, closing it and its open requests. No generic fallback reason: the lister reads
 * it, so the moderator writes it.
 */
export function declineAdoptionListing(
  listingId: number,
  reason: string,
  takeDown: boolean
): Promise<void> {
  return apiVoid(`/admin/adoption-listings/${listingId}/decline`, {
    method: 'POST',
    body: { reason: reason.trim(), takeDown },
    fallback: 'Failed to decline the listing.',
    context: 'declineAdoptionListing',
  });
}

/**
 * Decides a content report case (BE-M2, forum.md §4.9): hide or delete the content with a reason
 * of 10–1000 characters the author reads; `keepEvidence` keeps a removal's photos privately.
 * `NoFurtherAction` is stored as a dismissal. Every open report on the content is closed at once;
 * a second admin's decision answers 400 `Error_ContentReportNoLongerOpen`.
 */
export function resolveContentReport(
  reportId: number,
  input: {
    resolution: number;
    reason?: string | null;
    note?: string | null;
    keepEvidence?: boolean;
  }
): Promise<void> {
  return apiVoid(`/admin/content-reports/${reportId}/resolve`, {
    method: 'POST',
    body: {
      resolution: input.resolution,
      reason: input.reason?.trim() || null,
      note: input.note?.trim() || null,
      keepEvidence: input.keepEvidence ?? null,
    },
    fallback: 'Failed to resolve the report.',
    context: 'resolveContentReport',
  });
}

/** Dismisses a report case: the content stays; an optional internal note. */
export function dismissContentReport(reportId: number, note?: string | null): Promise<void> {
  return apiVoid(`/admin/content-reports/${reportId}/dismiss`, {
    method: 'POST',
    body: { note: note?.trim() || null },
    fallback: 'Failed to dismiss the report.',
    context: 'dismissContentReport',
  });
}

// ── Forum moderation (BE-F2, backend docs/forum.md "Reports and moderation") ─────────────────
// An admin's actions on a forum post without a report. Hide and remove need a reason of 10–1000
// characters, which the post's author is told (notification 65); any open reports on the post
// close with the decision and their reporters are told (62). Unhide, pin and lock tell nobody.
// Every call writes an audit row; a missing or deleted post answers 404. There is no evidence
// hold (README D25), so a removal takes no "keep evidence" choice.

type ForumPostKind = 'forum-topics' | 'forum-replies';
type ForumModerationAction = 'hide' | 'remove' | 'unhide' | 'pin' | 'unpin' | 'lock' | 'unlock';

function moderateForumPost(
  kind: ForumPostKind,
  id: number,
  action: ForumModerationAction,
  reason?: string
): Promise<void> {
  return apiVoid(`/admin/${kind}/${id}/${action}`, {
    method: 'POST',
    // Body-less actions send nothing: the server reads no body for them.
    ...(reason !== undefined ? { body: { reason: reason.trim() } } : {}),
    fallback: 'The moderation action failed.',
    context: `forum:${action}`,
  });
}

/** Hides a topic with the reason its author is told. Hiding it again replaces the reason. */
export const hideForumTopic = (topicId: number, reason: string) =>
  moderateForumPost('forum-topics', topicId, 'hide', reason);
/** Removes a topic with its replies and photos, with the reason its author is told. */
export const removeForumTopic = (topicId: number, reason: string) =>
  moderateForumPost('forum-topics', topicId, 'remove', reason);
/** Shows a hidden topic again, whatever hid it; its open reports stay open. */
export const unhideForumTopic = (topicId: number) =>
  moderateForumPost('forum-topics', topicId, 'unhide');
export const pinForumTopic = (topicId: number) => moderateForumPost('forum-topics', topicId, 'pin');
export const unpinForumTopic = (topicId: number) =>
  moderateForumPost('forum-topics', topicId, 'unpin');
export const lockForumTopic = (topicId: number) =>
  moderateForumPost('forum-topics', topicId, 'lock');
export const unlockForumTopic = (topicId: number) =>
  moderateForumPost('forum-topics', topicId, 'unlock');
export const hideForumReply = (replyId: number, reason: string) =>
  moderateForumPost('forum-replies', replyId, 'hide', reason);
export const removeForumReply = (replyId: number, reason: string) =>
  moderateForumPost('forum-replies', replyId, 'remove', reason);
export const unhideForumReply = (replyId: number) =>
  moderateForumPost('forum-replies', replyId, 'unhide');
