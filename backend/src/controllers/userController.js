import { listVisibleUsers } from '../services/userService.js'

export async function getUsers(req, res) {
  const users = await listVisibleUsers(req.user)
  res.status(200).json({
    success: true,
    users,
  })
}
