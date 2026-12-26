const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const full = new Intl.NumberFormat('en');
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const formatCompact = (value: number): string => (value < 1000 ? String(value) : compact.format(value).toLowerCase());
export const formatNumber = (value: number): string => full.format(value);
export const formatDate = (iso: string): string => day.format(new Date(iso));
export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${formatNumber(count)} ${count === 1 ? one : many}`;
