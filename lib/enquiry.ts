export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const WEB3FORMS_ACCESS_KEY = '00835263-367c-4918-8446-0fb98906f176';
export const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';

export const ORDER_OCCASIONS = [
  'Birthday',
  'Wedding',
  'Anniversary',
  'Baby Shower',
  'Corporate',
  'Other',
] as const;

export type OrderOccasion = (typeof ORDER_OCCASIONS)[number];
export type HandoverMethod = 'collection' | 'delivery';

function ukTodayParts(now = new Date()): [number, number, number] {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const [y, m, d] = today.split('-').map(Number);
  return [y, m, d];
}

/**
 * Returns the earliest selectable cake event date (7 calendar days from today in UK time),
 * disabling today and the next 6 calendar days.
 */
export function earliestCakeOrderDate(now = new Date()): string {
  const [year, month, day] = ukTodayParts(now);
  const date = new Date(Date.UTC(year, month - 1, day + 7, 12));
  return date.toISOString().slice(0, 10);
}

/**
 * Returns the earliest selectable wedding cake date (2 calendar months from today in UK time).
 */
export function earliestWeddingOrderDate(now = new Date()): string {
  const [year, month, day] = ukTodayParts(now);
  const targetMonthIndex = month - 1 + 2;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);
  return new Date(Date.UTC(targetYear, normalizedMonth, clampedDay, 12)).toISOString().slice(0, 10);
}

/**
 * Legacy helper kept for backwards compatibility with /api/enquiries.
 */
export function minimumCakeDate(now = new Date()): string {
  return earliestCakeOrderDate(now);
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(`${value}T12:00:00Z`);
  if (Number.isNaN(parsed)) return false;
  return new Date(parsed).toISOString().slice(0, 10) === value;
}

export function formatUkOrderDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T12:00:00Z`));
}

export type OrderFormFields = {
  occasion: string;
  guests: string;
  eventDate: string;
  weddingTime: string;
  weddingAddress: string;
  handover: '' | HandoverMethod;
  address: string;
  postcode: string;
  city: string;
  fullName: string;
  phone: string;
  email: string;
  notes: string;
};

export function validateStep1(fields: OrderFormFields, now = new Date()): string | null {
  if (!fields.occasion.trim()) {
    return 'Please choose an occasion for your celebration.';
  }
  const guestsNum = Number(fields.guests);
  if (!fields.guests.trim() || !Number.isInteger(guestsNum) || guestsNum < 1 || guestsNum > 2000) {
    return 'Please enter the approximate number of guests (at least 1).';
  }
  if (!isValidIsoDate(fields.eventDate)) {
    return 'Please choose a valid event date.';
  }
  if (fields.occasion === 'Wedding') {
    const weddingMin = earliestWeddingOrderDate(now);
    if (fields.eventDate < weddingMin) {
      return 'Wedding cake bookings require at least a 2-month lead time.';
    }
    if (!fields.weddingTime.trim()) {
      return 'Please enter the exact time of the wedding.';
    }
    if (!fields.weddingAddress.trim() || fields.weddingAddress.trim().length < 5) {
      return 'Please enter the exact address of the wedding.';
    }
  } else {
    const minDate = earliestCakeOrderDate(now);
    if (fields.eventDate < minDate) {
      return 'The earliest available event date is 7 days from today.';
    }
  }
  return null;
}

export function validateStep2(fields: OrderFormFields): string | null {
  if (fields.handover !== 'collection' && fields.handover !== 'delivery') {
    return 'Please choose either Collection or Delivery.';
  }
  if (fields.handover === 'delivery') {
    if (!fields.address.trim() || fields.address.trim().length < 4) {
      return 'Please enter your delivery street address in Leeds.';
    }
    const cleanPostcode = fields.postcode.trim().toUpperCase();
    if (!cleanPostcode || !/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(cleanPostcode)) {
      return 'Please enter a valid Leeds postcode (e.g. LS13 3EG).';
    }
  }
  return null;
}

export function validateStep3(fields: OrderFormFields): string | null {
  if (!fields.fullName.trim() || fields.fullName.trim().length < 2 || fields.fullName.length > 120) {
    return 'Please enter your full name.';
  }
  const phone = fields.phone.trim();
  if (!/^[+\d\s().-]{7,30}$/.test(phone) || phone.replace(/\D/g, '').length < 7) {
    return 'Please enter a valid UK or contact phone number.';
  }
  const email = fields.email.trim();
  if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)) {
    return 'Please enter a valid email address or leave it blank.';
  }
  if (fields.notes.length > 5000) {
    return 'Please keep your additional notes under 5,000 characters.';
  }
  return null;
}

export type EnquiryFields = {
  name: string;
  email: string;
  phone: string;
  date: string;
  message: string;
};

export function validateEnquiry(data: EnquiryFields, now = new Date()): string | null {
  if (!data.name.trim() || data.name.length > 120) {
    return 'Please enter your name (up to 120 characters).';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) || data.email.length > 254) {
    return 'Please enter a valid email address.';
  }
  if (!/^[+\d\s().-]{7,30}$/.test(data.phone) || data.phone.replace(/\D/g, '').length < 7) {
    return 'Please enter a valid phone number.';
  }
  if (!isValidIsoDate(data.date)) {
    return 'Please choose a valid date.';
  }
  if (data.date < earliestCakeOrderDate(now)) {
    return 'Please choose a date at least 7 days from today.';
  }
  if (data.message.trim().length < 10 || data.message.length > 5000) {
    return 'Please tell us a little about your cake (10–5,000 characters).';
  }
  return null;
}
