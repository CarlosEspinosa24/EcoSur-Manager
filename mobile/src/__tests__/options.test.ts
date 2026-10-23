import { addDays } from '@/lib/format';
import { linesOf, toggleLine, UNITS } from '@/lib/options';

describe('opciones rápidas', () => {
  it('agrega y quita frases sin perder lo escrito a mano', () => {
    let t = 'Cliente pide factura aparte';
    t = toggleLine(t, 'Instalación en azotea');
    expect(t).toBe('Cliente pide factura aparte\nInstalación en azotea');
    t = toggleLine(t, 'Requiere andamio');
    expect(linesOf(t)).toEqual(['Cliente pide factura aparte', 'Instalación en azotea', 'Requiere andamio']);
    t = toggleLine(t, 'Instalación en azotea');
    expect(linesOf(t)).toEqual(['Cliente pide factura aparte', 'Requiere andamio']);
  });

  it('ignora líneas vacías', () => {
    expect(linesOf('\n  a \n\n b\n')).toEqual(['a', 'b']);
  });

  it('calcula vigencias por días de calendario', () => {
    expect(addDays('2026-12-25', 15)).toBe('2027-01-09');
  });

  it('incluye las unidades más comunes', () => {
    expect(UNITS).toEqual(expect.arrayContaining(['pieza', 'servicio', 'metro']));
  });
});
