import { describe, it, expect } from 'vitest';
import { sanitizePhoneNumber, generateWhatsAppReminderLink } from '../src/domain/whatsappUtils';

describe('whatsappUtils', () => {
  it('sanitizes 10-digit Indian phone numbers with 91 prefix', () => {
    expect(sanitizePhoneNumber('9876543210')).toBe('919876543210');
    expect(sanitizePhoneNumber('+91 98765 43210')).toBe('919876543210');
  });

  it('handles null or empty phone numbers', () => {
    expect(sanitizePhoneNumber(null)).toBeNull();
    expect(sanitizePhoneNumber('')).toBeNull();
    expect(sanitizePhoneNumber('123')).toBeNull();
  });

  it('generates direct wa.me link with 10-digit phone number', () => {
    const link = generateWhatsAppReminderLink('Rahul', '9876543210', 50000, 'rahul@upi');
    expect(link).toContain('https://wa.me/919876543210?text=');
    expect(link).toContain(encodeURIComponent('Rahul'));
    expect(link).toContain(encodeURIComponent('₹500'));
    expect(link).toContain(encodeURIComponent('rahul@upi'));
  });

  it('generates fallback api.whatsapp.com/send link when phone number is missing', () => {
    const link = generateWhatsAppReminderLink('Swadhin', null, 25000, 'bisu@upi');
    expect(link).toContain('https://api.whatsapp.com/send?text=');
    expect(link).toContain(encodeURIComponent('Swadhin'));
    expect(link).toContain(encodeURIComponent('₹250'));
  });
});
