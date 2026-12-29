import { PendingWebsiteDraft } from '../types';

const DRAFT_KEY = 'soulera_pending_site_draft';

export function savePendingWebsiteDraft(draft: PendingWebsiteDraft): void {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors (e.g., very large inline images)
    try {
      const lite: PendingWebsiteDraft = {
        ...draft,
        logoUrl: draft.logoUrl.startsWith('data:') && draft.logoUrl.length > 150000 ? '' : draft.logoUrl,
        bannerUrl: draft.bannerUrl.startsWith('data:') && draft.bannerUrl.length > 180000 ? '' : draft.bannerUrl,
      };
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(lite));
    } catch {
      // noop
    }
  }
}

export function readPendingWebsiteDraft(): PendingWebsiteDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingWebsiteDraft;
    if (!parsed || typeof parsed.storeName !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingWebsiteDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // noop
  }
}
