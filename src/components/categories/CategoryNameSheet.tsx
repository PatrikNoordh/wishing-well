import { useIsMutating } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/contexts/AuthContext';
import { useNotice } from '@/contexts/NoticeContext';
import { useIsInFront } from '@/hooks/useIsInFront';
import { useLeaveWhen } from '@/hooks/useLeaveWhen';
import { NameTakenError, useCreateList, useLists, useRenameList } from '@/hooks/useLists';
import { errorKey } from '@/lib/api/errors';
import type { List } from '@/lib/api/types';
import { categoryNameProblem } from '@/lib/categoryName';
import { LIST_TITLE_MAX_LENGTH, SUGGESTED_CATEGORIES } from '@/lib/constants';
import { LOCALES } from '@/lib/i18n/locale';
import { queryKeys } from '@/lib/queryKeys';
import { spacing } from '@/theme/spacing';

type CategoryNameSheetProps = {
  // The category to rename. Without one, a new category is made.
  category?: List;
  onClose: () => void;
  onCreated?: (category: List) => void;
};

export function CategoryNameSheet({ category, onClose, onCreated }: CategoryNameSheetProps) {
  const { t, i18n } = useTranslation();
  const { userId } = useAuth();
  const lists = useLists(userId);
  const create = useCreateList();
  const rename = useRenameList();
  const tell = useNotice();
  const isInFront = useIsInFront();
  const focused = useIsFocused();
  const [start] = useState(category?.title ?? '');
  const [name, setName] = useState(start);
  const [problem, setProblem] = useState<'required' | 'taken'>();
  const [saved, setSaved] = useState<List>();
  // A second press can land before the first is drawn, so the state cannot say it.
  const sending = useRef(false);
  const writing = useIsMutating({ mutationKey: queryKeys.lists(userId, userId) }) > 0;
  // While a write is on its way, or what it left is being read, the names are not settled.
  const held = writing || lists.isFetching;
  const saving = create.isPending || rename.isPending;
  const locked = saving || saved !== undefined;
  const error = create.error ?? rename.error;

  useLeaveWhen(saved !== undefined, () => {
    if (saved && !category) onCreated?.(saved);
    onClose();
  });

  const submit = () => {
    if (sending.current || held) return;
    const title = name.trim();
    // Not after a failed try: its answer may only have been lost, so the old name typed back
    // has to be written.
    if (category && !rename.isError && title === start.trim()) return onClose();
    const mainNames = LOCALES.map((locale) => i18n.getFixedT(locale)('wishes.main'));
    const found = categoryNameProblem(title, lists.data ?? [], mainNames, category?.id);
    setProblem(found);
    if (found) return;
    sending.current = true;
    // Not mutate(): its callbacks are dropped with the sheet.
    const write = category
      ? rename.mutateAsync({ listId: category.id, title })
      : create.mutateAsync(title);
    write.then(setSaved, (failure) => {
      sending.current = false;
      // Taken on another phone: said at the field, like a name that was taken before.
      if (failure instanceof NameTakenError) setProblem('taken');
      if (!isInFront()) tell(t('category.notSaved', { name: title }));
    });
  };

  const change = (value: string) => {
    // Nothing is typed or chosen while the name is on its way: it would be lost.
    if (sending.current) return;
    setName(value);
    setProblem(undefined);
  };

  const suggesting = !category && lists.data?.every((list) => list.is_main);

  return (
    <Sheet
      visible={focused}
      title={category ? t('category.renameTitle', { name: start }) : t('category.new')}
      onClose={onClose}
    >
      {suggesting && (
        <View style={styles.suggestions}>
          {SUGGESTED_CATEGORIES.map((key) => {
            const suggestion = t(`category.suggestions.${key}`);
            return (
              <Chip
                key={key}
                label={suggestion}
                selected={name === suggestion}
                onPress={() => change(suggestion)}
              />
            );
          })}
        </View>
      )}
      <TextField
        label={t('category.nameLabel')}
        value={name}
        onChangeText={change}
        editable={!locked}
        error={problem && t(`category.name.${problem}`)}
        maxLength={LIST_TITLE_MAX_LENGTH}
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      {error && !(error instanceof NameTakenError) && (
        <Notice kind="error" text={t(errorKey(error))} />
      )}
      <Button
        label={t('wishForm.save')}
        loading={saving}
        disabled={!saving && held}
        onPress={submit}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
});
