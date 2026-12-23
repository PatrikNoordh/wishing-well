import { useTranslation } from 'react-i18next';

import { daysUntilBirthday } from '@/lib/birthday';

/** "Birthday in 12 days", or undefined for someone who has given none. */
export function useBirthdayText() {
  const { t } = useTranslation();

  return (birthday: string | null) => {
    if (!birthday) return undefined;
    const count = daysUntilBirthday(birthday);
    return count === 0 ? t('person.birthdayToday') : t('person.birthdayInDays', { count });
  };
}
