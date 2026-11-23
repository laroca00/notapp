import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { Segmented } from '@/components/settings-ui';
import type { PaperKind } from '@/db/types';
import { colors, PAGE_HEIGHT, PAGE_WIDTH } from '@/theme';
import { PAPER_COLORS, PAPER_KINDS } from './paper';
import { PaperBackground } from './paper-background';

export type PaperScope = 'page' | 'notebook' | 'new';

type Props = {
  visible: boolean;
  /** 'new' adds a page; otherwise the user can choose this page or the whole notebook. */
  mode: 'change' | 'new';
  initial: { kind: PaperKind; color: string };
  onDone: (choice: { kind: PaperKind; color: string; scope: PaperScope }) => void;
  onClose: () => void;
};

const THUMB_W = 84;

export function PaperPicker({ visible, mode, initial, onDone, onClose }: Props) {
  const [kind, setKind] = useState(initial.kind);
  const [color, setColor] = useState(initial.color);
  const [scope, setScope] = useState<'page' | 'notebook'>('page');
  // Reset the choice each time the picker opens (adjusting state during render).
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = visible ? `${mode}-${initial.kind}-${initial.color}` : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setKind(initial.kind);
      setColor(initial.color);
      setScope('page');
    }
  }

  const thumbScale = THUMB_W / PAGE_WIDTH;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' }}>
        <Pressable
          onPress={() => {}}
          style={{ width: 620, maxWidth: '94%', gap: 18, padding: 22, borderRadius: 24, borderCurve: 'continuous', backgroundColor: colors.surface }}
        >
          <Text style={{ fontSize: 20, fontWeight: '700', color: colors.label }}>
            {mode === 'new' ? 'Yeni sayfa' : 'Kâğıt'}
          </Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {PAPER_KINDS.map((k) => (
              <Pressable key={k.id} onPress={() => setKind(k.id)} accessibilityLabel={k.title} style={{ alignItems: 'center', gap: 6 }}>
                <View
                  style={{
                    width: THUMB_W,
                    height: PAGE_HEIGHT * thumbScale,
                    borderRadius: 6,
                    overflow: 'hidden',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.18)',
                    outlineColor: colors.tint,
                    outlineWidth: k.id === kind ? 3 : 0,
                    outlineOffset: 2,
                  }}
                >
                  <View style={{ width: PAGE_WIDTH, height: PAGE_HEIGHT, transformOrigin: 'top left', transform: [{ scale: thumbScale }] }}>
                    <PaperBackground kind={k.id} color={color} />
                  </View>
                </View>
                <Text style={{ fontSize: 12, color: k.id === kind ? colors.tint : colors.secondaryLabel, fontWeight: '600' }}>{k.title}</Text>
              </Pressable>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            {PAPER_COLORS.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => setColor(c.id)}
                accessibilityLabel={c.title}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: c.id,
                  borderWidth: 1,
                  borderColor: colors.separator,
                  outlineColor: colors.tint,
                  outlineWidth: c.id === color ? 3 : 0,
                  outlineOffset: 2,
                }}
              />
            ))}
          </View>

          {mode === 'change' ? (
            <Segmented
              value={scope}
              onChange={setScope}
              options={[
                { value: 'page', label: 'Bu sayfa' },
                { value: 'notebook', label: 'Tüm defter' },
              ]}
            />
          ) : null}

          <Pressable
            onPress={() => onDone({ kind, color, scope: mode === 'new' ? 'new' : scope })}
            style={({ pressed }) => ({
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 8,
              padding: 14,
              borderRadius: 14,
              borderCurve: 'continuous',
              backgroundColor: colors.tint,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <SymbolView name={mode === 'new' ? 'plus' : 'checkmark'} size={16} weight="bold" tintColor="#fff" />
            <Text style={{ color: '#fff', fontSize: 17, fontWeight: '600' }}>{mode === 'new' ? 'Sayfa ekle' : 'Uygula'}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
