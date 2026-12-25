import { useTranslation } from 'react-i18next';

import { useToday } from '@/hooks/useToday';
import { daysUntilBirthday } from '@/lib/birthday';

/** "Birthday in 12 days", or undefined for someone who has given none. */
export function useBirthdayText() {
  const { t } = useTranslation();
  const today = useToday();

  return (birthday: string | null) => {
    if (!birthday) return undefined;
    const count = daysUntilBirthday(birthday, today);
    return count === 0 ? t('person.birthdayToday') : t('person.birthdayInDays', { count });
  };
}
