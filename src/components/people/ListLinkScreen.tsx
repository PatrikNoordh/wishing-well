import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { Empty, ErrorState, Loading } from '@/components/States';
import { DismissTo } from '@/components/ui/DismissTo';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/contexts/AuthContext';
import { useGoBack } from '@/hooks/useGoBack';
import { useOpenListLink } from '@/hooks/useOpenListLink';
import { ApiError, errorKey } from '@/lib/api/errors';

import { PersonScreen } from './PersonScreen';

// A list opened from a link: the link is recorded first, and then the list can be read.
export function ListLinkScreen({ code }: { code: string }) {
  const { t } = useTranslation();
  const { userId } = useAuth();
  const goBack = useGoBack();
  const { mutate, data, error } = useOpenListLink();

  useEffect(() => mutate(code), [mutate, code]);

  if (data) {
    // My own link leads to my own list, where no reservation is ever shown.
    return data.owner_id === userId ? (
      <DismissTo href={{ pathname: '/', params: { category: data.list_id } }} />
    ) : (
      <PersonScreen personId={data.owner_id} listId={data.list_id} />
    );
  }

  const body = () => {
    if (!error) return <Loading />;
    // One answer for every reason, and nothing to try again.
    return error instanceof ApiError && error.code === 'link_not_found' ? (
      <Empty text={t(errorKey(error))} />
    ) : (
      <ErrorState text={t(errorKey(error))} onRetry={() => mutate(code)} />
    );
  };

  return <Screen onBack={goBack}>{body()}</Screen>;
}
