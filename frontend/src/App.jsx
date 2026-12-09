import { useState } from 'react'
import { CheckCircle2, Layers, ArrowRight } from 'lucide-react'
import Button from './components/common/Button.jsx'
import { APP_CONFIG } from './constants/appConfig.js'

export default function App() {
  const [verified, setVerified] = useState(false)

  return (
    <div className="min-h-screen bg-background text-slate-900 flex flex-col">
      <header className="bg-sidebar text-white border-b border-slate-800">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
              <Layers className="h-4 w-4 text-white" />
            </div>
            <span className="text-lg font-semibold tracking-tight">
              {APP_CONFIG.name}
            </span>
          </div>
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
            Phase 1 Initialized
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-card rounded-xl border border-slate-200 shadow-xs p-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-primary text-xs font-semibold mb-4">
            Portfolio &amp; Task Management
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            {APP_CONFIG.name}
          </h1>
          <p className="mt-2 text-base font-medium text-slate-600">
            {APP_CONFIG.tagline}
          </p>
          <p className="mt-3 text-sm text-slate-500 leading-relaxed">
            Centralized project portfolios, role-based task workflows, workload
            visibility, and immutable task history for client-services teams.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2 text-xs font-medium">
            <span className="px-2.5 py-1 rounded-md bg-green-50 text-success border border-green-200">
              React 19 + Vite
            </span>
            <span className="px-2.5 py-1 rounded-md bg-amber-50 text-warning border border-amber-200">
              Tailwind CSS v4
            </span>
            <span className="px-2.5 py-1 rounded-md bg-red-50 text-danger border border-red-200">
              Mock API Ready
            </span>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-between gap-4">
            <Button onClick={() => setVerified((prev) => !prev)}>
              {verified ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  UI Stack Verified
                </>
              ) : (
                <>
                  Verify Setup
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>

            {verified && (
              <span className="text-xs font-medium text-success">
                React, Tailwind v4 &amp; Lucide active
              </span>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
