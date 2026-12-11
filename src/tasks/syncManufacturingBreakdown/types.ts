export interface RawSyncManufacturingBreakdownItem {
  Id: number;
  Clasificacion: string | null;
  Estilo: string | null;
  Materiales: number | null;
  Corte: number | null;
  Manufactura: number | null;
  Minutos: number | null;
  CostoMinuto: number | null;
  GastosOpe: number | null;
  FechaMod: Date | string | null;
}

export interface SyncManufacturingBreakdownPayloadItem {
  classification: string | null;
  style: string;
  materialsCost: number;
  cuttingCost: number;
  manufacturingCost: number;
  minutes: number | null;
  costPerMinute: number | null;
  operatingExpenses: number | null;
  registeredAt: string;
}

export interface SyncManufacturingBreakdownPayload {
  records: SyncManufacturingBreakdownPayloadItem[];
}

export interface SyncManufacturingBreakdownOptions {
  fullSync?: boolean;
}
