import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { useGoBack } from '@/hooks/useGoBack';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';
import { changedFields, wishFormOf } from '@/lib/wishForm';

import { DiscardGuard } from './DiscardGuard';
import { OwnWish } from './OwnWish';
import { useSaveWish } from './useSaveWish';
import { useWishForm } from './useWishForm';
import { WishFields } from './WishFields';

// Who sees the wish is not written here, so it stays as it was.
function Fields({ wish, onSaved }: { wish: Wish; onSaved: () => void }) {
  const { t } = useTranslation();
  const form = useWishForm(wishFormOf(wish));
  const { save, saving, settled, error } = useSaveWish(wish, onSaved);

  const submit = () => {
    const fields = form.read();
    // Only what was changed: the form may have opened on a wish that has moved on since.
    if (fields) save(changedFields(form.start, form.values, fields));
  };

  return (
    <>
      <WishFields form={form} disabled={settled} onSubmit={submit} />
      {error && <Notice kind="error" text={t(errorKey(error))} />}
      <Button label={t('wishForm.save')} loading={saving} onPress={submit} />
      <DiscardGuard active={form.changed && !settled} />
    </>
  );
}

export function EditWishScreen({ wishId }: { wishId?: string }) {
  const { t } = useTranslation();
  const goBack = useGoBack();

  return (
    <Screen title={t('wish.editTitle')} onBack={goBack}>
      {/* What is typed belongs to one wish: another gets a form of its own. */}
      <OwnWish wishId={wishId}>
        {(wish) => <Fields key={wish.id} wish={wish} onSaved={goBack} />}
      </OwnWish>
    </Screen>
  );
}
