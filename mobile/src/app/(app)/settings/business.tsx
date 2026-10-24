import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { AuthImage, imageForm } from '@/components/domain/AuthImage';
import { Button, Card, confirm, ErrorState, Loading, OptionListEditor, Row, Screen, SectionTitle, Text, TextField } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api, errorMessage } from '@/lib/api';
import { nullIfEmpty } from '@/lib/forms';
import { useAction } from '@/lib/queries';
import type { BusinessSettings } from '@/lib/types';
import { toast } from '@/lib/toast';

type Form = Record<
  | 'businessName' | 'legalName' | 'taxId' | 'phone' | 'email' | 'address' | 'website'
  | 'defaultQuoteValidityDays' | 'defaultQuoteTerms' | 'defaultSaleTerms' | 'defaultServiceTerms' | 'documentFooter',
  string
>;

export default function BusinessSettingsScreen() {
  const q = useQuery({ queryKey: ['settings'], queryFn: () => api.get<BusinessSettings>('/settings/business') });
  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  return <BusinessForm settings={q.data} />;
}

const toForm = (s: BusinessSettings): Form => ({
  businessName: s.businessName,
  legalName: s.legalName ?? '',
  taxId: s.taxId ?? '',
  phone: s.phone ?? '',
  email: s.email ?? '',
  address: s.address ?? '',
  website: s.website ?? '',
  defaultQuoteValidityDays: String(s.defaultQuoteValidityDays),
  defaultQuoteTerms: s.defaultQuoteTerms ?? '',
  defaultSaleTerms: s.defaultSaleTerms ?? '',
  defaultServiceTerms: s.defaultServiceTerms ?? '',
  documentFooter: s.documentFooter ?? '',
});

function BusinessForm({ settings }: { settings: BusinessSettings }) {
  const qc = useQueryClient();
  const [f, setF] = useState<Form>(() => toForm(settings));
  const [installationOptions, setInstallationOptions] = useState(settings.installationOptions ?? []);
  const [noteOptions, setNoteOptions] = useState(settings.noteOptions ?? []);
  const [saving, setSaving] = useState(false);

  const uploadLogo = useAction(
    async () => {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (res.canceled) return null;
      const a = res.assets[0];
      return api.upload('/settings/business/logo', imageForm(a.uri, a.mimeType));
    },
    { invalidate: [['settings']] },
  );
  const removeLogo = useAction(() => api.delete('/settings/business/logo'), { invalidate: [['settings']] });

  const set = (k: keyof Form) => (v: string) => setF((prev) => ({ ...prev, [k]: v }));

  const save = async () => {
    if (!f.businessName.trim()) return showError('El nombre comercial es obligatorio.');
    const days = Number(f.defaultQuoteValidityDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) return showError('La vigencia debe ser de 1 a 365 días.');
    setSaving(true);
    try {
      await api.patch('/settings/business', {
        businessName: f.businessName.trim(),
        legalName: nullIfEmpty(f.legalName),
        taxId: nullIfEmpty(f.taxId),
        phone: nullIfEmpty(f.phone),
        email: nullIfEmpty(f.email),
        address: nullIfEmpty(f.address),
        website: nullIfEmpty(f.website),
        defaultQuoteValidityDays: days,
        defaultQuoteTerms: nullIfEmpty(f.defaultQuoteTerms),
        defaultSaleTerms: nullIfEmpty(f.defaultSaleTerms),
        defaultServiceTerms: nullIfEmpty(f.defaultServiceTerms),
        documentFooter: nullIfEmpty(f.documentFooter),
        installationOptions,
        noteOptions,
      });
      await qc.invalidateQueries({ queryKey: ['settings'] });
      toast('Datos del negocio guardados');
      router.back();
    } catch (e) {
      showError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <SectionTitle>Logotipo</SectionTitle>
      <Card>
        {settings.logoPath ? (
          <AuthImage path="/settings/business/logo" version={settings.logoPath} style={{ width: 120, height: 90, alignSelf: 'center' }} />
        ) : (
          <Text variant="muted">Sin logotipo. Aparecerá en los PDF cuando lo subas (JPG o PNG).</Text>
        )}
        <Row>
          <Button title={settings.logoPath ? 'Cambiar' : 'Subir logotipo'} icon="image-outline" variant="secondary" style={{ flex: 1 }} loading={uploadLogo.isPending} onPress={() => uploadLogo.mutate()} />
          {!!settings.logoPath && (
            <Button title="Quitar" icon="trash-outline" variant="danger" style={{ flex: 1 }} loading={removeLogo.isPending}
              onPress={async () => { if (await confirm('Quitar logotipo', '¿Eliminar el logotipo de los documentos?', 'Quitar', true)) removeLogo.mutate(); }} />
          )}
        </Row>
      </Card>

      <SectionTitle>Datos comerciales</SectionTitle>
      <Card>
        <TextField label="Nombre comercial" value={f.businessName} onChangeText={set('businessName')} required />
        <TextField label="Razón social" value={f.legalName} onChangeText={set('legalName')} />
        <TextField label="RFC" value={f.taxId} onChangeText={set('taxId')} autoCapitalize="characters" hint="Solo si el negocio desea mostrarlo. Los documentos no son facturas CFDI." />
        <TextField label="Teléfono" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
        <TextField label="Correo" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
        <TextField label="Dirección" value={f.address} onChangeText={set('address')} multiline />
        <TextField label="Sitio web o redes" value={f.website} onChangeText={set('website')} autoCapitalize="none" />
      </Card>

      <SectionTitle>Documentos</SectionTitle>
      <Card>
        <TextField label="Vigencia predeterminada de cotizaciones (días)" value={f.defaultQuoteValidityDays} onChangeText={set('defaultQuoteValidityDays')} keyboardType="number-pad" />
        <TextField label="Condiciones de cotizaciones" value={f.defaultQuoteTerms} onChangeText={set('defaultQuoteTerms')} multiline />
        <TextField label="Condiciones de notas de venta" value={f.defaultSaleTerms} onChangeText={set('defaultSaleTerms')} multiline />
        <TextField label="Condiciones de órdenes de servicio" value={f.defaultServiceTerms} onChangeText={set('defaultServiceTerms')} multiline />
        <TextField label="Pie de página" value={f.documentFooter} onChangeText={set('documentFooter')} />
      </Card>

      <SectionTitle>Opciones rápidas al cotizar</SectionTitle>
      <Card>
        <OptionListEditor
          label="Datos de la instalación"
          value={installationOptions}
          onChange={setInstallationOptions}
          placeholder="Ej. Distancia mayor a 5 m"
          hint="Aparecen como opciones para tocar al hacer una cotización. Toca una para quitarla."
        />
        <OptionListEditor
          label="Observaciones frecuentes"
          value={noteOptions}
          onChange={setNoteOptions}
          placeholder="Ej. Incluye visita técnica"
          hint="Escribe solo condiciones que el negocio realmente ofrece."
        />
      </Card>
      <Button title="Guardar" icon="save-outline" onPress={() => void save()} loading={saving} />
    </Screen>
  );
}
