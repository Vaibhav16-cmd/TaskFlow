import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import Button from '../common/Button.jsx'
import Modal from '../common/Modal.jsx'

export default function BulkResultModal({ isOpen, onClose, report }) {
  if (!isOpen || !report) return null

  const { summary = {}, results = [] } = report
  const {
    totalRequested = results.length,
    succeededCount = 0,
    failedCount = 0,
  } = summary

  const isAllSuccess = failedCount === 0 && succeededCount > 0
  const isAllFailed = succeededCount === 0 && failedCount > 0

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title="Bulk Operation Summary"
      subtitle={`Evaluated ${totalRequested} ${
        totalRequested === 1 ? 'task' : 'tasks'
      } independently against lifecycle, dependency, and membership rules.`}
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="space-y-4">
        <div
          className={`rounded-lg border p-3.5 flex items-start gap-3 ${
            isAllSuccess
              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
              : isAllFailed
                ? 'bg-red-50/80 border-red-200 text-red-900'
                : 'bg-amber-50/80 border-amber-200 text-amber-900'
          }`}
        >
          {isAllSuccess ? (
            <CheckCircle2
              className="h-5 w-5 text-success shrink-0 mt-0.5"
              aria-hidden="true"
            />
          ) : isAllFailed ? (
            <XCircle
              className="h-5 w-5 text-danger shrink-0 mt-0.5"
              aria-hidden="true"
            />
          ) : (
            <AlertTriangle
              className="h-5 w-5 text-warning shrink-0 mt-0.5"
              aria-hidden="true"
            />
          )}

          <div className="text-xs sm:text-sm">
            <p className="font-semibold">
              {succeededCount} succeeded, {failedCount} rejected
            </p>
            <p className="mt-0.5 opacity-90 text-xs">
              {isAllSuccess
                ? 'All selected tasks passed validation and were updated.'
                : isAllFailed
                  ? 'No tasks could be updated. Review the per-task rejection reasons below.'
                  : 'Partial success: valid tasks were updated and recorded in activity timelines, while rejected tasks remained unchanged.'}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto max-h-80">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500 sticky top-0">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                    Key
                  </th>
                  <th scope="col" className="px-3.5 py-2.5">
                    Task
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                    Outcome
                  </th>
                  <th scope="col" className="px-3.5 py-2.5">
                    Details / Rejection Reason
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {results.map((item) => (
                  <tr key={item.taskId}>
                    <td className="px-3.5 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                      {item.taskKey}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-700 max-w-52 truncate">
                      {item.title}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {item.success ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>Updated</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-semibold text-danger">
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                          <span>Rejected</span>
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600">
                      {item.success ? item.message : item.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  )
}
