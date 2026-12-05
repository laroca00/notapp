import { requireNativeView, requireOptionalNativeModule, type EventSubscription } from 'expo';
import { forwardRef, type ComponentType, type ReactNode, type Ref } from 'react';
import { Platform, View, type ViewProps } from 'react-native';

export type InkKind = 'pen' | 'pencil' | 'marker' | 'monoline' | 'fountain' | 'watercolor' | 'crayon';
export type ToolKind = InkKind | 'eraser' | 'pixelEraser' | 'lasso' | 'laser';
export type DashStyle = 'solid' | 'dashed' | 'dotted';
export type CanvasTool = { kind: ToolKind; color: string; width: number; dash?: DashStyle; snap?: boolean };

export type DrawingChangeEvent = { drawing: string; isEmpty: boolean; bottom: number };
export type PencilActionEvent = { action: 'tap' | 'squeeze' };
export type InkRect = { x: number; y: number; width: number; height: number };

export type PencilCanvasProps = ViewProps & {
  /** Changing `key` swaps the canvas content to `drawing`. */
  page: { key: string; drawing: string | null };
  /** Page size in drawing units; the canvas zooms so it fills the view. */
  pageSize: { width: number; height: number };
  tool: CanvasTool;
  fingerDrawing?: boolean;
  ruler?: boolean;
  onDrawingChange?: (e: { nativeEvent: DrawingChangeEvent }) => void;
  onPencilAction?: (e: { nativeEvent: PencilActionEvent }) => void;
};

export type PencilCanvasHandle = {
  undo(): Promise<void>;
  redo(): Promise<void>;
  getDrawing(): Promise<string>;
  inkBounds(): Promise<InkRect | null>;
  /** Affine transform [a, b, c, d, tx, ty] applied to every stroke, as one undo step. */
  transformInk(matrix: number[]): Promise<void>;
  clearInk(): Promise<void>;
};

export type PageSnapshotHandle = {
  snapshot(drawing: string | null, outputUri: string, scale: number): Promise<void>;
};

export type AssistantAvailability = {
  available: boolean;
  reason: null | 'deviceNotEligible' | 'appleIntelligenceNotEnabled' | 'modelNotReady' | 'osTooOld' | 'unknown' | 'noNativeModule';
};

export type AuthResult = 'success' | 'fallback' | 'cancel' | 'unavailable' | 'failed';
export type BiometryType = 'faceID' | 'touchID' | 'opticID' | 'none';

type NativeModuleShape = {
  recognizeDrawingText(drawing: string): Promise<string>;
  recognizeImageText(uri: string): Promise<string>;
  liftSubject(imageUri: string, outputUri: string): Promise<{ width: number; height: number }>;
  drawingToSticker(drawing: string, outputUri: string): Promise<{ width: number; height: number }>;
  assistantAvailability(): AssistantAvailability;
  resetAssistant(conversationId: string): void;
  askAssistant(conversationId: string, requestId: string, prompt: string): Promise<string>;
  addListener(event: 'onAssistantText', cb: (e: { requestId: string; text: string }) => void): EventSubscription;
  sha256(text: string): string;
  biometryType(): BiometryType;
  authenticate(reason: string): Promise<AuthResult>;
  makePdf(images: string[], outputUri: string, pageWidth: number): Promise<void>;
  pdfToImages(uri: string, outputDir: string, width: number): Promise<{ file: string; width: number; height: number }[]>;
  drawingImage(drawing: string, outputUri: string, width: number, height: number, scale: number): Promise<void>;
  readZipEntry(uri: string, entry: string): Promise<string>;
};

const Native = requireOptionalNativeModule<NativeModuleShape>('NotebookNative');

export const hasNativeModule = Native !== null;

const NativeCanvas: ComponentType<PencilCanvasProps & { ref?: Ref<PencilCanvasHandle> }> | null =
  Platform.OS === 'ios' && Native ? requireNativeView('NotebookNative') : null;

