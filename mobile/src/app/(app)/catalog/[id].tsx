import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { AuthImage, imageForm } from '@/components/domain/AuthImage';
import { CatalogForm } from '@/components/domain/CatalogForm';
import { Button, Card, confirm, ErrorState, Loading, Row, SectionTitle, Text } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useAction, useDetail } from '@/lib/queries';
import type { CatalogItem } from '@/lib/types';
import { radius } from '@/theme';
import { toast } from '@/lib/toast';

export default function CatalogItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const key = ['catalog', 'item', id];
  const q = useDetail<CatalogItem>(key, `/catalog/items/${id}`);

  const upload = useAction(
    async () => {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
      if (res.canceled) return null;
      const a = res.assets[0];
      return api.upload<CatalogItem>(`/catalog/items/${id}/image`, imageForm(a.uri, a.mimeType));
    },
    { invalidate: [key] },
  );
  const removeImage = useAction(() => api.delete(`/catalog/items/${id}/image`), { invalidate: [key] });

  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const item = q.data;

  return (
    <CatalogForm
      key={item.id}
      initial={item}
      submitLabel="Guardar cambios"
      onSubmit={async (payload) => {
        await api.patch(`/catalog/items/${id}`, payload);
        await Promise.all([qc.invalidateQueries({ queryKey: ['catalog'] })]);
        toast('Artículo actualizado');
        router.back();
      }}
      footer={
        <>
          <SectionTitle>Imagen (opcional)</SectionTitle>
          <Card>
            {item.imagePath ? (
              <AuthImage path={`/catalog/items/${id}/image`} version={item.imagePath} style={{ width: '100%', height: 180, borderRadius: radius.md }} />
            ) : (
              <Text variant="muted">Sin imagen.</Text>
            )}
            <Row>
              <Button title={item.imagePath ? 'Cambiar' : 'Subir imagen'} icon="image-outline" variant="secondary" style={{ flex: 1 }} loading={upload.isPending} onPress={() => upload.mutate()} />
              {!!item.imagePath && (
                <Button
                  title="Quitar"
                  icon="trash-outline"
                  variant="danger"
                  style={{ flex: 1 }}
                  loading={removeImage.isPending}
                  onPress={async () => { if (await confirm('Quitar imagen', '¿Eliminar la imagen de este artículo?', 'Quitar', true)) removeImage.mutate(); }}
                />
              )}
            </Row>
          </Card>
          <View style={{ height: 8 }} />
          <Text variant="small">Cambiar el precio no altera cotizaciones ni ventas ya registradas; el cambio queda en la bitácora.</Text>
        </>
      }
    />
  );
}
