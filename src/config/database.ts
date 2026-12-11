import mssql from 'mssql';
import { ENV } from './env.js';

const commonConfig: Partial<mssql.config> = {
  connectionTimeout: 30000,
  requestTimeout: 90000,
  options: {
    encrypt: false,
  },
};

export type DatabaseTarget = 'CTRLINVENT' | 'ESTILOS' | 'AX_BRIDGE';

export function getDatabaseConfig(target: DatabaseTarget): mssql.config {
  switch (target) {
    case 'CTRLINVENT':
      return {
        ...commonConfig,
        user: ENV.DB.CTRL_DB_USER,
        password: ENV.DB.CTRL_DB_PASSWORD,
        server: ENV.DB.CTRL_DB_SERVER,
        database: ENV.DB.CTRL_DB_DATABASE,
      };
    case 'ESTILOS':
      return {
        ...commonConfig,
        user: ENV.DB.SQL_USER,
        password: ENV.DB.SQL_PASSWORD,
        server: ENV.DB.SERVER_SQL,
        database: ENV.DB.DATABASE_ESTILOS,
      };
    case 'AX_BRIDGE':
      return {
        ...commonConfig,
        user: ENV.DB.AX_BRIDGE_USER,
        password: ENV.DB.AX_BRIDGE_PASSWORD,
        server: ENV.DB.AX_BRIDGE_SERVER,
        database: ENV.DB.AX_BRIDGE_DB_LIQUIDACION,
      };
  }
}

/**
 * Creates and connects a new MSSQL Connection Pool for a given database target.
 * Caller is responsible for closing the pool when done.
 */
export async function createConnectionPool(target: DatabaseTarget): Promise<mssql.ConnectionPool> {
  const config = getDatabaseConfig(target);
  const pool = new mssql.ConnectionPool(config);
  await pool.connect();
  return pool;
}
