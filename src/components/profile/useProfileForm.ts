import { useState } from 'react';

import { parseProfileForm, type ProfileForm } from '@/lib/profileForm';

// Spaces alone are no change.
const typed = (form: ProfileForm) =>
  JSON.stringify(Object.values(form).map((value) => value.trim()));

/** What is typed in a profile's form. `initial` counts only the first time. */
export function useProfileForm(initial: ProfileForm) {
  const [start] = useState(initial);
  const [values, setValues] = useState(initial);
  // Errors wait for a press of the button, and then follow the typing.
  const [tried, setTried] = useState(false);
  const result = parseProfileForm(values);

  return {
    start,
    values,
    errors: tried && !result.ok ? result.errors : {},
    changed: typed(values) !== typed(start),
    set: (field: keyof ProfileForm, value: string) =>
      setValues((current) => ({ ...current, [field]: value })),
    /** The fields to write, or undefined after marking what has to be put right. */
    read: () => {
      setTried(true);
      return result.ok ? result.fields : undefined;
    },
  };
}
