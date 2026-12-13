import { dismissAlert, getOverdueAlerts } from '../services/alertService.js'
import AppError from '../utils/AppError.js'

export async function getOverdueAlertsHandler(req, res) {
  const alerts = await getOverdueAlerts(req.user, req.app.locals.reportNow?.())
  res.set('Cache-Control', 'no-store').json(alerts)
}

export async function dismissAlertHandler(req, res) {
  const { body } = req
  const hasRequestBody = Number(req.get('Content-Length')) > 0 || req.get('Transfer-Encoding')
  if (body === undefined ? hasRequestBody :
    !body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length > 0) {
    throw new AppError('Alert dismissal takes an empty request body.', 400, 'VALIDATION_ERROR')
  }
  const result = await dismissAlert(req.params.taskId, req.user, req.app.locals.reportNow?.())
  res.set('Cache-Control', 'no-store').json(result)
}
