import { HandCoins, Luggage, MailOpen, ReceiptText, ShieldCheck } from 'lucide-react';

/** Categories: text + icon + colour (never colour alone). */
export const NOTIFICATION_CATEGORIES = {
  trip: { label: 'Trips', icon: Luggage, badge: 'bg-brand-100 text-brand-700' },
  expense: { label: 'Expenses', icon: ReceiptText, badge: 'bg-orange-100 text-orange-700' },
  settlement: { label: 'Settlements', icon: HandCoins, badge: 'bg-emerald-100 text-emerald-700' },
  invitation: { label: 'Invitations', icon: MailOpen, badge: 'bg-pink-100 text-pink-700' },
  system: { label: 'Account', icon: ShieldCheck, badge: 'bg-amber-100 text-amber-800' },
};

/** Only follow in-app links. Whether the user may see the page is checked by the API behind it. */
export const isInAppPath = (url) => typeof url === 'string' && /^\/(?![/\\])/.test(url);

export const badgeText = (count) => (count > 99 ? '99+' : String(count));
