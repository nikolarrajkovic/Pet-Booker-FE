import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { useResource } from '../../hooks/useResource';
import { getPetHealthOverview, type PetHealthOverviewDto } from '../../services/pet-health-records';

/**
 * The caller's health overview (every pet with its counts, last record and next due item), read
 * through the cache so the home, a pet's timeline and the hub share one request. Off for a managed
 * business login, which has no pets; `enabled: false` turns it off too (the hub, while health is
 * not live).
 */
export function useHealthOverview(enabled = true) {
  const { currentUser, isProviderProfile } = useAuth();
  const { t } = useLocale();
  const userId = currentUser?.id;
  return useResource<PetHealthOverviewDto>(
    ['pet-health-records', 'overview', userId ?? 0],
    getPetHealthOverview,
    {
      enabled: enabled && !isProviderProfile && userId != null,
      errorFallback: t('health.loadFailed'),
    }
  );
}
