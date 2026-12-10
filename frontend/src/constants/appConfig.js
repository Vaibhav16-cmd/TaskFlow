const env = import.meta.env || {}

export const APP_CONFIG = {
  name: 'TaskFlow',
  tagline: 'Plan. Collaborate. Deliver.',
  apiBaseUrl: env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  useMockApi: env.VITE_USE_MOCK_API !== 'false',
}
