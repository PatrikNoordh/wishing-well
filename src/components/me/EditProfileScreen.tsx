import { useTranslation } from 'react-i18next';

import { ProfileFields } from '@/components/profile/ProfileFields';
import { useProfileForm } from '@/components/profile/useProfileForm';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { DiscardGuard } from '@/components/wishes/DiscardGuard';
import { useGoBack } from '@/hooks/useGoBack';
import { errorKey } from '@/lib/api/errors';
import type { Profile } from '@/lib/api/types';
import { changedProfileFields, profileFormOf } from '@/lib/profileForm';

import { OwnProfile } from './OwnProfile';
import { useSaveProfile } from './useSaveProfile';

function Fields({ profile, onSaved }: { profile: Profile; onSaved: () => void }) {
  const { t } = useTranslation();
  const form = useProfileForm(profileFormOf(profile));
  const { save, saving, settled, error } = useSaveProfile(onSaved);

  const submit = () => {
    const fields = form.read();
    if (fields) save(fields, changedProfileFields(form.start, fields));
  };
  // The name was not typed here, and its field may be out of sight above "Save".
  const heldByName = form.errors.name === 'email' && form.values.name === form.start.name;

  return (
    <Card padded>
      <ProfileFields form={form} disabled={settled} />
      {heldByName && <Notice kind="error" text={t('me.emailName')} />}
      {error && <Notice kind="error" text={t(errorKey(error))} />}
      <Button label={t('wishForm.save')} loading={saving} onPress={submit} />
      <DiscardGuard active={form.changed && !settled} text={t('me.discardText')} />
    </Card>
  );
}

export function EditProfileScreen() {
  const { t } = useTranslation();
  const goBack = useGoBack();

  return (
    <Screen title={t('me.editProfile')} onBack={goBack}>
      <OwnProfile>{(profile) => <Fields profile={profile} onSaved={goBack} />}</OwnProfile>
    </Screen>
  );
}
