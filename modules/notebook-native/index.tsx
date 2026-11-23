import { requireNativeView, requireOptionalNativeModule, type EventSubscription } from 'expo';
import { forwardRef, type ComponentType, type Ref } from 'react';
import { Platform, View, type ViewProps } from 'react-native';

export type ToolKind = 'pen' | 'pencil' | 'marker' | 'eraser' | 'pixelEraser' | 'lasso';
export type CanvasTool = { kind: ToolKind; color: string; width: number };

export type DrawingChangeEvent = { drawing: string; isEmpty: boolean; bottom: number };
export type PencilActionEvent = { action: 'tap' | 'squeeze' };

export type PencilCanvasProps = ViewProps & {
  /** Changing `key` swaps the canvas content to `drawing`. */
  page: { key: string; drawing: string | null };
  tool: CanvasTool;
  fingerDrawing?: boolean;
  onDrawingChange?: (e: { nativeEvent: DrawingChangeEvent }) => void;
  onPencilAction?: (e: { nativeEvent: PencilActionEvent }) => void;
};

export type PencilCanvasHandle = {
  undo(): Promise<void>;
  redo(): Promise<void>;
  getDrawing(): Promise<string>;
};

export type AssistantAvailability = {
  available: boolean;
  reason: null | 'deviceNotEligible' | 'appleIntelligenceNotEnabled' | 'modelNotReady' | 'osTooOld' | 'unknown' | 'noNativeModule';
};

type NativeModuleShape = {
  recognizeDrawingText(drawing: string): Promise<string>;
  recognizeImageText(uri: string): Promise<string>;
  liftSubject(imageUri: string, outputUri: string): Promise<{ width: number; height: number }>;
  drawingToSticker(drawing: string, outputUri: string): Promise<{ width: number; height: number }>;
  assistantAvailability(): AssistantAvailability;
  resetAssistant(conversationId: string): void;
  askAssistant(conversationId: string, requestId: string, prompt: string): Promise<string>;
  addListener(event: 'onAssistantText', cb: (e: { requestId: string; text: string }) => void): EventSubscription;
};

const Native = requireOptionalNativeModule<NativeModuleShape>('NotebookNative');

export const hasNativeModule = Native !== null;

const NativeCanvas: ComponentType<PencilCanvasProps & { ref?: Ref<PencilCanvasHandle> }> | null =
  Platform.OS === 'ios' && Native ? requireNativeView('NotebookNative') : null;

export const PencilCanvas = forwardRef<PencilCanvasHandle, PencilCanvasProps>(function PencilCanvas(props, ref) {
  if (!NativeCanvas) return <View style={props.style} pointerEvents="none" />;
  return <NativeCanvas {...props} ref={ref} />;
});

export async function recognizeDrawingText(drawing: string): Promise<string> {
  return Native ? Native.recognizeDrawingText(drawing) : '';
}

export async function recognizeImageText(uri: string): Promise<string> {
  return Native ? Native.recognizeImageText(uri) : '';
}

/** Cuts the subject out of a photo and writes a transparent PNG sticker to `outputUri`. */
export async function liftSubject(imageUri: string, outputUri: string): Promise<{ width: number; height: number }> {
  if (!Native) throw new Error('Bu özellik yalnızca iPad uygulamasında çalışır.');
  return Native.liftSubject(imageUri, outputUri);
}

/** Renders a PencilKit drawing as a transparent PNG sticker at `outputUri`. */
export async function drawingToSticker(drawing: string, outputUri: string): Promise<{ width: number; height: number }> {
  if (!Native) throw new Error('Bu özellik yalnızca iPad uygulamasında çalışır.');
  return Native.drawingToSticker(drawing, outputUri);
}

export function assistantAvailability(): AssistantAvailability {
  return Native ? Native.assistantAvailability() : { available: false, reason: 'noNativeModule' };
}

export function resetAssistant(conversationId: string): void {
  Native?.resetAssistant(conversationId);
}

/** Streams partial answers to `onText` (full text so far) and resolves with the final answer. */
export async function askAssistant(
  conversationId: string,
  prompt: string,
  onText: (text: string) => void,
): Promise<string> {
  if (!Native) throw new Error('Apple Intelligence bu cihazda kullanılamıyor.');
  const requestId = Math.random().toString(36).slice(2);
  const sub = Native.addListener('onAssistantText', (e) => {
    if (e.requestId === requestId) onText(e.text);
  });
  try {
    return await Native.askAssistant(conversationId, requestId, prompt);
  } finally {
    sub.remove();
  }
}
