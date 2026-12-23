import { useTranslation } from 'react-i18next';

import { ErrorState, Loading } from '@/components/States';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { ReadNotice } from '@/components/ui/ReadNotice';
import { useAuth } from '@/contexts/AuthContext';
import { useProfile } from '@/hooks/useProfile';
import { errorKey } from '@/lib/api/errors';
import { hasBirthYear } from '@/lib/birthday';
import { formatDate, formatDayMonth } from '@/lib/format';
import { resolveLocale } from '@/lib/i18n/locale';

// Who I am. Changing it comes with WISH-8.
export function ProfileCard() {
  const { t, i18n } = useTranslation();
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const locale = resolveLocale([i18n.language]);
  const retry = () => void profile.refetch();

  if (!profile.data) {
    // My own profile is always there, so no answer is a failed read.
    return profile.isFetching ? (
      <Loading shape="rows" />
    ) : (
      <ErrorState text={t(errorKey(profile.error))} onRetry={retry} />
    );
  }

  const { display_name: name, birthday } = profile.data;
  const format = birthday && hasBirthYear(birthday) ? formatDate : formatDayMonth;

  return (
    <>
      {profile.error && <ReadNotice error={profile.error} onRetry={retry} />}
      <Card padded>
        <ListRow
          title={name}
          subtitle={birthday ? format(birthday, locale) : t('me.noBirthday')}
          leading={<Avatar name={name} id={userId} />}
        />
      </Card>
    </>
  );
}
