import { useState } from 'react';

import { parseWishForm, type WishForm, type WishFormErrors } from '@/lib/wishForm';

// Spaces alone are no change.
const typed = (form: WishForm) => JSON.stringify(Object.values(form).map((value) => value.trim()));

/** What is typed in a wish's form. `initial` counts only the first time. */
export function useWishForm(initial: WishForm) {
  const [start] = useState(() => typed(initial));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<WishFormErrors>({});

  return {
    values,
    errors,
    changed: typed(values) !== start,
    set: (field: keyof WishForm, value: string) => {
      setValues((current) => ({ ...current, [field]: value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
    },
    /** The fields to write, or undefined after marking what has to be put right. */
    read: () => {
      const result = parseWishForm(values);
      if (result.ok) return result.fields;
      setErrors(result.errors);
    },
  };
}
