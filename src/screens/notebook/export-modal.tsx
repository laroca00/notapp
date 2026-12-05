import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Alert, Modal, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { makePdf, PageSnapshot, type PageSnapshotHandle } from 'notebook-native';

import { listBlocks } from '@/db/notebooks';
import type { Block, Page, PaperKind } from '@/db/types';
import { buildDocx, type DocxPage } from '@/export/docx';
import { PaperBackground } from '@/paper/paper-background';
import { pageHeight } from '@/paper/page-size';
import { paperTones } from '@/paper/paper';
import { imageUri } from '@/storage/images';
import { colors, PAGE_WIDTH } from '@/theme';
import { BlockContent } from './page-view';

export type ExportJob = { format: 'pdf' | 'docx'; pages: Page[]; title: string };

type Props = {
  job: ExportJob | null;
  getDrawing: (page: Page) => string | null;
  paperOf: (page: Page) => { kind: PaperKind; color: string };
  onClose: () => void;
};

const SCALE = 2;

function safeName(title: string): string {
  return (title.trim() || 'Defter').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60);
}

/** Renders each page to an image, then builds a PDF or Word file and opens the share sheet. */
export function ExportModal({ job, getDrawing, paperOf, onClose }: Props) {
  return (
    <Modal visible={!!job} transparent animationType="fade" onRequestClose={onClose}>
      {job ? <ExportRun job={job} getDrawing={getDrawing} paperOf={paperOf} onClose={onClose} /> : null}
    </Modal>
  );
}

function ExportRun({ job, getDrawing, paperOf, onClose }: Props & { job: ExportJob }) {
  const db = useSQLiteContext();
  const [index, setIndex] = useState(0);
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [status, setStatus] = useState('Sayfalar hazırlanıyor…');
  const snap = useRef<PageSnapshotHandle | null>(null);
  const shots = useRef<{ uri: string; width: number; height: number; page: Page; blocks: Block[] }[]>([]);
  const cancelled = useRef(false);
  const dir = useRef<Directory | null>(null);

  const page = job.pages[index] as Page | undefined;

  useEffect(() => {
    const d = new Directory(Paths.cache, `export-${Date.now()}`);
    d.create({ intermediates: true });
    dir.current = d;
    return () => {
      cancelled.current = true;
    };
  }, []);

  // Load the page's blocks, give images a moment to decode, then take the snapshot.
  useEffect(() => {
    if (!page) return;
    let alive = true;
    listBlocks(db, page.id).then(async (b) => {
      if (!alive) return;
      setBlocks(b);
      const heavy = !!page.background || b.some((x) => x.type === 'image' || x.type === 'sticker');
      await new Promise((r) => setTimeout(r, heavy ? 900 : 300));
      if (!alive || cancelled.current || !dir.current) return;
      try {
        const file = new File(dir.current, `page-${index + 1}.png`);
        await snap.current?.snapshot(getDrawing(page), file.uri, SCALE);
        shots.current.push({ uri: file.uri, width: PAGE_WIDTH * SCALE, height: pageHeight(page.size) * SCALE, page, blocks: b });
        setIndex((i) => i + 1);
      } catch (e) {
        Alert.alert('Dışa aktarılamadı', (e as Error).message);
        onClose();
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, page?.id]);

  // All pages rendered: build the file and share it.
  useEffect(() => {
    if (page || cancelled.current || !dir.current) return;
    let alive = true;
    (async () => {
      try {
        const name = safeName(job.title);
        let out: File;
        if (job.format === 'pdf') {
          setStatus('PDF oluşturuluyor…');
          out = new File(dir.current!, `${name}.pdf`);
          await makePdf(
            shots.current.map((s) => s.uri),
            out.uri,
            595,
          );
        } else {
          setStatus('Word belgesi oluşturuluyor…');
          const pages: DocxPage[] = [];
          for (const [i, s] of shots.current.entries()) {
            const fresh = await db.getFirstAsync<{ ocr_text: string }>('SELECT ocr_text FROM pages WHERE id = ?', [s.page.id]);
            const typed = [...s.blocks]
              .sort((a, b) => a.y - b.y || a.x - b.x)
              .map((b) => (b.type === 'text' ? b.content : b.type === 'shape' ? '' : b.ocr_text))
              .filter((t) => t.trim());
            const handwriting = fresh?.ocr_text?.trim();
            pages.push({
              title: `Sayfa ${i + 1}`,
              image: { data: await new File(s.uri).bytes(), width: s.width, height: s.height },
              paragraphs: [...typed, ...(handwriting ? [`El yazısı: ${handwriting}`] : [])],
            });
          }
          out = new File(dir.current!, `${name}.docx`);
          await out.write(buildDocx(job.title, pages));
        }
        if (!alive) return;
        setStatus('Hazır');
        await Sharing.shareAsync(out.uri, {
          mimeType: job.format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          UTI: job.format === 'pdf' ? 'com.adobe.pdf' : 'org.openxmlformats.wordprocessingml.document',
          dialogTitle: job.title,
        });
      } catch (e) {
        Alert.alert('Dışa aktarılamadı', (e as Error).message);
      } finally {
        if (alive) onClose();
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const paperInfo = page ? paperOf(page) : null;
  const h = page ? pageHeight(page.size) : 0;

  return (
    <View style={{ flex: 1 }}>
      {page && paperInfo ? (
        // Rendered at full size under the opaque progress cover; only the snapshot sees it.
        <PageSnapshot ref={snap} collapsable={false} style={{ position: 'absolute', left: 0, top: 0, width: PAGE_WIDTH, height: h, backgroundColor: paperInfo.color, overflow: 'hidden' }}>
          <PaperBackground kind={paperInfo.kind} color={paperInfo.color} height={h} />
          {page.background ? <Image source={{ uri: imageUri(page.background) }} style={{ position: 'absolute', inset: 0 }} contentFit="fill" /> : null}
          {(blocks ?? []).map((b) => (
            <View
              key={b.id}
              style={{ position: 'absolute', left: b.x, top: b.y, width: b.w, minHeight: b.h, transform: [{ rotate: `${b.rotation}deg` }] }}
            >
              <BlockContent block={b} editing={false} darkPaper={paperTones(paperInfo.color).dark} />
            </View>
          ))}
        </PageSnapshot>
      ) : null}
      <View style={{ position: 'absolute', inset: 0, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <SymbolView name={job.format === 'pdf' ? 'doc.richtext' : 'doc.text'} size={56} tintColor={colors.tint} />
        <ActivityIndicator size="large" />
        <Text style={{ color: colors.label, fontSize: 18, fontWeight: '600' }}>
          {page ? `Sayfa ${index + 1} / ${job.pages.length}` : status}
        </Text>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>{job.format === 'pdf' ? 'PDF' : 'Word (.docx)'}</Text>
        <Pressable
          onPress={() => {
            cancelled.current = true;
            onClose();
          }}
          style={{ paddingHorizontal: 22, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.fill }}
        >
          <Text style={{ color: colors.tint, fontSize: 16, fontWeight: '600' }}>Vazgeç</Text>
        </Pressable>
      </View>
    </View>
  );
}
