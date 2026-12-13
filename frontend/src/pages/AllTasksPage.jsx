import {
  AlertCircle,
  Download,
  ListTodo,
  Plus,
  RotateCcw,
  SearchX,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import Button from '../components/common/Button.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import Pagination from '../components/common/Pagination.jsx'
import BulkActionBar from '../components/tasks/BulkActionBar.jsx'
import BulkResultModal from '../components/tasks/BulkResultModal.jsx'
import TaskFilterBar from '../components/tasks/TaskFilterBar.jsx'
import TaskFormModal from '../components/tasks/TaskFormModal.jsx'
import TaskTable from '../components/tasks/TaskTable.jsx'
import { useAuth } from '../context/useAuth.js'
import { useToast } from '../context/useToast.js'
import { projectService } from '../services/projectService.js'
import { taskService } from '../services/taskService.js'
import { downloadCsvBlob } from '../utils/csvExport.js'
import {
  DEFAULT_TASK_PAGE_SIZE,
  TASK_SORT_FIELDS,
} from '../utils/taskQueryEngine.js'

const INITIAL_QUERY = {
  search: '',
  project: 'all',
  status: 'all',
  assignee: 'all',
  priority: 'all',
  overdueOnly: false,
  sortBy: TASK_SORT_FIELDS.UPDATED_AT,
  sortOrder: 'desc',
  page: 1,
  limit: DEFAULT_TASK_PAGE_SIZE,
}

export default function AllTasksPage() {
  const { user, isManager } = useAuth()
  const toast = useToast()
  const outletContext = useOutletContext() || {}
  const refreshAlertCount = outletContext.refreshAlertCount

  const [query, setQuery] = useState(INITIAL_QUERY)
  const [reloadTick, setReloadTick] = useState(0)
  const [tasks, setTasks] = useState([])
  const [pagination, setPagination] = useState({
    totalItems: 0,
    page: 1,
    limit: DEFAULT_TASK_PAGE_SIZE,
    totalPages: 1,
    hasPrevPage: false,
    hasNextPage: false,
  })
  const [projects, setProjects] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  const [selectedTaskIds, setSelectedTaskIds] = useState([])
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false)
  const [bulkReport, setBulkReport] = useState(null)
  const [isExporting, setIsExporting] = useState(false)
  const [isCreateOpen, setIsCreateOpen] = useState(false)

  // Deduplicated team members across visible active projects
  const eligibleAssignees = useMemo(() => {
    const memberMap = new Map()
    for (const proj of projects) {
      for (const member of proj.memberDetails || []) {
        if (member && !memberMap.has(member._id)) {
          memberMap.set(member._id, member)
        }
      }
    }
    return Array.from(memberMap.values()).sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || '')),
    )
  }, [projects])

  const hasActiveFilters =
    Boolean(query.search.trim()) ||
    query.project !== 'all' ||
    query.status !== 'all' ||
    query.assignee !== 'all' ||
    query.priority !== 'all' ||
    Boolean(query.overdueOnly) ||
    query.sortBy !== TASK_SORT_FIELDS.UPDATED_AT ||
    query.sortOrder !== 'desc'

  const triggerReload = () => {
    setIsLoading(true)
    setErrorMessage('')
    setReloadTick((n) => n + 1)
  }

  useEffect(() => {
    if (!user) return undefined
    let isMounted = true
    const controller = new AbortController()

    Promise.all([
      taskService.queryTasks(query, user, { signal: controller.signal }),
      projectService.getActiveProjects(user),
    ])
      .then(([queryResult, projectList]) => {
        if (!isMounted) return
        const currentTasks = queryResult?.tasks || []
        const currentPagination = queryResult?.pagination || {
          totalItems: currentTasks.length,
          page: 1,
          limit: query.limit,
          totalPages: 1,
          hasPrevPage: false,
          hasNextPage: false,
        }

        if (query.page > currentPagination.totalPages) {
          setQuery((prev) => prev === query ? { ...prev, page: currentPagination.totalPages } : prev)
          return
        }
        setTasks(currentTasks)
        setPagination(currentPagination)
        setProjects(projectList)

        // Prune selections that are no longer on the visible page.
        const visibleIds = new Set(currentTasks.map((t) => t._id))
        setSelectedTaskIds((prev) => prev.filter((id) => visibleIds.has(id)))

        setErrorMessage('')
        setIsLoading(false)
      })
      .catch((error) => {
        if (!isMounted) return
        setErrorMessage(
          error?.response?.data?.message ||
            error?.message ||
            'Unable to load tasks.',
        )
        setIsLoading(false)
      })

    return () => {
      isMounted = false
      controller.abort()
    }
  }, [user, query, reloadTick])

  const handleChangeFilterField = (field, value) => {
    setIsLoading(true)
    setSelectedTaskIds([])
    setQuery((prev) => ({
      ...prev,
      [field]: value,
      page: 1,
    }))
  }

  const handleResetFilters = () => {
    setIsLoading(true)
    setSelectedTaskIds([])
    setQuery((prev) => ({
      ...INITIAL_QUERY,
      limit: prev.limit,
    }))
  }

  const handlePageChange = (nextPage) => {
    setIsLoading(true)
    setSelectedTaskIds([])
    setQuery((prev) => ({
      ...prev,
      page: nextPage,
    }))
  }

  const handleLimitChange = (nextLimit) => {
    setIsLoading(true)
    setSelectedTaskIds([])
    setQuery((prev) => ({
      ...prev,
      limit: nextLimit,
      page: 1,
    }))
  }

  const handleToggleTask = (taskId) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : [...prev, taskId],
    )
  }

  const handleToggleAllPage = (pageTaskIds, shouldSelect) => {
    if (shouldSelect) {
      setSelectedTaskIds(pageTaskIds)
    } else {
      setSelectedTaskIds([])
    }
  }

  const handleTaskCreated = async (createdTask) => {
    setIsCreateOpen(false)
    setSelectedTaskIds([])
    triggerReload()
    if (typeof refreshAlertCount === 'function') {
      await refreshAlertCount()
    }
    toast.success(
      `Created ${createdTask.taskKey}`,
      `${createdTask.title} added in Backlog.`,
    )
  }

  const handleApplyBulkAction = async (actionPayload) => {
    if (!user || selectedTaskIds.length === 0) return

    setIsBulkSubmitting(true)
    try {
      const report = await taskService.bulkUpdateTasks(
        {
          ...actionPayload,
          taskIds: selectedTaskIds,
        },
        user,
      )

      setSelectedTaskIds([])
      setBulkReport(report)
      triggerReload()

      if (typeof refreshAlertCount === 'function') {
        await refreshAlertCount()
      }

      const { succeededCount, failedCount } = report.summary
      if (failedCount === 0) {
        toast.success(
          'Bulk update complete',
          `Updated ${succeededCount} ${
            succeededCount === 1 ? 'task' : 'tasks'
          }.`,
        )
      } else if (succeededCount > 0) {
        toast.info(
          'Bulk update partially completed',
          `${succeededCount} updated, ${failedCount} rejected.`,
        )
      } else {
        toast.error(
          'Bulk update rejected',
          `All ${failedCount} selected ${
            failedCount === 1 ? 'task failed' : 'tasks failed'
          } validation.`,
        )
      }
    } catch (error) {
      toast.error(
        'Bulk operation failed',
        error?.response?.data?.message ||
          error?.message ||
          'Unable to process bulk update.',
      )
    } finally {
      setIsBulkSubmitting(false)
    }
  }

  const handleExportCsv = async () => {
    if (!user || pagination.totalItems === 0) return
    setIsExporting(true)
    try {
      const { csvContent, filename, exportedCount } =
        await taskService.exportTasksCsv(query, user)
      downloadCsvBlob(csvContent, filename)
      const rowCount =
        exportedCount !== undefined ? exportedCount : pagination.totalItems
      toast.success(
        'CSV export ready',
        `Exported ${rowCount} matching ${
          rowCount === 1 ? 'task' : 'tasks'
        } across all pages.`,
      )
    } catch (error) {
      toast.error(
        'CSV export failed',
        error?.response?.data?.message ||
          error?.message ||
          'Unable to export tasks CSV.',
      )
    } finally {
      setIsExporting(false)
    }
  }

  const hasAccessibleProjects = projects.length > 0

  return (
    <div className="min-w-0">
      <PageHeader
        title="All Tasks"
        description={
          isManager
            ? 'Search, filter, sort, bulk-manage, and export active tasks across portfolio projects.'
            : 'Search, filter, sort, bulk-manage, and export active tasks across projects you belong to.'
        }
        badge={
          !errorMessage ? (
            <span
              data-testid="total-matching-tasks-badge"
              className="inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-primary"
            >
              {pagination.totalItems}{' '}
              {pagination.totalItems === 1 ? 'matching task' : 'matching tasks'}
            </span>
          ) : null
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              onClick={handleExportCsv}
              disabled={isLoading || isExporting || pagination.totalItems === 0}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{isExporting ? 'Exporting...' : 'Export CSV'}</span>
            </Button>

            {hasAccessibleProjects && (
              <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create Task</span>
              </Button>
            )}
          </div>
        }
      />

      <TaskFilterBar
        query={query}
        projects={projects}
        eligibleAssignees={eligibleAssignees}
        hasActiveFilters={hasActiveFilters}
        onChangeField={handleChangeFilterField}
        onReset={handleResetFilters}
      />

      <BulkActionBar
        key={selectedTaskIds.length > 0 ? 'active-selection' : 'idle-selection'}
        selectedCount={selectedTaskIds.length}
        eligibleAssignees={eligibleAssignees}
        isSubmitting={isBulkSubmitting}
        onApply={handleApplyBulkAction}
        onClearSelection={() => setSelectedTaskIds([])}
      />

      {isLoading ? (
        <div className="bg-card rounded-xl border border-slate-200 py-20 flex justify-center">
          <LoadingSpinner label="Querying tasks..." />
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="bg-card rounded-xl border border-red-200 p-6 sm:p-8 text-center max-w-xl mx-auto"
        >
          <div className="mx-auto mb-3 h-11 w-11 rounded-lg bg-red-50 text-danger flex items-center justify-center">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Could not load tasks
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">{errorMessage}</p>
          <div className="mt-5 flex justify-center">
            <Button variant="primary" onClick={triggerReload}>
              Try Again
            </Button>
          </div>
        </div>
      ) : (
        <>
          <TaskTable
            tasks={tasks}
            showProjectColumn={true}
            selectable={true}
            selectedTaskIds={selectedTaskIds}
            onToggleTask={handleToggleTask}
            onToggleAllPage={handleToggleAllPage}
            emptyIcon={hasActiveFilters ? SearchX : ListTodo}
            emptyTitle={
              hasActiveFilters
                ? 'No tasks match your filters'
                : 'No active tasks'
            }
            emptyDescription={
              hasActiveFilters
                ? 'Try broadening your search terms or clearing active filters to view available tasks.'
                : hasAccessibleProjects
                  ? 'No active tasks exist across your visible projects yet.'
                  : 'You do not belong to any active projects yet.'
            }
            emptyAction={
              hasActiveFilters ? (
                <Button variant="secondary" onClick={handleResetFilters}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Reset Filters</span>
                </Button>
              ) : hasAccessibleProjects ? (
                <Button
                  variant="primary"
                  onClick={() => setIsCreateOpen(true)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Task</span>
                </Button>
              ) : null
            }
          />

          {pagination.totalItems > 0 && (
            <Pagination
              pagination={pagination}
              onPageChange={handlePageChange}
              onLimitChange={handleLimitChange}
            />
          )}
        </>
      )}

      {isCreateOpen && hasAccessibleProjects && (
        <TaskFormModal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          mode="create"
          currentUser={user}
          onSaved={handleTaskCreated}
        />
      )}

      <BulkResultModal
        isOpen={Boolean(bulkReport)}
        onClose={() => setBulkReport(null)}
        report={bulkReport}
      />
    </div>
  )
}
