export const CAMPUS_TRADER_WHATSAPP_NUMBER = '254753092312';
export const CAMPUS_TRADER_PHONE_DISPLAY = '+254 753 092 312';
export const CAMPUS_TRADER_WHATSAPP_URL = `https://wa.me/${CAMPUS_TRADER_WHATSAPP_NUMBER}`;

export function campusTraderWhatsAppLink(message: string) {
  return `${CAMPUS_TRADER_WHATSAPP_URL}?text=${encodeURIComponent(message)}`;
}