const NativeSnapshot: ComponentType<ViewProps & { ref?: Ref<PageSnapshotHandle>; children?: ReactNode }> | null =
  Platform.OS === 'ios' && Native ? requireNativeView('NotebookNative', 'PageSnapshotView') : null;

export const PencilCanvas = forwardRef<PencilCanvasHandle, PencilCanvasProps>(function PencilCanvas(props, ref) {
  if (!NativeCanvas) return <View style={props.style} pointerEvents="none" />;
  return <NativeCanvas {...props} ref={ref} />;
});

/** A container whose children (plus a drawing) can be rendered to a PNG. */
export const PageSnapshot = forwardRef<PageSnapshotHandle, ViewProps & { children?: ReactNode }>(
  function PageSnapshot(props, ref) {
    if (!NativeSnapshot) return <View {...props} />;
    return <NativeSnapshot {...props} ref={ref} />;
  },
);

function requireNative(): NativeModuleShape {
  if (!Native) throw new Error('Bu özellik yalnızca iPad uygulamasında çalışır.');
  return Native;
}

export async function recognizeDrawingText(drawing: string): Promise<string> {
  return Native ? Native.recognizeDrawingText(drawing) : '';
}

export async function recognizeImageText(uri: string): Promise<string> {
  return Native ? Native.recognizeImageText(uri) : '';
}

/** Cuts the subject out of a photo and writes a transparent PNG sticker to `outputUri`. */
export async function liftSubject(imageUri: string, outputUri: string): Promise<{ width: number; height: number }> {
  return requireNative().liftSubject(imageUri, outputUri);
}

/** Renders a PencilKit drawing as a transparent PNG sticker at `outputUri`. */
export async function drawingToSticker(drawing: string, outputUri: string): Promise<{ width: number; height: number }> {
  return requireNative().drawingToSticker(drawing, outputUri);
}

export function assistantAvailability(): AssistantAvailability {
  return Native ? Native.assistantAvailability() : { available: false, reason: 'noNativeModule' };
}

export function resetAssistant(conversationId: string): void {
  Native?.resetAssistant(conversationId);
}

/** Strips Expo's "Calling the '…' function has failed → Caused by:" wrapper. */
function cleanNativeMessage(message: string | undefined): string {
  if (!message) return 'Cevap alınamadı.';
  const parts = message.split(/(?:→|->)\s*Caused by:\s*/);
  return parts[parts.length - 1].trim() || 'Cevap alınamadı.';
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
  } catch (e) {
    throw new Error(cleanNativeMessage((e as Error)?.message));
  } finally {
    sub.remove();
  }
}

/** SHA-256 hex digest (PIN hashing). */
export function sha256(text: string): string {
  return requireNative().sha256(text);
}

export function biometryType(): BiometryType {
  return Native ? Native.biometryType() : 'none';
}

/** Face ID / Touch ID. "fallback" means the user asked for the PIN instead. */
export async function authenticate(reason: string): Promise<AuthResult> {
  return Native ? Native.authenticate(reason) : 'unavailable';
}

/** Builds a PDF with one page per image. */
export async function makePdf(images: string[], outputUri: string, pageWidth = 595): Promise<void> {
  return requireNative().makePdf(images, outputUri, pageWidth);
}

/** Renders every page of a PDF to a JPEG in `outputDir`. */
export async function pdfToImages(
  uri: string,
  outputDir: string,
  width: number,
): Promise<{ file: string; width: number; height: number }[]> {
  return requireNative().pdfToImages(uri, outputDir, width);
}

/** Writes the drawing (page area `width`×`height`) as a transparent PNG. */
export async function drawingImage(drawing: string, outputUri: string, width: number, height: number, scale: number): Promise<void> {
  return requireNative().drawingImage(drawing, outputUri, width, height, scale);
}

/** Reads one entry of a zip archive (.docx) as text. */
export async function readZipEntry(uri: string, entry: string): Promise<string> {
  return requireNative().readZipEntry(uri, entry);
}
