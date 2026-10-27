import { toCsv } from './reports.service.js';

const columns = [
  { key: 'customer', label: 'Cliente' },
  { key: 'phone', label: 'Teléfono' },
  { key: 'total', label: 'Total' },
];
const BOM = String.fromCharCode(0xfeff);
const rowsOf = (csv: string) => csv.replace(new RegExp(`^${BOM}`), '').split('\r\n');

describe('toCsv', () => {
  it('incluye BOM y encabezados en español, con filas separadas por CRLF', () => {
    const csv = toCsv([{ customer: 'José Núñez', phone: '5512345678', total: '1500.50' }], columns);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(rowsOf(csv)).toEqual(['Cliente,Teléfono,Total', 'José Núñez,5512345678,1500.50']);
  });

  it('entrecomilla comas, comillas y saltos de línea sin perder el contenido', () => {
    const csv = toCsv([{ customer: 'Paneles "Sol", S.A.', phone: null, total: 'línea 1\nlínea 2' }], columns);
    expect(rowsOf(csv)[1]).toBe('"Paneles ""Sol"", S.A.",,"línea 1\nlínea 2"');
  });

  it('convierte números, nulos y objetos a texto', () => {
    const csv = toCsv([{ customer: undefined, phone: 0, total: { a: 1 } }], columns);
    expect(rowsOf(csv)[1]).toBe(',0,"{""a"":1}"');
  });

  // DEFECTO CONOCIDO (ver docs/TESTING.md, "Huecos y defectos"): un texto que empieza con =, +, - o @
  // se exporta tal cual y Excel lo interpreta como fórmula. Afecta a datos reales (teléfono "+52 …")
  // y permite inyección de fórmulas con el nombre de un cliente. `it.fails` pasa mientras el defecto
  // exista; cuando se corrija, fallará y habrá que convertirlo en `it`.
  it.fails('neutraliza un teléfono con "+" para que Excel no lo tome como fórmula', () => {
    const csv = toCsv([{ customer: 'Ana', phone: '+52 55 1234 5678', total: '10' }], columns);
    expect(rowsOf(csv)[1]).not.toMatch(/,\+52/);
  });

  it.fails('neutraliza fórmulas en textos capturados por el usuario', () => {
    const csv = toCsv([{ customer: '=HYPERLINK("http://ejemplo.invalid","clic")', phone: '', total: '10' }], columns);
    expect(rowsOf(csv)[1]).not.toMatch(/^"?=/);
  });
});
