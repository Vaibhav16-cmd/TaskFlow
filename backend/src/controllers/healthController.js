import { buildHealthStatus } from '../services/healthService.js'

export function getHealth(req, res) {
  const snapshot = buildHealthStatus()
  const requireReady =
    req.query?.ready === 'true' || req.query?.ready === '1'

  const httpStatus = requireReady && !snapshot.database.isConnected ? 503 : 200
  res.status(httpStatus).json(snapshot)
}
