import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { CatalogForm } from '@/components/domain/CatalogForm';
import { api } from '@/lib/api';
import type { CatalogItem } from '@/lib/types';
import { toast } from '@/lib/toast';

export default function NewCatalogItemScreen() {
  const qc = useQueryClient();
  return (
    <CatalogForm
      submitLabel="Guardar artículo"
      onSubmit={async (payload) => {
        const item = await api.post<CatalogItem>('/catalog/items', payload);
        await qc.invalidateQueries({ queryKey: ['catalog'] });
        toast('Artículo agregado al catálogo');
        router.replace(`/catalog/${item.id}`);
      }}
    />
  );
}
