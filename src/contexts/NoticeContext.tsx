import { createContext, useContext, useState, type PropsWithChildren } from 'react';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Toast, type ToastProps } from '@/components/ui/Toast';
import { spacing } from '@/theme/spacing';

type Tell = (message: string, tone?: NonNullable<ToastProps['toast']>['tone']) => void;

const NoticeContext = createContext<Tell | null>(null);

// A toast over whatever screen is up, for what ends when its own screen is not in front. It lies
// inside AuthProvider, so it lasts as long as the session: a message from an old one has
// nowhere to go.
export function NoticeProvider({ children }: PropsWithChildren) {
  const [toast, setToast] = useState<ToastProps['toast']>(null);

  return (
    <NoticeContext value={(message, tone = 'error') => setToast({ message, tone })}>
      <View style={styles.fill}>
        {children}
        {toast && (
          <SafeAreaView edges={['bottom']} pointerEvents="box-none" style={styles.over}>
            <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={styles.fill}>
              <View pointerEvents="box-none" style={[styles.fill, styles.aboveTabBar]}>
                <Toast toast={toast} onDismiss={() => setToast(null)} />
              </View>
            </KeyboardAvoidingView>
          </SafeAreaView>
        )}
      </View>
    </NoticeContext>
  );
}

/** Tells the signed-in person something, wherever they are. As an error unless said otherwise. */
export function useNotice() {
  const tell = useContext(NoticeContext);
  if (!tell) throw new Error('useNotice needs a NoticeProvider');
  return tell;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  over: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  // Keeps the toast clear of the tab bar on the screens that have one.
  aboveTabBar: { marginBottom: spacing.space16 },
});
