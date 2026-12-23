import { canSeeProfile } from './mock/rules';
import { request } from './mock/server';
import { endConnection } from './mock/triggers';
import type { Connection, Profile } from './types';

export type Contact = Connection & { person: Profile };

/** The caller's contacts, by name. */
export function fetchContacts(): Promise<Contact[]> {
  return request((db, me) =>
    db.connections
      .filter((c) => c.user_a === me || c.user_b === me)
      .flatMap((c) => {
        const otherId = c.user_a === me ? c.user_b : c.user_a;
        const person = db.profiles.find((p) => p.id === otherId && canSeeProfile(db, me, p.id));
        return person ? [{ ...c, person }] : [];
      })
      .sort((a, b) => a.person.display_name.localeCompare(b.person.display_name)),
  );
}

export function removeContact(personId: string): Promise<void> {
  return request((db, me) => endConnection(db, me, personId));
}
