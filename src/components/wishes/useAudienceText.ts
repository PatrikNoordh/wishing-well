import type { LucideIcon } from 'lucide-react-native';
import Eye from 'lucide-react-native/icons/eye';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import Link from 'lucide-react-native/icons/link';
import Lock from 'lucide-react-native/icons/lock';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import Users from 'lucide-react-native/icons/users';
import { useTranslation } from 'react-i18next';

import type { Audience, ListLine } from '@/lib/audience';
import { AUDIENCE_NAMES_SHOWN } from '@/lib/constants';

// Sharing icons are fixed by the design system.
export const SHARING_ICONS: Record<Audience['kind'] | ListLine['kind'], LucideIcon> = {
  onlyMe: Lock,
  contacts: Eye,
  people: Users,
  link: Link,
  contactsAndLink: Link,
  peopleAndLink: Link,
  // Others see some of its wishes, though the list itself is not shared.
  notShared: Eye,
  checking: RefreshCw,
  unknown: CircleAlert,
};

/** An audience in words: on the glass label of a wish, and in the sharing line of a list. */
export function useAudienceText() {
  const { t } = useTranslation();

  const names = (all: string[]) => {
    const shown = all.slice(0, AUDIENCE_NAMES_SHOWN).join(', ');
    const rest = all.length - AUDIENCE_NAMES_SHOWN;
    return rest > 0 ? t('audience.more', { names: shown, count: rest }) : shown;
  };

  // What a sentence about an audience has to be told.
  const values = (audience: Audience) => ({
    names: 'names' in audience ? names(audience.names) : '',
  });

  const short = (audience: Audience) => {
    switch (audience.kind) {
      case 'onlyMe':
        return t('audience.onlyMe');
      case 'contacts':
        return t('audience.everyone');
      case 'people':
        return names(audience.names);
      case 'link':
        return t('audience.link');
      // The link first: a label that is too long is cut at its end, and names say so there.
      case 'contactsAndLink':
        return t('audience.linkAndEveryone');
      case 'peopleAndLink':
        return t('audience.linkAndPeople', values(audience));
      case 'checking':
        return t('audience.checking');
      case 'unknown':
        return t('audience.unknown');
    }
  };

  // A screen reader has room for the whole of it.
  const spoken = (audience: Audience) =>
    audience.kind === 'contactsAndLink' || audience.kind === 'peopleAndLink'
      ? t(`audience.spoken.${audience.kind}`, values(audience))
      : short(audience);

  // What saving a new wish will mean, told before it happens.
  const onSave = (audience: Audience) => t(`add.whenSaved.${audience.kind}`, values(audience));

  return {
    names,
    values,
    onSave,
    // The button on a card: among many cards it has to say which wish it is for.
    openLabel: (audience: Audience, title: string) =>
      t('audience.open', { title, who: spoken(audience) }),
    label: (audience: Audience) => ({
      icon: SHARING_ICONS[audience.kind],
      text: short(audience),
      accessibilityLabel: t('audience.label', { who: spoken(audience) }),
    }),
    sharing: (line: ListLine) => ({
      icon: SHARING_ICONS[line.kind],
      text:
        line.kind === 'notShared'
          ? t('sharing.notShared')
          : t(`sharing.${line.kind}`, values(line)),
    }),
  };
}
