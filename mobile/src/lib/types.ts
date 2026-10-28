/** Tipos de las respuestas de la API (importes como texto decimal). */

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  street: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  locationReferences: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface CustomerDetail extends Customer {
  balance: string;
  counts: { quotes: number; sales: number; payments: number; serviceOrders: number; warranties: number };
}

export interface Category {
  id: string;
  name: string;
  isActive: boolean;
  _count?: { items: number };
}

export interface CatalogItem {
  id: string;
  type: 'PRODUCT' | 'SERVICE';
  name: string;
  description: string | null;
  categoryId: string | null;
  category?: { id: string; name: string } | null;
  brand: string | null;
  model: string | null;
  sku: string | null;
  salePrice: string;
  cost: string | null;
  unit: string;
  status: 'ACTIVE' | 'UNAVAILABLE' | 'DISCONTINUED';
  imagePath: string | null;
  manufacturerWarrantyMonths: number | null;
  manufacturerWarrantyNotes: string | null;
  serviceWarrantyMonths: number | null;
  internalNotes: string | null;
}

export interface LineItem {
  id?: string;
  position: number;
  catalogItemId: string | null;
  itemType: 'PRODUCT' | 'SERVICE';
  description: string;
  brand: string | null;
  model: string | null;
  unit: string;
  quantity: string;
  unitPrice: string;
  catalogUnitPrice: string | null;
  discountType: 'NONE' | 'PERCENT' | 'AMOUNT';
  discountValue: string;
  discountAmount: string;
  taxName: string | null;
  taxRate: string;
  subtotal: string;
  taxAmount: string;
  total: string;
}

export interface Totals {
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
}

export interface QuoteSummary {
  id: string;
  folio: string;
  status: string;
  total: string;
  validUntil: string | null;
  createdAt: string;
  customer: { id: string; name: string };
  sale: { id: string; folio: string } | null;
}

export interface Quote extends Totals {
  id: string;
  folio: string;
  status: string;
  customerId: string;
  customer: Customer;
  validUntil: string | null;
  notes: string | null;
  terms: string | null;
  installationDetails: string | null;
  installationAddress: string | null;
  items: LineItem[];
  sale: { id: string; folio: string; status: string } | null;
  duplicatedFrom: { id: string; folio: string } | null;
  issuedAt: string | null;
  createdAt: string;
  cancelReason: string | null;
}

export interface SaleSummary {
  id: string;
  folio: string;
  status: string;
  paymentStatus: string;
  total: string;
  amountPaid: string;
  balance: string;
  saleDate: string;
  customer: { id: string; name: string };
  quote: { id: string; folio: string } | null;
}

export interface Payment {
  id: string;
  folio: string;
  saleId: string;
  amount: string;
  methodName: string;
  paidAt: string;
  reference: string | null;
  notes: string | null;
  status: 'VALID' | 'CANCELLED';
  cancelReason: string | null;
  customer?: { id: string; name: string };
  sale?: { id: string; folio: string };
}

export interface Sale extends Totals {
  id: string;
  folio: string;
  status: string;
  paymentStatus: string;
  amountPaid: string;
  balance: string;
  saleDate: string;
  notes: string | null;
  cancelReason: string | null;
  items: LineItem[];
  payments: Payment[];
  customer: { id: string; name: string; phone: string | null };
  quote: { id: string; folio: string } | null;
  serviceOrders: { id: string; folio: string; type: string; status: string; scheduledAt: string | null }[];
  warranties: { id: string; folio: string; type: string; itemDescription: string; endDate: string | null }[];
}

export interface ServiceOrderSummary {
  id: string;
  folio: string;
  type: string;
  status: string;
  scheduledAt: string | null;
  completedAt: string | null;
  assignedTo: string | null;
  serviceAddress: string | null;
  description: string;
  customer: { id: string; name: string; phone: string | null };
}

export interface Material {
  id?: string;
  catalogItemId: string | null;
  description: string;
  quantity: string;
  unit: string;
  /** Precio unitario de referencia (copiado del catálogo); null si no se conoce. */
  unitPrice: string | null;
}

