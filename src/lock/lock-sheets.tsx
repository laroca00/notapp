import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { authenticate, biometryType } from 'notebook-native';

import { usePreferences } from '@/hooks/use-preferences';
import { colors } from '@/theme';
import { LockSticker } from './lock-sticker';
import { hasPin, setPin, verifyPin } from './pin';

export const PIN_LENGTH = 4;

function useShake() {
  const x = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const shake = () => {
    x.set(withSequence(
      withTiming(-14, { duration: 50 }),
      withTiming(14, { duration: 50 }),
      withTiming(-10, { duration: 50 }),
      withTiming(10, { duration: 50 }),
      withTiming(0, { duration: 50 }),
    ));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  };
  return { style, shake };
}

/** Four dots and a number pad. Calls onComplete when all digits are entered. */
function PinPad({ title, subtitle, onComplete }: { title: string; subtitle?: string; onComplete: (pin: string) => Promise<boolean> }) {
  const [pin, setPinText] = useState('');
  const { style, shake } = useShake();

  const press = async (d: string) => {
    if (pin.length >= PIN_LENGTH) return;
    Haptics.selectionAsync();
    const next = pin + d;
    setPinText(next);
    if (next.length === PIN_LENGTH) {
      const ok = await onComplete(next);
      if (!ok) {
        shake();
        setTimeout(() => setPinText(''), 260);
      }
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  return (
    <View style={{ alignItems: 'center', gap: 18 }}>
      <Text style={{ color: colors.label, fontSize: 19, fontWeight: '700' }}>{title}</Text>
      {subtitle ? <Text style={{ color: colors.secondaryLabel, fontSize: 14, textAlign: 'center' }}>{subtitle}</Text> : null}
      <Animated.View style={[{ flexDirection: 'row', gap: 18, marginVertical: 6 }, style]}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View
            key={i}
            style={{
              width: 16,
              height: 16,
              borderRadius: 8,
              borderWidth: 2,
              borderColor: '#d9963b',
              backgroundColor: i < pin.length ? '#d9963b' : 'transparent',
            }}
          />
        ))}
      </Animated.View>
      <View style={{ width: 260, flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center' }}>
        {keys.map((k, i) =>
          k === '' ? (
            <View key={i} style={{ width: 72, height: 72 }} />
          ) : (
            <Pressable
              key={i}
              onPress={() => (k === '⌫' ? setPinText((p) => p.slice(0, -1)) : press(k))}
              accessibilityLabel={k === '⌫' ? 'Sil' : k}
              style={({ pressed }) => ({
                width: 72,
                height: 72,
                borderRadius: 36,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: k === '⌫' ? 'transparent' : pressed ? colors.separator : colors.fill,
              })}
            >
              {k === '⌫' ? (
                <SymbolView name="delete.left" size={24} tintColor={colors.label} />
              ) : (
                <Text style={{ color: colors.label, fontSize: 28, fontWeight: '500' }}>{k}</Text>
              )}
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

function Card({ children, onCancel }: { children: ReactNode; onCancel: () => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(30,20,24,0.45)', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 380, padding: 28, gap: 18, alignItems: 'center', borderRadius: 28, backgroundColor: colors.surface, boxShadow: '0 16px 50px rgba(0,0,0,0.3)' }}>
        {children}
        <Pressable onPress={onCancel} hitSlop={10}>
          <Text style={{ color: colors.tint, fontSize: 16, fontWeight: '600' }}>Vazgeç</Text>
        </Pressable>
      </View>
    </View>
  );
}

type UnlockProps = {
  /** Notebook title to unlock; null hides the sheet. */
  title: string | null;
  onUnlocked: () => void;
  onCancel: () => void;
};

/** Face ID first (if allowed), then the PIN. The padlock opens before continuing. */
export function UnlockSheet({ title, onUnlocked, onCancel }: UnlockProps) {
  return (
    <Modal visible={title !== null} transparent animationType="fade" onRequestClose={onCancel}>
      {title !== null ? <UnlockBody title={title} onUnlocked={onUnlocked} onCancel={onCancel} /> : null}
    </Modal>
  );
}

function UnlockBody({ title, onUnlocked, onCancel }: { title: string; onUnlocked: () => void; onCancel: () => void }) {
  const db = useSQLiteContext();
  const { prefs } = usePreferences();
  const [open, setOpen] = useState(false);
  const bio = biometryType();

  const success = () => {
    setOpen(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(onUnlocked, 700);
  };

  const tryBiometrics = async () => {
    if (!prefs.biometricUnlock || bio === 'none') return;
    const result = await authenticate(`"${title}" defterini açmak için`);
    if (result === 'success') success();
  };

  useEffect(() => {
    (async () => {
      if (!(await hasPin(db))) {
        success();
        return;
      }
      tryBiometrics();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Card onCancel={onCancel}>
      <LockSticker size={88} open={open} />
      <Text numberOfLines={1} style={{ color: colors.secondaryLabel, fontSize: 15 }}>
        {title}
      </Text>
      <PinPad
        title={open ? 'Açıldı' : 'Bu defter kilitli'}
        subtitle="PIN'ini gir"
        onComplete={async (pin) => {
          const ok = await verifyPin(db, pin);
          if (ok) success();
          return ok;
        }}
      />
      {prefs.biometricUnlock && bio !== 'none' ? (
        <Pressable onPress={tryBiometrics} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <SymbolView name={bio === 'touchID' ? 'touchid' : 'faceid'} size={20} tintColor={colors.tint} />
          <Text style={{ color: colors.tint, fontSize: 15, fontWeight: '600' }}>{bio === 'touchID' ? 'Touch ID' : 'Face ID'} ile aç</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

type SetupProps = {
  visible: boolean;
  /** Ask for the current PIN first (changing it). */
  requireOld: boolean;
  onDone: () => void;
  onCancel: () => void;
};

/** Create (or change) the 4-digit PIN used by every locked notebook. */
export function PinSetupSheet({ visible, requireOld, onDone, onCancel }: SetupProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      {visible ? <SetupBody requireOld={requireOld} onDone={onDone} onCancel={onCancel} /> : null}
    </Modal>
  );
}

function SetupBody({ requireOld, onDone, onCancel }: Omit<SetupProps, 'visible'>) {
  const db = useSQLiteContext();
  const [step, setStep] = useState<'old' | 'new' | 'confirm'>(requireOld ? 'old' : 'new');
  const [first, setFirst] = useState('');

  return (
    <Card onCancel={onCancel}>
      <LockSticker size={70} />
      {step === 'old' ? (
        <PinPad
          key="old"
          title="Şu anki PIN"
          onComplete={async (pin) => {
            const ok = await verifyPin(db, pin);
            if (ok) setStep('new');
            return ok;
          }}
        />
      ) : step === 'new' ? (
        <PinPad
          key="new"
          title="Yeni PIN"
          subtitle="Kilitli defterleri açmak için 4 haneli bir PIN seç."
          onComplete={async (pin) => {
            setFirst(pin);
            setStep('confirm');
            return true;
          }}
        />
      ) : (
        <PinPad
          key="confirm"
          title="PIN'i tekrar gir"
          onComplete={async (pin) => {
            if (pin !== first) {
              setTimeout(() => setStep('new'), 300);
              return false;
            }
            await setPin(db, pin);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            onDone();
            return true;
          }}
        />
      )}
    </Card>
  );
}
