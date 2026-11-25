export interface RawSyncManufacturingBreakdownItem {
  Id: number;
  Estilo: string | null;
  Materiales: number | null;
  Corte: number | null;
  Manufactura: number | null;
  GastosOpe: number | null;
  FechaMod: Date | string | null;
}

export interface SyncManufacturingBreakdownPayloadItem {
  style: string;
  materialsCost: number;
  cuttingCost: number;
  manufacturingCost: number;
  operatingExpensesCost: number;
  registeredAt: string;
}

export interface SyncManufacturingBreakdownPayload {
  records: SyncManufacturingBreakdownPayloadItem[];
}
