import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { ReadNotice } from '@/components/ui/ReadNotice';
import { hasBirthYear } from '@/lib/birthday';
import { formatDate, formatDayMonth } from '@/lib/format';
import { resolveLocale } from '@/lib/i18n/locale';

import { OwnProfile } from './OwnProfile';

// Who I am, and the way to change it.
export function ProfileCard() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const locale = resolveLocale([i18n.language]);

  return (
    <OwnProfile>
      {({ id, display_name: name, birthday }, read) => {
        const format = birthday && hasBirthYear(birthday) ? formatDate : formatDayMonth;
        return (
          <>
            {read.error && <ReadNotice error={read.error} onRetry={() => void read.refetch()} />}
            <Card padded>
              <ListRow
                title={name}
                subtitle={birthday ? format(birthday, locale) : t('me.noBirthday')}
                leading={<Avatar name={name} id={id} />}
              />
              <Button
                label={t('me.editProfile')}
                variant="secondary"
                // Not push: a second press would open a second form.
                onPress={() => router.navigate('/profile')}
              />
            </Card>
          </>
        );
      }}
    </OwnProfile>
  );
}
