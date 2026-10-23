import * as Crypto from 'expo-crypto';
import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';
import { z } from 'zod';

/**
 * Conecta un esquema de Zod con React Hook Form (equivalente mínimo de @hookform/resolvers).
 * La validación de la app es una ayuda para el usuario; el servidor vuelve a validar todo.
 */
export function zodResolver<T extends FieldValues>(schema: z.ZodType<T>): Resolver<T> {
  return async (values) => {
    const result = await schema.safeParseAsync(values);
    if (result.success) return { values: result.data, errors: {} };
    const errors: Record<string, { type: string; message: string }> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.');
      if (!errors[key]) errors[key] = { type: issue.code, message: issue.message };
    }
    return { values: {}, errors: errors as unknown as FieldErrors<T> };
  };
}

/** Identificador único para que reintentos de red no dupliquen ventas o pagos. */
export const newRequestId = () => Crypto.randomUUID();

// ---------- Reglas reutilizables ----------

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .optional()
    .or(z.literal(''));

export const moneyText = z
  .string()
  .trim()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, 'Importe inválido (ej. 1500 o 1500.50)');

export const qtyText = z
  .string()
  .trim()
  .regex(/^\d{1,9}(\.\d{1,3})?$/, 'Cantidad inválida')
  .refine((v) => Number(v) > 0, 'Debe ser mayor a 0');

export const optionalEmail = z
  .string()
  .trim()
  .email('Correo inválido')
  .optional()
  .or(z.literal(''));

/** Convierte '' en null para que el servidor borre el campo. */
export const nullIfEmpty = (v: string | undefined | null) => (v && v.trim() ? v.trim() : null);
