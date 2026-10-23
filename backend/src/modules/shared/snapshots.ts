import type { Customer } from '../../generated/prisma/client.js';

/** Datos del cliente que se copian en un documento al emitirlo. */
export interface CustomerSnapshot {
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  locationReferences: string | null;
}

export const formatAddress = (c: Customer) =>
  [c.street, c.neighborhood, c.city, c.state, c.postalCode && `C.P. ${c.postalCode}`]
    .filter(Boolean)
    .join(', ') || null;

export const customerSnapshot = (c: Customer): CustomerSnapshot => ({
  name: c.name,
  phone: c.phone,
  email: c.email,
  address: formatAddress(c),
  locationReferences: c.locationReferences,
});
