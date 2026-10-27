import { neutralizeFormula, toCsv } from './reports.service.js';

const columns = [
  { key: 'customer', label: 'Cliente' },
  { key: 'phone', label: 'Teléfono' },
  { key: 'total', label: 'Total' },
];
// Caracteres invisibles construidos por código para que se vean en la prueba.
const ch = (code: number) => String.fromCharCode(code);
const BOM = ch(0xfeff);
const TAB = ch(0x09);
const CR = ch(0x0d);
const NUL = ch(0x00);
const NBSP = ch(0xa0);
const ZWSP = ch(0x200b);
const FULLWIDTH_EQUALS = ch(0xff1d);
const FULLWIDTH_PLUS = ch(0xff0b);

const rowsOf = (csv: string) => csv.replace(new RegExp(`^${BOM}`), '').split('\r\n');
const cell = (value: unknown) => rowsOf(toCsv([{ customer: value, phone: '', total: '' }], columns))[1].split(',')[0];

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
});

describe('toCsv: protección contra fórmulas en Excel', () => {
  it('neutraliza un teléfono con "+" para que Excel lo muestre como texto', () => {
    const csv = toCsv([{ customer: 'Ana', phone: '+52 55 1234 5678', total: '10' }], columns);
    expect(rowsOf(csv)[1]).toBe("Ana,'+52 55 1234 5678,10");
  });

  it('neutraliza un teléfono "+" sin espacios (Excel lo convertiría en número y perdería dígitos)', () => {
    expect(cell('+5215512345678')).toBe("'+5215512345678");
  });

  it('neutraliza fórmulas maliciosas en nombres y descripciones', () => {
    expect(cell('=1+1')).toBe("'=1+1");
    expect(cell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(cell('-2+3+cmd|calc')).toBe("'-2+3+cmd|calc");
    expect(cell('+cmd')).toBe("'+cmd");
    // Con coma o comillas, además se entrecomilla correctamente.
    expect(rowsOf(toCsv([{ customer: '=HYPERLINK("http://ejemplo.invalid","clic")', phone: '', total: '' }], columns))[1]).toBe(
      `"'=HYPERLINK(""http://ejemplo.invalid"",""clic"")",,`,
    );
  });

  it('no se elude con espacios, caracteres de control o invisibles al inicio', () => {
    for (const prefix of [' ', '   ', TAB, CR, NUL, NBSP, ZWSP, BOM, ' ' + TAB + ZWSP]) {
      expect(neutralizeFormula(`${prefix}=1+1`)).toBe(`'${prefix}=1+1`);
      expect(neutralizeFormula(`${prefix}+52 55 1234 5678`)).toBe(`'${prefix}+52 55 1234 5678`);
    }
  });

  it('neutraliza los signos de ancho completo y un tabulador o retorno de carro inicial', () => {
    expect(neutralizeFormula(`${FULLWIDTH_EQUALS}1+1`)).toBe(`'${FULLWIDTH_EQUALS}1+1`);
    expect(neutralizeFormula(`${FULLWIDTH_PLUS}52 55`)).toBe(`'${FULLWIDTH_PLUS}52 55`);
    expect(neutralizeFormula(`${TAB}texto`)).toBe(`'${TAB}texto`);
    expect(neutralizeFormula(`${CR}texto`)).toBe(`'${CR}texto`);
  });

  it('conserva los importes negativos legítimos como números', () => {
    const csv = toCsv([{ customer: 'Ajuste', phone: '-150.00', total: '-1500' }], columns);
    expect(rowsOf(csv)[1]).toBe('Ajuste,-150.00,-1500');
    expect(toCsv([{ customer: 'x', phone: -25.5, total: 0 }], columns).endsWith('x,-25.5,0')).toBe(true);
  });

  it('no altera textos normales, aunque contengan los signos en medio', () => {
    for (const value of ['José Núñez', 'Panel 450W + inversor', 'correo@ejemplo.mx', 'A-1', '55 1234 5678', '1500.50', '']) {
      expect(neutralizeFormula(value)).toBe(value);
    }
  });

  it('neutraliza un solo guion o un negativo que no es un número simple', () => {
    expect(neutralizeFormula('-')).toBe("'-");
    expect(neutralizeFormula('-1+1')).toBe("'-1+1");
    expect(neutralizeFormula('-150.00.1')).toBe("'-150.00.1");
  });
});
