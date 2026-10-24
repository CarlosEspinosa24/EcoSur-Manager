import { Image, ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';
import { useApiUrl } from '@/lib/config';
import { useSession } from '@/lib/session';

/**
 * Imagen servida por un endpoint protegido: envía el token en la cabecera,
 * así los archivos privados nunca tienen URLs públicas.
 * Usa expo-image (caché en memoria y disco, mejor rendimiento en listas).
 */
export function AuthImage({ path, style, version }: { path: string; style: StyleProp<ImageStyle>; version?: string | number }) {
  const token = useSession((s) => s.accessToken);
  const apiUrl = useApiUrl();
  return (
    <Image
      source={{
        uri: `${apiUrl}${path}${version ? `?v=${version}` : ''}`,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      }}
      style={style}
      contentFit="cover"
      cachePolicy="memory-disk"
      transition={150}
      accessibilityIgnoresInvertColors
    />
  );
}

/** Prepara un FormData con una imagen elegida en el teléfono. */
export function imageForm(uri: string, mimeType: string | null | undefined, extra?: Record<string, string>) {
  const form = new FormData();
  const type = mimeType ?? 'image/jpeg';
  const ext = type.split('/')[1] ?? 'jpg';
  // React Native acepta { uri, name, type } como archivo en FormData.
  form.append('file', { uri, name: `foto.${ext}`, type } as unknown as Blob);
  for (const [k, v] of Object.entries(extra ?? {})) form.append(k, v);
  return form;
}