export interface ServiceOrder extends ServiceOrderSummary {
  saleId: string | null;
  sale: { id: string; folio: string } | null;
  locationReferences: string | null;
  relatedEquipment: string | null;
  observations: string | null;
  workPerformed: string | null;
  startedAt: string | null;
  cancelReason: string | null;
  materials: Material[];
  photos: { id: string; caption: string | null; createdAt: string }[];
  warranties: { id: string; folio: string; type: string; endDate: string | null }[];
}

export interface WarrantyClaim {
  id: string;
  description: string;
  status: string;
  resolution: string | null;
  reportedAt: string;
  resolvedAt: string | null;
}

export interface Warranty {
  id: string;
  folio: string;
  customerId: string;
  type: 'MANUFACTURER' | 'WORKMANSHIP';
  status: 'ACTIVE' | 'VOID';
  effectiveStatus: string;
  itemDescription: string;
  serialNumber: string | null;
  startDate: string;
  endDate: string | null;
  coverage: string | null;
  referenceDocument: string | null;
  notes: string | null;
  voidReason: string | null;
  customer: { id: string; name: string; phone?: string | null };
  sale?: { id: string; folio: string } | null;
  serviceOrder?: { id: string; folio: string } | null;
  claims?: WarrantyClaim[];
}

export interface TaxRate {
  id: string;
  name: string;
  rate: string;
  isDefault: boolean;
  isActive: boolean;
}

export interface PaymentMethod {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  isMerchandise: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface Expense {
  id: string;
  folio: string;
  categoryId: string;
  description: string;
  amount: string;
  /** Fecha sin hora ("2026-10-28T00:00:00.000Z"): mostrar con dateOnly(). */
  expenseDate: string;
  paymentMethodId: string | null;
  methodName: string | null;
  supplier: string | null;
  reference: string | null;
  notes: string | null;
  saleId: string | null;
  serviceOrderId: string | null;
  receiptPath: string | null;
  status: 'VALID' | 'CANCELLED';
  cancelReason: string | null;
  updatedAt: string;
  category: { id: string; name: string; isMerchandise: boolean };
}

export interface ExpenseDetail extends Expense {
  sale: { id: string; folio: string; customer: { id: string; name: string } } | null;
  serviceOrder: { id: string; folio: string; type: string; customer: { id: string; name: string } } | null;
}

/** Lista de gastos: además de la página, la suma del filtro (solo gastos válidos). */
export interface ExpensePage extends Paginated<Expense> {
  totalAmount: string;
}

export interface SaleProfit {
  saleId: string;
  status: string;
  revenue: string;
  cost: string;
  productsWithoutCost: number;
  expenses: {
    operating: string;
    merchandisePurchases: string;
    items: {
      id: string;
      folio: string;
      description: string;
      amount: string;
      expenseDate: string;
      category: { name: string; isMerchandise: boolean };
      serviceOrder: { id: string; folio: string } | null;
    }[];
  };
  profit: string;
  margin: number | null;
}

export interface BusinessSettings {
  businessName: string;
  legalName: string | null;
  taxId: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  website: string | null;
  logoPath: string | null;
  currency: string;
  timezone: string;
  defaultQuoteValidityDays: number;
  defaultQuoteTerms: string | null;
  defaultSaleTerms: string | null;
  defaultServiceTerms: string | null;
  documentFooter: string | null;
  installationOptions: string[];
  noteOptions: string[];
}

export interface AuditEntry {
  id: string;
  action: string;
  data: Record<string, unknown> | null;
  createdAt: string;
  user: { name: string } | null;
}

export interface AssistantAnswer {
  intent: string | null;
  title: string;
  period: { from: string; to: string; label: string } | null;
  summary: string;
  facts: { label: string; value: string }[];
  items: {
    title: string;
    subtitle?: string;
    value?: string;
    link?: { kind: 'sale' | 'customer' | 'serviceOrder' | 'warranty' | 'quote'; id: string };
  }[];
  note?: string;
}
