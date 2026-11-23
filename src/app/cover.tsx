import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { createNotebook, getNotebook, updateNotebook } from '@/db/notebooks';
import { colors, coverColors } from '@/theme';

export default function CoverRoute() {
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [title, setTitle] = useState('');
  const [coverText, setCoverText] = useState('');
  const [coverColor, setCoverColor] = useState(coverColors[0]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    getNotebook(db, id).then((nb) => {
      if (!nb) return;
      setTitle(nb.title);
      setCoverText(nb.cover_text);
      setCoverColor(nb.cover_color);
    });
  }, [db, id]);

  const save = async () => {
    setSaving(true);
    try {
      const input = { title, coverText, coverColor };
      if (id) {
        await updateNotebook(db, id, input);
        router.back();
      } else {
        const newId = await createNotebook(db, input);
        router.replace(`/notebook/${newId}`);
      }
    } catch (e) {
      setSaving(false);
      Alert.alert('Kaydedilemedi', (e as Error).message);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: id ? 'Kapağı düzenle' : 'Yeni defter',
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={10}>
              <Text style={{ color: colors.tint, fontSize: 17 }}>Vazgeç</Text>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable onPress={save} disabled={saving} hitSlop={10} testID="cover-save">
              <Text style={{ color: colors.tint, fontSize: 17, fontWeight: '600', opacity: saving ? 0.4 : 1 }}>
                {id ? 'Kaydet' : 'Oluştur'}
              </Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ padding: 24, gap: 24, flexDirection: 'row', flexWrap: 'wrap' }}
      >
        <View
          style={{
            width: 200,
            height: 260,
            backgroundColor: coverColor,
            borderRadius: 14,
            borderTopLeftRadius: 4,
            borderBottomLeftRadius: 4,
            borderCurve: 'continuous',
            padding: 18,
            paddingLeft: 26,
            gap: 8,
            boxShadow: '0 6px 16px rgba(0,0,0,0.18)',
          }}
        >
          <Text numberOfLines={3} style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>
            {title || 'Defter adı'}
          </Text>
          <Text numberOfLines={7} style={{ color: 'rgba(255,255,255,0.82)', fontSize: 14, lineHeight: 19 }}>
            {coverText || 'Bu defterde ne var?'}
          </Text>
        </View>

        <View style={{ flex: 1, minWidth: 280, gap: 20 }}>
          <Field label="Ad">
            <TextInput
              value={title}
              onChangeText={setTitle}
              testID="cover-title"
              placeholder="Örn. Kimya 11"
              placeholderTextColor={colors.tertiaryLabel}
              autoFocus={!id}
              returnKeyType="next"
              style={inputStyle}
            />
          </Field>
          <Field label="Kapak yazısı">
            <TextInput
              value={coverText}
              onChangeText={setCoverText}
              testID="cover-text"
              placeholder="Bu defterde ne olduğunu yaz: konular, dönem, ders…"
              placeholderTextColor={colors.tertiaryLabel}
              multiline
              style={[inputStyle, { minHeight: 110, textAlignVertical: 'top' }]}
            />
          </Field>
          <Field label="Renk">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {coverColors.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setCoverColor(c)}
                  accessibilityLabel={`Renk ${c}`}
                  accessibilityState={{ selected: c === coverColor }}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: c,
                    outlineColor: colors.tint,
                    outlineWidth: c === coverColor ? 3 : 0,
                    outlineOffset: 2,
                  }}
                />
              ))}
            </View>
          </Field>
        </View>
      </ScrollView>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: '600' }}>{label}</Text>
      {children}
    </View>
  );
}

const inputStyle = {
  backgroundColor: colors.surface,
  color: colors.label,
  fontSize: 17,
  padding: 14,
  borderRadius: 12,
  borderCurve: 'continuous' as const,
};
