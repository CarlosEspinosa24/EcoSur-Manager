import { useState } from 'react';
import { Row, Button } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { errorMessage } from '@/lib/api';
import { openPdf, sharePdf } from '@/lib/documents';

/** Botones "Ver PDF" y "Compartir" (WhatsApp, correo, etc.) para cualquier documento. */
export function DocumentActions({ path, filename }: { path: string; filename: string }) {
  const [busy, setBusy] = useState<'open' | 'share' | null>(null);
  const run = async (kind: 'open' | 'share') => {
    setBusy(kind);
    try {
      await (kind === 'open' ? openPdf(path, filename) : sharePdf(path, filename));
    } catch (e) {
      showError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Row>
      <Button title="Ver PDF" icon="document-outline" variant="secondary" style={{ flex: 1 }} loading={busy === 'open'} disabled={!!busy} onPress={() => void run('open')} />
      <Button title="Compartir" icon="share-social-outline" style={{ flex: 1 }} loading={busy === 'share'} disabled={!!busy} onPress={() => void run('share')} />
    </Row>
  );
}
