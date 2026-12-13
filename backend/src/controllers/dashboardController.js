import { getDashboard } from '../services/dashboardService.js'

export async function getDashboardHandler(req, res) {
  const dashboard = await getDashboard(req.user, req.app.locals.reportNow?.())
  res.set('Cache-Control', 'no-store').json(dashboard)
}
