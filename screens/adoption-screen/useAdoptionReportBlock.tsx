import React, { useState } from 'react';
import ReportContentDialog from '../../components/community/ReportContentDialog';
import type { ContentAction } from '../../components/community/ContentActionsMenu';
import { useLocale } from '../../context/LocaleContext';
import { useBlockUser } from '../../hooks/useBlockUser';
import { useCommunityAction } from '../../hooks/useCommunityAction';
import {
  CommunityContentType,
  type CommunityContentTypeValue,
} from '../../services/content-reports';
import type { AdoptionPerson } from '../../services/adoption-listings';

type ReportTarget = { type: CommunityContentTypeValue; id: number; title: string };

/**
 * Report and Block on the adoption screens (backend `docs/community/adoption-frontend.md` §4.2,
 * §6.5; FE-A7): builds the `ContentActionsMenu` entries and holds the report dialog. Both go
 * through `useCommunityAction`, so a guest signs in first and a business login is told why not.
 * Render `dialog` once.
 */
export function useAdoptionReportBlock({ onBlocked }: { onBlocked: () => void }) {
  const { t } = useLocale();
  const block = useBlockUser();
  const communityAction = useCommunityAction();
  const [report, setReport] = useState<ReportTarget | null>(null);

  const reportListing = (listingId: number): ContentAction => ({
    key: 'report-listing',
    label: t('adoption.reportListing'),
    onPress: () =>
      communityAction(() =>
        setReport({
          type: CommunityContentType.AdoptionListing,
          id: listingId,
          title: t('community.reportListingTitle'),
        })
      ),
  });

  const reportRequest = (requestId: number, other: AdoptionPerson | null): ContentAction => ({
    key: 'report-request',
    label: t('adoption.reportRequest'),
    onPress: () =>
      communityAction(() =>
        setReport({
          type: CommunityContentType.AdoptionRequest,
          id: requestId,
          title: other
            ? t('community.reportMemberTitle', { name: other.displayName })
            : t('adoption.reportRequest'),
        })
      ),
  });

  /** Hidden for a closed account: there is nobody left to block. */
  const blockMember = (member: AdoptionPerson | null): ContentAction[] =>
    member
      ? [
          {
            key: 'block',
            label: t('adoption.blockMember', {
              name: member.displayName.trim() || t('community.member'),
            }),
            onPress: () =>
              communityAction(async () => {
                if (await block(member)) onBlocked();
              }),
          },
        ]
      : [];

  /** Opens the request report straight away (a banner's Report button). */
  const openRequestReport = (requestId: number, other: AdoptionPerson | null) =>
    reportRequest(requestId, other).onPress();

  const dialog = (
    <ReportContentDialog
      visible={!!report}
      onClose={() => setReport(null)}
      targetType={report?.type ?? CommunityContentType.AdoptionListing}
      targetId={report?.id ?? 0}
      title={report?.title}
    />
  );

  return { reportListing, reportRequest, blockMember, openRequestReport, dialog };
}
