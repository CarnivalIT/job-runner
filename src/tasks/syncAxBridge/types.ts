export interface RawLiquidacionAXItem {
  Cliente: string | null;
  Nota: string | null;
  MontoNota: number | null;
  NotaUUID: string | null;
  Asiento: string | null;
  Fecha: Date | string | null;
  INVOICE: string | null;
  FacUUID: string | null;
  FacAsiento: string | null;
  Monto: number | null;
}

export interface RawDiarioCobroItem {
  Fecha: Date | string | null;
  NLD: string | null;
  Cliente: string | null;
  DCC: string | null;
  Asiento: string | null;
  Factura: string | null;
  FacUUID: string | null;
  Cedito: number | null;
}

export interface LiquidacionAXPayloadItem {
  cliente: string;
  nota: string;
  montoNota: number;
  notaUuid: string;
  asiento: string;
  fecha: string;
  invoice: string;
  facUuid: string;
  facAsiento: string;
  monto: number;
}

export interface DiarioCobroPayloadItem {
  fecha: string;
  nld: string;
  cliente: string;
  dcc: string;
  asiento: string;
  factura: string;
  facUuid: string;
  credito: number;
}

export interface AxBridgeSyncPayload {
  liquidaciones: LiquidacionAXPayloadItem[];
  diariosCobro: DiarioCobroPayloadItem[];
}

export interface AxBridgeSyncStats {
  received: number;
  inserted: number;
  deduplicated: number;
}

export interface AxBridgeSyncResponse {
  liquidaciones: AxBridgeSyncStats;
  diariosCobro: AxBridgeSyncStats;
}
