export interface CountryOption {
  name: string;
  dial: string;
  postalLabel: string;
  postalPlaceholder: string;
  states: string[];
}

export const COUNTRIES: CountryOption[] = [
  {
    name: 'India',
    dial: '+91',
    postalLabel: 'PIN Code (6 digits)',
    postalPlaceholder: 'e.g. 144411',
    states: [
      'Andhra Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi',
      'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir',
      'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra',
      'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana',
      'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
    ],
  },
  {
    name: 'United States',
    dial: '+1',
    postalLabel: 'ZIP Code',
    postalPlaceholder: 'e.g. 94105',
    states: ['California', 'Florida', 'Illinois', 'Massachusetts', 'New York', 'Texas', 'Washington'],
  },
  {
    name: 'United Kingdom',
    dial: '+44',
    postalLabel: 'Postcode',
    postalPlaceholder: 'e.g. SW1A 1AA',
    states: ['England', 'Scotland', 'Wales', 'Northern Ireland'],
  },
  {
    name: 'Canada',
    dial: '+1',
    postalLabel: 'Postal Code',
    postalPlaceholder: 'e.g. K1A 0B1',
    states: ['Alberta', 'British Columbia', 'Ontario', 'Quebec'],
  },
  {
    name: 'Australia',
    dial: '+61',
    postalLabel: 'Postcode',
    postalPlaceholder: 'e.g. 2000',
    states: ['New South Wales', 'Queensland', 'Victoria', 'Western Australia'],
  },
  {
    name: 'Germany',
    dial: '+49',
    postalLabel: 'Postleitzahl',
    postalPlaceholder: 'e.g. 10115',
    states: ['Bavaria', 'Berlin', 'Hesse', 'North Rhine-Westphalia'],
  },
  {
    name: 'Singapore',
    dial: '+65',
    postalLabel: 'Postal Code',
    postalPlaceholder: 'e.g. 119077',
    states: ['Central Region', 'East Region', 'North Region', 'West Region'],
  },
  {
    name: 'United Arab Emirates',
    dial: '+971',
    postalLabel: 'Postal / PO Box',
    postalPlaceholder: 'e.g. 00000',
    states: ['Abu Dhabi', 'Dubai', 'Sharjah'],
  },
];

export function validateClientPostalCode(country: string, code: string): string | null {
  const clean = code.trim();
  if (!clean) return 'Postal / PIN code is required.';
  const c = country.trim().toLowerCase();
  if (c === 'india') {
    return /^\d{6}$/.test(clean) ? null : 'Indian PIN code must be 6 digits (e.g. 144411).';
  }
  if (c === 'united states') {
    return /^\d{5}(-\d{4})?$/.test(clean) ? null : 'US ZIP code must be 5 digits (or ZIP+4).';
  }
  if (c === 'united kingdom') {
    return /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i.test(clean) ? null : 'Enter a valid UK postcode (e.g. SW1A 1AA).';
  }
  if (c === 'canada') {
    return /^[A-Z]\d[A-Z]\s?\d[A-Z]\d$/i.test(clean) ? null : 'Enter a valid Canadian postal code (e.g. K1A 0B1).';
  }
  return /^[A-Za-z0-9\s-]{3,12}$/.test(clean) ? null : 'Postal code must be 3-12 alphanumeric characters.';
}
