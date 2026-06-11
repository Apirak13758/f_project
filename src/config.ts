// Configuration file for the server

export const config = {
  // Server settings
  server: {
    port: parseInt(process.env.PORT || '3000'),
    host: process.env.HOST || '0.0.0.0',
    enableCors: true,
  },

  // Google Sheets settings
  googleSheets: {
    spreadsheetId: process.env.GOOGLE_SHEETS_ID || '',
    serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '',
    privateKey: process.env.GOOGLE_PRIVATE_KEY || '',
    sheetNames: {
      nodes: process.env.NODES_SHEET || 'Nodes',
      edges: process.env.EDGES_SHEET || 'Edges',
      metrics: process.env.METRICS_SHEET || 'Metrics',
    },
  },

  // WebSocket settings
  websocket: {
    heartbeatInterval: 30000, // 30 seconds
    maxConnections: 1000,
  },

  // API settings
  api: {
    maxRequestSize: '10mb',
    rateLimit: {
      enabled: false,
      windowMs: 15 * 60 * 1000, // 15 minutes
      maxRequests: 100,
    },
  },

  // Cache settings
  cache: {
    enabled: true,
    ttl: 5 * 60 * 1000, // 5 minutes
  },

  // Logging settings
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    format: 'json',
  },

  // Data sync settings
  dataSync: {
    interval: 60000, // 60 seconds
    retryAttempts: 3,
    retryDelay: 5000,
  },
};

/**
 * Validate configuration
 */
export function validateConfig(): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!config.googleSheets.spreadsheetId) {
    errors.push('GOOGLE_SHEETS_ID is not set');
  }

  if (!config.googleSheets.serviceAccountEmail) {
    errors.push('GOOGLE_SERVICE_ACCOUNT_EMAIL is not set');
  }

  if (!config.googleSheets.privateKey) {
    errors.push('GOOGLE_PRIVATE_KEY is not set');
  }

  if (config.server.port < 1 || config.server.port > 65535) {
    errors.push('PORT must be between 1 and 65535');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Get configuration status
 */
export function getConfigStatus(): string {
  const validation = validateConfig();

  if (!validation.valid) {
    return `❌ Configuration errors:\n${validation.errors.map((e) => `  - ${e}`).join('\n')}`;
  }

  return `✅ Configuration valid
📊 Server running on http://${config.server.host}:${config.server.port}
📡 WebSocket available at ws://${config.server.host}:${config.server.port}/ws
📝 Google Sheets: ${config.googleSheets.spreadsheetId}`;
}
