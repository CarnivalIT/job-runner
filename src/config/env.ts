import 'dotenv/config';

export const ENV = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',

  // Database Credentials
  DB: {
    CTRL_DB_USER: process.env.CTRL_DB_USER || 'root',
    CTRL_DB_PASSWORD: process.env.CTRL_DB_PASSWORD || '',
    CTRL_DB_SERVER: process.env.CTRL_DB_SERVER || 'localhost',
    CTRL_DB_DATABASE: process.env.CTRL_DB_DATABASE || 'test',

    // Server 211 (Inventory / Dimensions)
    SERVER_211: process.env.DB_SERVER_211 || 'localhost',
    DATABASE_CTRL: process.env.DB_DATABASE_CTRL || 'test',
    DATABASE_COL: process.env.DB_DATABASE_COL || 'test',

    // Dynamics AX Server
    SERVER_AX: process.env.DB_SERVER_AX || 'server',
    DATABASE_AX: process.env.DB_DATABASE_AX || 'database',

    // Local Tracking Server & Estilos
    SQL_USER: process.env.DB_USER || process.env.CTRL_DB_USER || 'root',
    SQL_PASSWORD: process.env.DB_PASSWORD || process.env.CTRL_DB_PASSWORD || '',
    SERVER_SQL: process.env.DB_SERVER_SQL || 'server',
    DATABASE_SQL: process.env.DB_DATABASE_SQL || 'database',
    DATABASE_ESTILOS: process.env.DB_DATABASE_ESTILOS || 'Estilos',

    // AX Bridge (decoupled dedicated connection & view databases)
    AX_BRIDGE_USER: process.env.AX_BRIDGE_DB_USER || '',
    AX_BRIDGE_PASSWORD: process.env.AX_BRIDGE_DB_PASSWORD || '',
    AX_BRIDGE_SERVER: process.env.AX_BRIDGE_DB_SERVER || '',
    AX_BRIDGE_DB_LIQUIDACION: process.env.AX_BRIDGE_DB_LIQUIDACION || '',
    AX_BRIDGE_DB_DIARIOS: process.env.AX_BRIDGE_DB_DIARIOS || '',
  },

  // API Endpoints
  API: {
    STYLES_BASE_URL: process.env.STYLES_API_BASE_URL || 'http://localhost:3000/stylesInformation/api',
    
    LIVEDASH_SOURCE_URL: process.env.LIVEDASH_SOURCE_URL || 'http://170.1.1.10:8012',
    LIVEDASH_TARGET_URL: process.env.LIVEDASH_TARGET_URL || 'http://localhost:3000/api/livedash',
    LIVEDASH_SYNC_KEY: process.env.LIVEDASH_SYNC_KEY || 'livedash-secret-key',

    SYNC_BASE_URL: process.env.SYNC_API_URL || `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/sync`,
    SYNC_API_KEY: process.env.SYNC_API_KEY || 'your-sync-api-key',

    STYLES_AGE_URL: process.env.STYLES_AGE_API_URL || 'http://localhost:3000/api/inventory/styles-age',
    STYLES_AGE_TOKEN: process.env.STYLES_AGE_API_TOKEN || process.env.API_AUTH_TOKEN || 'carnival-styles-age-super-secret-token',

    MANUFACTURING_BREAKDOWN_URL:
      process.env.MANUFACTURING_BREAKDOWN_API_URL ||
      'http://localhost:3014/api/next-year-simulator/manufacturing-breakdown',
    MANUFACTURING_BREAKDOWN_SYNC_KEY:
      process.env.MANUFACTURING_BREAKDOWN_SYNC_KEY ||
      process.env.LIVEDASH_SYNC_KEY ||
      'livedash-secret-key',

    DATA_API_BRIDGE_URL: (process.env.DATA_API_BRIDGE_URL || 'http://localhost:8085').replace(/\/+$/, ''),
    DATA_API_BRIDGE_SYNC_KEY: process.env.DATA_API_BRIDGE_SYNC_KEY || '',
  }
} as const;
