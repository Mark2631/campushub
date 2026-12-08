type ListingCategoryInput = {
  category?: string | null;
  condition?: string | null;
  status?: string | null;
};

export function normalizeCategory(value?: string | null) {
  const raw = String(value ?? '').trim().toLowerCase().replace(/\\s+/g, ' ');

  if (['electronics', 'electronic', 'gadget', 'gadgets', 'technology', 'tech'].includes(raw)) return 'Electronics';
  if (['fashion', 'clothes', 'clothing', 'cloth designs', 'shoes', 'accessories'].includes(raw)) return 'Fashion';
  if (['furniture', 'room items', 'home', 'home and living', 'home & living', 'household'].includes(raw)) return 'Home & Living';
  if (['books', 'book', 'notes', 'study', 'stationery', 'books and stationery', 'books & stationery'].includes(raw)) return 'Books & Stationery';
  if (['food', 'meals', 'snacks', 'food and drinks', 'food & drinks', 'drinks'].includes(raw)) return 'Food & Drinks';
  if (['accommodation', 'rentals', 'rental', 'room share', 'rooms', 'housing', 'accommodation and rentals', 'accommodation & rentals'].includes(raw)) return 'Accommodation & Rentals';
  if (['service', 'services', 'campus services', 'skill', 'skills', 'repairs', 'laundry', 'printing', 'tutoring'].includes(raw)) return 'Services';
  if (['beauty', 'personal care', 'beauty and personal care', 'beauty & personal care', 'grooming'].includes(raw)) return 'Beauty & Personal Care';
  if (['sports', 'outdoors', 'sports and outdoors', 'sports & outdoors', 'fitness'].includes(raw)) return 'Sports & Outdoors';
  if (['business', 'business offers', 'business offer'].includes(raw)) return 'Business Offers';

  // Refurbished is a product condition, not a product category.
  if (['refurbished', 'refurb', 'other', 'others', ''].includes(raw)) return 'Other';

  return 'Other';
}

export function listingBelongsToCategory(listing: ListingCategoryInput, category: string): boolean {
  const normalizedCategory = normalizeCategory(listing.category);
  const condition = String(listing.condition ?? '').trim().toLowerCase();

  if (category === 'Services') {
    return normalizedCategory === 'Services' || condition === 'service';
  }

  return normalizedCategory === category;
}

export const STANDARD_CATEGORIES = [
  'Electronics',
  'Fashion',
  'Home & Living',
  'Books & Stationery',
  'Food & Drinks',
  'Accommodation & Rentals',
  'Services',
  'Beauty & Personal Care',
  'Sports & Outdoors',
  'Business Offers',
  'Other',
] as const;

export function logCategoryStats(listings: ListingCategoryInput[]) {
  if (typeof window === 'undefined' || process.env.NODE_ENV !== 'development') return;

  const activeListings = listings.filter((listing) => String(listing.status ?? 'active').toLowerCase() === 'active');
  const byNormalizedCategory: Record<string, number> = {};

  activeListings.forEach((listing) => {
    const norm = normalizeCategory(listing.category);
    byNormalizedCategory[norm] = (byNormalizedCategory[norm] ?? 0) + 1;
  });

  console.debug('[CampusTrader] Category stats:', {
    activeListings: activeListings.length,
    byNormalizedCategory,
  });
}
