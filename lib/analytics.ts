export type CampusTraderAnalyticsEvent = 'add_to_cart' | 'begin_checkout' | 'purchase' | 'generate_lead' | 'contact';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function trackAnalyticsEvent(
  eventName: CampusTraderAnalyticsEvent,
  parameters: Record<string, unknown> = {},
) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  window.gtag('event', eventName, parameters);
}
