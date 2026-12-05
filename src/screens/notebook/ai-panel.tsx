import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { askAssistant, assistantAvailability, resetAssistant, type AssistantAvailability } from 'notebook-native';

import { Segmented } from '@/components/settings-ui';
import { colors } from '@/theme';
import { buildPrompt, QUICK_ACTIONS } from '@/utils/assistant-prompt';

type Message = { role: 'user' | 'assistant' | 'error'; text: string };

type Props = {
  notebookId: string;
  /** Height of the floating navigation bar above the panel. */
  topInset: number;
  /** Text of the page currently on screen (typed text + handwriting + photo text). */
  getPageContext: () => Promise<{ number: number; text: string } | null>;
  /** Text of every page in the notebook (for questions about all notes). */
  getNotebookContext: () => Promise<{ number: number; text: string; label: string } | null>;
  onClose: () => void;
};

const UNAVAILABLE: Record<NonNullable<AssistantAvailability['reason']>, string> = {
  deviceNotEligible: 'Bu iPad Apple Intelligence desteklemiyor (M1 veya daha yeni çip gerekir).',
  appleIntelligenceNotEnabled: 'Apple Intelligence kapalı. Ayarlar › Apple Intelligence ve Siri bölümünden açabilirsin.',
  modelNotReady: 'Apple Intelligence modeli henüz indiriliyor. Biraz sonra tekrar dene.',
  osTooOld: 'Yapay zekâ için iPadOS 26 veya daha yeni bir sürüm gerekir.',
  noNativeModule: 'Yapay zekâ bu derlemede yok.',
  unknown: 'Apple Intelligence şu an kullanılamıyor.',
};

export function AiPanel({ notebookId, topInset, getPageContext, getNotebookContext, onClose }: Props) {
  const availability = useMemo(() => assistantAvailability(), []);
  const conversationId = `nb-${notebookId}`;
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [scope, setScope] = useState<'page' | 'notebook' | 'none'>('page');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => () => resetAssistant(conversationId), [conversationId]);

  const send = async (question: string, forced?: 'page' | 'notebook' | 'none') => {
    const use = forced ?? scope;
    const q = question.trim();
    if (!q || busy) return;
    setInput('');
    setBusy(true);
    setMessages((m) => [...m, { role: 'user', text: q }, { role: 'assistant', text: '' }]);
    try {
      const page = use === 'page' ? await getPageContext() : use === 'notebook' ? await getNotebookContext() : null;
      await askAssistant(conversationId, buildPrompt(q, page), (text) => {
        setMessages((m) => [...m.slice(0, -1), { role: 'assistant', text }]);
      });
    } catch (e) {
      const msg = (e as Error).message || 'Cevap alınamadı.';
      setMessages((m) => [...m.slice(0, -1), { role: 'error', text: msg }]);
      // A failed or overflowing session is not reusable; start fresh next time.
      resetAssistant(conversationId);
    } finally {
      setBusy(false);
    }
  };

  const clear = () => {
    resetAssistant(conversationId);
    setMessages([]);
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={{
        width: 380,
        paddingTop: topInset,
        backgroundColor: colors.surface,
        borderLeftWidth: 0.5,
        borderLeftColor: colors.separator,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 10 }}>
        <SymbolView name="sparkles" size={20} tintColor={colors.tint} />
        <Text style={{ flex: 1, color: colors.label, fontSize: 17, fontWeight: '600' }}>Sor</Text>
        {messages.length > 0 ? (
          <Pressable onPress={clear} hitSlop={8} accessibilityLabel="Sohbeti temizle">
            <SymbolView name="trash" size={18} tintColor={colors.secondaryLabel} />
          </Pressable>
        ) : null}
        <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Kapat">
          <SymbolView name="xmark.circle.fill" size={22} tintColor={colors.tertiaryLabel} />
        </Pressable>
      </View>

      {!availability.available ? (
        <View style={{ padding: 20, gap: 8 }}>
          <Text style={{ color: colors.label, fontSize: 16, fontWeight: '600' }}>Yapay zekâ kullanılamıyor</Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
            {UNAVAILABLE[availability.reason ?? 'unknown']}
          </Text>
        </View>
      ) : (
        <>
          <ScrollView
            ref={scroll}
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
          >
            {messages.length === 0 ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
                  Merak ettiğini sor. Cevaplar cihazında, Apple Intelligence ile üretilir; notların hiçbir yere gönderilmez.
                </Text>
                {QUICK_ACTIONS.map((a) => (
                  <Pressable
                    key={a.label}
                    onPress={() => {
                      setScope('page');
                      send(a.prompt, 'page');
                    }}
                    style={({ pressed }) => ({
                      padding: 12,
                      borderRadius: 12,
                      borderCurve: 'continuous',
                      backgroundColor: colors.fill,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Text style={{ color: colors.label, fontSize: 15 }}>{a.label}</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              messages.map((m, i) => (
                <View
                  key={i}
                  style={{
                    alignSelf: m.role === 'user' ? 'flex-end' : 'stretch',
                    maxWidth: m.role === 'user' ? '85%' : '100%',
                    padding: m.role === 'user' ? 12 : 0,
                    borderRadius: 14,
                    borderCurve: 'continuous',
                    backgroundColor: m.role === 'user' ? colors.tint : 'transparent',
                  }}
                >
                  <Text
                    selectable
                    style={{
                      color: m.role === 'user' ? '#fff' : m.role === 'error' ? colors.destructive : colors.label,
                      fontSize: 16,
                      lineHeight: 23,
                    }}
                  >
                    {m.text || '…'}
                  </Text>
                </View>
              ))
            )}
          </ScrollView>

          <View style={{ padding: 12, gap: 10, borderTopWidth: 0.5, borderTopColor: colors.separator }}>
            <Segmented
              value={scope}
              onChange={setScope}
              options={[
                { value: 'page', label: 'Bu sayfa' },
                { value: 'notebook', label: 'Tüm defter' },
                { value: 'none', label: 'Notsuz' },
              ]}
            />
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <TextInput
                value={input}
                onChangeText={setInput}
                placeholder="Bir şey sor…"
                placeholderTextColor={colors.tertiaryLabel}
                multiline
                onSubmitEditing={() => send(input)}
                submitBehavior="submit"
                returnKeyType="send"
                style={{
                  flex: 1,
                  maxHeight: 120,
                  fontSize: 16,
                  color: colors.label,
                  backgroundColor: colors.fill,
                  borderRadius: 18,
                  borderCurve: 'continuous',
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                }}
              />
              <Pressable
                onPress={() => send(input)}
                disabled={busy || !input.trim()}
                accessibilityLabel="Gönder"
                style={{ opacity: busy || !input.trim() ? 0.35 : 1 }}
              >
                <SymbolView name="arrow.up.circle.fill" size={34} tintColor={colors.tint} />
              </Pressable>
            </View>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
