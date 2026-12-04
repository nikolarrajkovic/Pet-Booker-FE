import { useResource, type ResourceState } from './useResource';
import {
  getAdoptionAgreementInfo,
  type AdoptionAgreementInfo,
} from '../services/adoption-agreement';

/**
 * What the API publishes of the adoption agreement, shared by the page, the modal, the cards and
 * the consent box: one cache entry and one request. Kept an hour; a screen's `refresh()` (the
 * page's retry, the request form after a 422) asks again at once. The API itself caches it for a
 * minute, so a newly published version reaches a form quickly.
 */
export function useAdoptionAgreementInfo(): ResourceState<AdoptionAgreementInfo> {
  return useResource(['adoption-agreement', 'info'], getAdoptionAgreementInfo, {
    ttlMs: 60 * 60 * 1000,
  });
}
