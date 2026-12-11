import { getDatabaseHealth } from '../config/db.js'

/**
 * Builds a safe health snapshot exposing application and database connectivity state
 * without revealing environment secrets, hostnames, or internal configuration.
 */
export function buildHealthStatus( healthProvider = getDatabaseHealth ) {
  const dbHealth = healthProvider()
  const isHealthy = Boolean(dbHealth?.isConnected)

  return {
    success: true,
    status: isHealthy ? 'ok' : 'degraded',
    service: 'taskflow-api',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: {
      status: dbHealth?.state || 'disconnected',
      isConnected: isHealthy,
    },
  }
}
