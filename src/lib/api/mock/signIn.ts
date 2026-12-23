// Who an address signs in as. It is worked out from the address, so the mock keeps none.
import { PEOPLE } from './seed';

// Each made-up person has <name>@example.com, a domain reserved for examples.
export const mockAddress = (name: string) => `${name.toLowerCase()}@example.com`;

// FNV-1a, cut to six hex digits.
function hash(text: string, seed: number): string {
  let value = seed;
  for (const char of text) {
    value = Math.imul(value ^ (char.codePointAt(0) ?? 0), 0x01000193) >>> 0;
  }
  return (value & 0xffffff).toString(16).padStart(6, '0');
}

/** A made-up person's id for their own address, and for any other one an id of its own. */
export function mockUserId(address: string): string {
  const seeded = Object.values(PEOPLE).find(({ name }) => mockAddress(name) === address);
  if (seeded) return seeded.id;
  return `00000000-0000-4000-9000-${hash(address, 0x811c9dc5)}${hash(address, 0x050c5d1f)}`;
}
