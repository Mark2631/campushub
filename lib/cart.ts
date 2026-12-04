export type CartItem = {
  id: string;
  title: string;
  price: number | null;
  image: string | null;
  condition: string;
  category: string;
  quantity: number;
};

export const CART_STORAGE_KEY = 'campustrader-cart';

export function readCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const value: unknown = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is CartItem =>
      item && typeof item.id === 'string' && typeof item.title === 'string'
      && typeof item.quantity === 'number' && Number.isInteger(item.quantity)
      && item.quantity > 0 && (typeof item.price === 'number' || item.price === null)
    ).map((item) => ({ ...item, quantity: Math.min(item.quantity, 10) }));
  } catch {
    return [];
  }
}

export function writeCart(items: CartItem[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event('campustrader:cart-updated'));
}
