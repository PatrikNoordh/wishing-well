import type { LucideIcon } from 'lucide-react-native';
import Eye from 'lucide-react-native/icons/eye';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import Link from 'lucide-react-native/icons/link';
import Lock from 'lucide-react-native/icons/lock';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import Users from 'lucide-react-native/icons/users';
import { useTranslation } from 'react-i18next';

import type { Audience } from '@/lib/audience';
import { AUDIENCE_NAMES_SHOWN } from '@/lib/constants';

// Sharing icons are fixed by the design system.
const ICONS: Record<Audience['kind'], LucideIcon> = {
  onlyMe: Lock,
  contacts: Eye,
  people: Users,
  link: Link,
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
      case 'checking':
        return t('audience.checking');
      case 'unknown':
        return t('audience.unknown');
    }
  };

  // What saving a new wish will mean, told before it happens.
  const onSave = (audience: Audience) =>
    audience.kind === 'people'
      ? t('add.whenSaved.people', { names: names(audience.names) })
      : t(`add.whenSaved.${audience.kind}`);

  return {
    names,
    onSave,
    label: (audience: Audience) => ({
      icon: ICONS[audience.kind],
      text: short(audience),
      accessibilityLabel: t('audience.label', { who: short(audience) }),
    }),
    sharing: (audience: Audience) => ({
      icon: ICONS[audience.kind],
      text:
        audience.kind === 'people'
          ? t('sharing.people', { names: names(audience.names) })
          : t(`sharing.${audience.kind}`),
    }),
  };
}
