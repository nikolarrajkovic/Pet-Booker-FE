import { useResource } from '../../hooks/useResource';
import { getCommunityGiving, type CommunityGivingDto } from '../../services/community-giving';

/**
 * The giving pledge as the server says it (FE-G1), read through the cache (`community`, which an
 * admin's ledger write invalidates). `pledge` is the read only while the server shows the pledge;
 * a failure, or a pledge not switched on, gives null, so a card simply isn't there.
 */
export function useCommunityGiving(enabled = true): {
  pledge: CommunityGivingDto | null;
  data: CommunityGivingDto | undefined;
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
} {
  const { data, isLoading, error, refresh } = useResource(
    ['community', 'giving'],
    getCommunityGiving,
    {
      enabled,
    }
  );
  return { pledge: data?.shown ? data : null, data, isLoading, error, refresh };
}
