import { formatINR } from './currencyUtils';

/**
 * Sanitizes phone number string by stripping all non-digit characters.
 * If 10 digits are provided, prepends country code 91 (India).
 */
export function sanitizePhoneNumber(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    return '91' + digits;
  }
  if (digits.length > 10) {
    return digits;
  }
  return null;
}

/**
 * Constructs a WhatsApp reminder link for a roommate owing money.
 * If phone number is saved, returns a direct wa.me link.
 * If no phone number is saved, returns an api.whatsapp.com/send fallback link.
 */
export function generateWhatsAppReminderLink(
  roommateName: string,
  phoneNumber: string | null | undefined,
  pendingAmountPaise: number,
  myUpiId?: string | null
): string {
  const amountStr = formatINR(pendingAmountPaise);
  const upiInfo = myUpiId ? ` You can pay via UPI to ${myUpiId}.` : '';
  const message = `Hey ${roommateName}! 👋 Just a quick reminder from Cozy Ledger: your pending balance is ${amountStr}.${upiInfo} Thanks!`;
  const encodedText = encodeURIComponent(message);

  const sanitizedPhone = sanitizePhoneNumber(phoneNumber);
  if (sanitizedPhone) {
    return `https://wa.me/${sanitizedPhone}?text=${encodedText}`;
  }

  // Fallback link opening native WhatsApp contact picker
  return `https://api.whatsapp.com/send?text=${encodedText}`;
}
