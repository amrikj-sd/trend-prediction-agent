/** Planned yearly events: known in advance, so safe to use as features. */
export const EVENTS = [
  { name: 'valentines', from: '2025-02-10', to: '2025-02-14' },
  { name: 'valentines', from: '2026-02-10', to: '2026-02-14' },
  { name: 'diwali', from: '2025-10-17', to: '2025-10-20' },
  { name: 'diwali', from: '2026-11-05', to: '2026-11-08' },
];
export const eventOn = (date: string) => EVENTS.find((e) => date >= e.from && date <= e.to)?.name ?? '';
