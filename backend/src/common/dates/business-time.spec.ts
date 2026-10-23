import {
  addDays,
  addMonths,
  toZonedDateString,
  zonedMidnightToUtc,
  zonedMonthBounds,
  zonedRange,
} from './business-time.js';

const MX = 'America/Mexico_City'; // UTC−6 todo el año desde 2022

describe('business-time', () => {
  it('convierte la medianoche local de CDMX a UTC', () => {
    expect(zonedMidnightToUtc(2026, 10, 23, MX).toISOString()).toBe('2026-10-23T06:00:00.000Z');
  });

  it('respeta el horario de verano en zonas que lo usan', () => {
    // Nueva York: EDT (UTC−4) en julio, EST (UTC−5) en enero
    expect(zonedMidnightToUtc(2026, 7, 1, 'America/New_York').toISOString()).toBe(
      '2026-07-01T04:00:00.000Z',
    );
    expect(zonedMidnightToUtc(2026, 1, 1, 'America/New_York').toISOString()).toBe(
      '2026-01-01T05:00:00.000Z',
    );
  });

  it('aplica el horario de verano histórico de México (abolido en 2022)', () => {
    // Mayo de 1998: CDMX estaba en UTC−5
    expect(zonedMidnightToUtc(1998, 5, 31, MX).toISOString()).toBe('1998-05-31T05:00:00.000Z');
    expect(toZonedDateString(new Date('1998-05-31T05:30:00Z'), MX)).toBe('1998-05-31');
  });

  it('obtiene la fecha local de un instante UTC', () => {
    // 2026-10-24 03:00 UTC sigue siendo 23 de octubre en CDMX
    expect(toZonedDateString(new Date('2026-10-24T03:00:00Z'), MX)).toBe('2026-10-23');
  });

  it('genera un rango [gte, lt) que incluye el día final completo', () => {
    const r = zonedRange('2026-10-01', '2026-10-31', MX);
    expect(r.gte.toISOString()).toBe('2026-10-01T06:00:00.000Z');
    expect(r.lt.toISOString()).toBe('2026-11-01T06:00:00.000Z');
  });

  it('suma días y meses de calendario', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-10-15', 12)).toBe('2027-10-15');
  });

  it('obtiene los límites del mes local', () => {
    expect(zonedMonthBounds(new Date('2026-02-10T12:00:00Z'), MX)).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
  });
});
