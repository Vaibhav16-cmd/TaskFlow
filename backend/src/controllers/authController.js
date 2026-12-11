import { loginWithEmailAndPassword } from '../services/authService.js'

export async function login(req, res) {
  const { token, user } = await loginWithEmailAndPassword(req.body)
  res.status(200).json({
    success: true,
    token,
    user,
  })
}

export async function getCurrentUser(req, res) {
  res.status(200).json({
    success: true,
    user: req.user,
  })
}
