import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';

import type { Block, BlockStyle } from '@/db/types';
import { parseJson } from '@/db/types';
import { importImage, imageUri } from '@/storage/images';
import { colors } from '@/theme';

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A voice note on the page: play / pause and progress. */
export function AudioBlock({ block }: { block: Block }) {
  const player = useAudioPlayer(imageUri(block.content));
  const status = useAudioPlayerStatus(player);
  const style = parseJson<BlockStyle>(block.style, {});
  const duration = status.duration || style.duration || 0;
  const progress = duration ? Math.min(1, status.currentTime / duration) : 0;

  const toggle = () => {
    if (status.playing) {
      player.pause();
      return;
    }
    if (status.didJustFinish || (duration && status.currentTime >= duration - 0.05)) player.seekTo(0);
    player.play();
  };

  return (
    <View
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 10,
        borderRadius: 18,
        backgroundColor: '#fff4f7',
        borderWidth: 1.5,
        borderColor: '#f3b6c6',
      }}
    >
      <Pressable
        onPress={toggle}
        hitSlop={8}
        accessibilityLabel={status.playing ? 'Duraklat' : 'Sesli notu çal'}
        style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#e8608a', alignItems: 'center', justifyContent: 'center' }}
      >
        <SymbolView name={status.playing ? 'pause.fill' : 'play.fill'} size={16} tintColor="#fff" />
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: '#f6d3dd', overflow: 'hidden' }}>
          <View style={{ width: `${progress * 100}%`, height: 4, backgroundColor: '#e8608a' }} />
        </View>
        <Text style={{ color: '#a04466', fontSize: 12, fontVariant: ['tabular-nums'] }}>
          {status.playing || status.currentTime > 0 ? `${formatDuration(status.currentTime)} / ` : ''}
          {formatDuration(duration)}
        </Text>
      </View>
      <SymbolView name="waveform" size={18} tintColor="#e8608a" />
    </View>
  );
}

type RecorderProps = {
  visible: boolean;
  /** Called with the stored file name and length in seconds. */
  onDone: (file: string, duration: number) => void;
  onClose: () => void;
};

/** Record a voice note; it is placed on the current page when finished. */
export function AudioRecorderSheet({ visible, onDone, onClose }: RecorderProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible ? <RecorderBody onDone={onDone} onClose={onClose} /> : null}
    </Modal>
  );
}

function RecorderBody({ onDone, onClose }: Omit<RecorderProps, 'visible'>) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 200);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Mikrofon izni yok', "Ayarlar › Pelin'in Defteri bölümünden mikrofona izin verebilirsin.");
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const stop = async () => {
    setBusy(true);
    try {
      const seconds = state.durationMillis / 1000;
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!recorder.uri) throw new Error('Kayıt bulunamadı.');
      const file = await importImage(recorder.uri);
      onDone(file, seconds);
    } catch (e) {
      Alert.alert('Kaydedilemedi', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (state.isRecording) await recorder.stop().catch(() => {});
    onClose();
  };

  return (
    <Pressable onPress={cancel} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.2)', alignItems: 'center', justifyContent: 'center' }}>
      <Pressable
        onPress={() => {}}
        style={{ width: 340, padding: 28, gap: 18, alignItems: 'center', borderRadius: 24, backgroundColor: colors.surface, boxShadow: '0 12px 40px rgba(0,0,0,0.25)' }}
      >
        <Text style={{ color: colors.label, fontSize: 19, fontWeight: '700' }}>Sesli not</Text>
        <Text style={{ color: state.isRecording ? '#e8608a' : colors.secondaryLabel, fontSize: 40, fontWeight: '300', fontVariant: ['tabular-nums'] }}>
          {formatDuration(state.durationMillis / 1000)}
        </Text>
        <Pressable
          onPress={state.isRecording ? stop : start}
          disabled={busy}
          accessibilityLabel={state.isRecording ? 'Kaydı bitir' : 'Kaydet'}
          style={({ pressed }) => ({
            width: 84,
            height: 84,
            borderRadius: 42,
            borderWidth: 4,
            borderColor: '#f3b6c6',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed || busy ? 0.6 : 1,
          })}
        >
          <View
            style={{
              width: state.isRecording ? 32 : 62,
              height: state.isRecording ? 32 : 62,
              borderRadius: state.isRecording ? 8 : 31,
              backgroundColor: '#e8608a',
            }}
          />
        </Pressable>
        <Text style={{ color: colors.secondaryLabel, fontSize: 14 }}>
          {state.isRecording ? 'Bitirmek için dokun' : 'Kayda başlamak için dokun'}
        </Text>
      </Pressable>
    </Pressable>
  );
}
