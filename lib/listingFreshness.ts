export function isStockConfirmationStale(value: string | null | undefined, maxAgeDays = 7) {
  if (!value) return true;
  const timestamp = new Date(value).getTime();
  return !Number.isFinite(timestamp) || Date.now() - timestamp > maxAgeDays * 24 * 60 * 60 * 1000;
}

export function isSponsoredPlacementActive(isSponsored: boolean | undefined, sponsoredUntil?: string | null) {
  if (!isSponsored) return false;
  if (!sponsoredUntil) return false;
  const expiry = new Date(sponsoredUntil).getTime();
  return Number.isFinite(expiry) && expiry > Date.now();
}
