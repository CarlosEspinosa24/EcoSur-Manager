import { lineFromMaterial, lineToPayload } from '@/components/domain/LineItemsEditor';
import { materialsToLines } from '@/components/domain/MaterialsEditor';
import type { Material } from '@/lib/types';

const tubo: Material = { catalogItemId: 'cat-1', description: 'Tubería', quantity: '5.000', unit: 'metro', unitPrice: '85.5' };
const cinta: Material = { catalogItemId: null, description: 'Cinta', quantity: '2', unit: 'pieza', unitPrice: null };

describe('materiales utilizados', () => {
  it('solo suma al importe los materiales con precio', () => {
    const lines = materialsToLines([tubo, cinta]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ catalogItemId: 'cat-1', quantity: '5.000', unitPrice: '85.50', itemType: 'PRODUCT' });
  });

  it('al cobrar usa el precio guardado en la orden, no el actual del catálogo', () => {
    const payload = lineToPayload(lineFromMaterial(tubo));
    expect(payload).toMatchObject({ catalogItemId: 'cat-1', quantity: '5', unitPrice: '85.50', description: 'Tubería' });
  });
});
