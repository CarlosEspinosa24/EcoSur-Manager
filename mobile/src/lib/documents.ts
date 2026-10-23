import { Directory, File, Paths } from 'expo-file-system';
import { startActivityAsync } from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { ApiError, freshAccessToken } from './api';
import { API_URL } from './config';

/**
 * Descarga un archivo protegido (PDF o CSV, con el token de sesión) a la caché del teléfono.
 * El archivo queda solo en el almacenamiento privado de la app.
 */
export async function downloadFile(path: string, filename: string): Promise<File> {
  const token = await freshAccessToken();
  if (!token) throw new ApiError(401, 'AUTH_REQUIRED', 'Inicia sesión nuevamente.');

  const dir = new Directory(Paths.cache, 'documents');
  dir.create({ idempotent: true, intermediates: true });
  const target = new File(dir, filename);
  if (target.exists) target.delete();

  try {
    const task = File.createDownloadTask(`${API_URL}${path}`, target, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const file = await task.downloadAsync();
    if (!file) throw new Error('Descarga interrumpida');
    return file;
  } catch {
    throw new ApiError(0, 'DOWNLOAD_FAILED', 'No se pudo descargar el documento. Revisa tu conexión.');
  }
}

/**
 * Versión web (solo pruebas de desarrollo): descarga con el token y abre el archivo
 * en una pestaña nueva (PDF) o lo guarda (CSV).
 */
async function openInBrowser(path: string, filename: string, download: boolean) {
  const token = await freshAccessToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ApiError(0, 'DOWNLOAD_FAILED', 'No se pudo descargar el documento. Revisa tu conexión.');
  }
  if (!res.ok) throw new ApiError(res.status, 'DOWNLOAD_FAILED', 'No se pudo descargar el documento.');
  const url = URL.createObjectURL(await res.blob());
  if (download) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  } else {
    window.open(url, '_blank');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const isWeb = Platform.OS === 'web';

/** Abre el menú de compartir de Android (WhatsApp, correo, Drive...). */
export async function sharePdf(path: string, filename: string) {
  if (isWeb) return openInBrowser(path, filename, true);
  const file = await downloadFile(path, filename);
  if (!(await Sharing.isAvailableAsync())) {
    throw new ApiError(0, 'SHARE_UNAVAILABLE', 'Este dispositivo no permite compartir archivos.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/pdf',
    dialogTitle: `Compartir ${filename}`,
    UTI: 'com.adobe.pdf',
  });
}

/** Abre el PDF con el visor instalado en el teléfono. */
export async function openPdf(path: string, filename: string) {
  if (isWeb) return openInBrowser(path, filename, false);
  const file = await downloadFile(path, filename);
  if (Platform.OS === 'android' && file.contentUri) {
    try {
      await startActivityAsync('android.intent.action.VIEW', {
        data: file.contentUri,
        type: 'application/pdf',
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION: permite al visor leer el archivo
      });
      return;
    } catch {
      // Sin visor de PDF instalado: se ofrece compartir/abrir con otra app.
    }
  }
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}

/** Descarga y comparte un reporte CSV (se abre en Excel, Google Sheets, etc.). */
export async function shareCsv(path: string, filename: string) {
  if (isWeb) return openInBrowser(path, filename, true);
  const file = await downloadFile(path, filename);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: `Exportar ${filename}`, UTI: 'public.comma-separated-values-text' });
}
