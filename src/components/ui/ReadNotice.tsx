import { useTranslation } from 'react-i18next';

import { ApiError, errorKey } from '@/lib/api/errors';

import { Notice } from './Notice';

// What was loaded before stays on screen, with a note that it may be old.
export function ReadNotice({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  const offline = error instanceof ApiError && error.code === 'network';

  return (
    <Notice
      kind={offline ? 'quiet' : 'error'}
      text={offline ? t('states.offline') : t(errorKey(error))}
      action={{ label: t('actions.retry'), onPress: onRetry }}
    />
  );
}
