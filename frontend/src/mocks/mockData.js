import { getUtcWeekStartMs } from '../utils/dateUtils.js'

/**
 * Centralized Day 1 mock fixtures shaped to match Day 2 MongoDB / Mongoose documents.
 * Uses 24-character hex ObjectId strings and relative ISO-8601 timestamps so overdue,
 * current-week, and 8-week historical fixtures stay deterministic whenever opened.
 */

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const WEEK_MS = 7 * DAY_MS
const ANCHOR_TIME = Date.now()
const CURRENT_WEEK_START_MS = getUtcWeekStartMs(new Date(ANCHOR_TIME))
const CURRENT_WEEK_END_MS = CURRENT_WEEK_START_MS + WEEK_MS - 1

const isoFromNow = (offsetDays, hourUtc = 12) => {
  const date = new Date(ANCHOR_TIME + offsetDays * DAY_MS)
  date.setUTCHours(hourUtc, 0, 0, 0)
  return date.toISOString()
}

/**
 * Returns an ISO timestamp inside a specific trailing UTC week (`weeksAgo = 0` is current week).
 * For `weeksAgo = 0`, clamps strictly before `ANCHOR_TIME` so historical events are never in the future.
 */
const isoInTrailingWeek = (weeksAgo, dayOffsetInWeek = 2, hourUtc = 14) => {
  const weekStart = CURRENT_WEEK_START_MS - weeksAgo * WEEK_MS
  const candidate = weekStart + dayOffsetInWeek * DAY_MS + hourUtc * HOUR_MS
  if (weeksAgo === 0 && candidate >= ANCHOR_TIME) {
    // Clamp safely inside [CURRENT_WEEK_START_MS, ANCHOR_TIME]
    const midpoint = Math.floor((CURRENT_WEEK_START_MS + ANCHOR_TIME) / 2)
    return new Date(midpoint).toISOString()
  }
  return new Date(candidate).toISOString()
}

/**
 * Returns an upcoming ISO timestamp guaranteed to fall inside the current Monday-to-Sunday UTC week
 * (between ANCHOR_TIME and Sunday 23:59:59.999Z) for deterministic "Due This Week" testing.
 */
const isoUpcomingInCurrentWeek = () => {
  const candidate = CURRENT_WEEK_END_MS - 5 * HOUR_MS
  if (candidate > ANCHOR_TIME) {
    return new Date(candidate).toISOString()
  }
  return new Date(
    Math.floor((ANCHOR_TIME + CURRENT_WEEK_END_MS) / 2),
  ).toISOString()
}

export const USER_IDS = {
  AARAV_MANAGER: '675700000000000000000001',
  ELENA_MANAGER: '675700000000000000000002',
  PRIYA_MEMBER: '675700000000000000000003',
  MARCUS_MEMBER: '675700000000000000000004',
  SOFIA_MEMBER: '675700000000000000000005',
  KIRAN_NEW_MEMBER: '675700000000000000000006',
}

export const PROJECT_IDS = {
  FINX_ACTIVE: '675700000000000000000101',
  HLTH_ACTIVE: '675700000000000000000102',
  RETL_ACTIVE: '675700000000000000000103',
  LEGC_ARCHIVED: '675700000000000000000104',
}

export const TASK_IDS = {
  FINX_1: '675700000000000000001001',
  FINX_2: '675700000000000000001002',
  FINX_3: '675700000000000000001003',
  FINX_4: '675700000000000000001004',
  FINX_5: '675700000000000000001005',
  HLTH_1: '675700000000000000001006',
  HLTH_2: '675700000000000000001007',
  HLTH_3: '675700000000000000001008',
  RETL_1: '675700000000000000001009',
  RETL_2: '675700000000000000001010',
  LEGC_1: '675700000000000000001011',
  LEGC_2: '675700000000000000001012',
  FINX_6: '675700000000000000001013',
  HLTH_4: '675700000000000000001014',
  RETL_3: '675700000000000000001015',
}

/**
 * User DTO records (never contain password fields).
 */
export const MOCK_USERS = [
  {
    _id: USER_IDS.AARAV_MANAGER,
    name: 'Aarav Mehta',
    email: 'manager@taskflow.demo',
    role: 'manager',
    title: 'Delivery Portfolio Lead',
    avatarColor: '#4F46E5',
    createdAt: isoFromNow(-60, 9),
    updatedAt: isoFromNow(-5, 9),
  },
  {
    _id: USER_IDS.ELENA_MANAGER,
    name: 'Elena Rostova',
    email: 'elena@taskflow.demo',
    role: 'manager',
    title: 'Engineering Manager',
    avatarColor: '#0284C7',
    createdAt: isoFromNow(-58, 9),
    updatedAt: isoFromNow(-4, 9),
  },
  {
    _id: USER_IDS.PRIYA_MEMBER,
    name: 'Priya Nair',
    email: 'member@taskflow.demo',
    role: 'member',
    title: 'Senior Full-Stack Engineer',
    avatarColor: '#16A34A',
    createdAt: isoFromNow(-55, 9),
    updatedAt: isoFromNow(-2, 9),
  },
  {
    _id: USER_IDS.MARCUS_MEMBER,
    name: 'Marcus Vance',
    email: 'marcus@taskflow.demo',
    role: 'member',
    title: 'Backend Systems Engineer',
    avatarColor: '#D97706',
    createdAt: isoFromNow(-50, 9),
    updatedAt: isoFromNow(-3, 9),
  },
  {
    _id: USER_IDS.SOFIA_MEMBER,
    name: 'Sofia Chen',
    email: 'sofia@taskflow.demo',
    role: 'member',
    title: 'Product & QA Specialist',
    avatarColor: '#9333EA',
    createdAt: isoFromNow(-45, 9),
    updatedAt: isoFromNow(-1, 9),
  },
  {
    _id: USER_IDS.KIRAN_NEW_MEMBER,
    name: 'Kiran Rao',
    email: 'newmember@taskflow.demo',
    role: 'member',
    title: 'Associate Engineer (Unassigned to Projects)',
    avatarColor: '#64748B',
    createdAt: isoFromNow(-2, 9),
    updatedAt: isoFromNow(-2, 9),
  },
]

/**
 * Demo-only credential table for Day 1 frontend mock authentication.
 * Not a security boundary; Day 2 replaces this with bcrypt verification on Express.
 */
export const MOCK_DEMO_CREDENTIALS = [
  {
    userId: USER_IDS.AARAV_MANAGER,
    email: 'manager@taskflow.demo',
    demoPasscode: 'DemoManager!26',
    label: 'Manager Demo (Aarav Mehta)',
  },
  {
    userId: USER_IDS.ELENA_MANAGER,
    email: 'elena@taskflow.demo',
    demoPasscode: 'DemoManager!26',
    label: 'Manager Demo 2 (Elena Rostova)',
  },
  {
    userId: USER_IDS.PRIYA_MEMBER,
    email: 'member@taskflow.demo',
    demoPasscode: 'DemoMember!26',
    label: 'Member Demo (Priya Nair)',
  },
  {
    userId: USER_IDS.MARCUS_MEMBER,
    email: 'marcus@taskflow.demo',
    demoPasscode: 'DemoMember!26',
    label: 'Member Demo 2 (Marcus Vance)',
  },
  {
    userId: USER_IDS.SOFIA_MEMBER,
    email: 'sofia@taskflow.demo',
    demoPasscode: 'DemoMember!26',
    label: 'Member Demo 3 (Sofia Chen)',
  },
  {
    userId: USER_IDS.KIRAN_NEW_MEMBER,
    email: 'newmember@taskflow.demo',
    demoPasscode: 'DemoMember!26',
    label: 'Empty Workspace Member Demo (Kiran Rao)',
  },
]

/**
 * Projects covering active and archived states and distinct team memberships.
 * Note:
 * - Priya (member@taskflow.demo) belongs to FINX, HLTH, and archived LEGC (not RETL).
 * - Kiran (newmember@taskflow.demo) belongs to 0 projects for empty-dashboard state testing.
 */
export const MOCK_PROJECTS = [
  {
    _id: PROJECT_IDS.FINX_ACTIVE,
    key: 'FINX',
    name: 'FinTech Client Portal Redesign',
    description:
      'End-to-end redesign of client onboarding, KYC document verification, and compliance reporting.',
    owner: USER_IDS.AARAV_MANAGER,
    members: [
      USER_IDS.AARAV_MANAGER,
      USER_IDS.PRIYA_MEMBER,
      USER_IDS.MARCUS_MEMBER,
    ],
    isArchived: false,
    archivedAt: null,
    taskSeq: 6,
    createdAt: isoFromNow(-50, 10),
    updatedAt: isoFromNow(-1, 15),
  },
  {
    _id: PROJECT_IDS.HLTH_ACTIVE,
    key: 'HLTH',
    name: 'HealthSync Patient Intake API',
    description:
      'FHIR-compliant patient intake service, consent workflows, and HIPAA audit logging.',
    owner: USER_IDS.AARAV_MANAGER,
    members: [
      USER_IDS.AARAV_MANAGER,
      USER_IDS.PRIYA_MEMBER,
      USER_IDS.SOFIA_MEMBER,
    ],
    isArchived: false,
    archivedAt: null,
    taskSeq: 4,
    createdAt: isoFromNow(-45, 11),
    updatedAt: isoFromNow(-2, 16),
  },
  {
    _id: PROJECT_IDS.RETL_ACTIVE,
    key: 'RETL',
    name: 'OmniRetail Inventory Forecasting',
    description:
      'Weekly demand forecasting pipeline and multi-warehouse replenishment alerts.',
    owner: USER_IDS.ELENA_MANAGER,
    members: [
      USER_IDS.ELENA_MANAGER,
      USER_IDS.MARCUS_MEMBER,
      USER_IDS.SOFIA_MEMBER,
    ],
    isArchived: false,
    archivedAt: null,
    taskSeq: 3,
    createdAt: isoFromNow(-35, 9),
    updatedAt: isoFromNow(-1, 11),
  },
  {
    _id: PROJECT_IDS.LEGC_ARCHIVED,
    key: 'LEGC',
    name: 'Legacy ERP Data Migration',
    description:
      'Historical ledger extraction and checksum verification prior to ERP sun-setting.',
    owner: USER_IDS.AARAV_MANAGER,
    members: [USER_IDS.AARAV_MANAGER, USER_IDS.PRIYA_MEMBER],
    isArchived: true,
    archivedAt: isoFromNow(-7, 17),
    taskSeq: 2,
    createdAt: isoFromNow(-55, 10),
    updatedAt: isoFromNow(-7, 17),
  },
]

/**
 * Tasks covering all 5 statuses, single/multiple/unassigned assignees, same-project dependencies,
 * overdue/current-week/future/null due dates, archived project exclusion, and alert dismissals.
 */
export const MOCK_TASKS = [
  {
    _id: TASK_IDS.FINX_1,
    project: PROJECT_IDS.FINX_ACTIVE,
    taskKey: 'FINX-1',
    title: 'Finalize compliance onboarding wireframes',
    description:
      'Sign off low- and high-fidelity wireframes with client legal and compliance stakeholders.',
    status: 'Done',
    blockedFromStatus: null,
    priority: 'medium',
    dueDate: isoInTrailingWeek(2, 5, 17),
    completedAt: isoInTrailingWeek(2, 4, 15),
    assignees: [USER_IDS.AARAV_MANAGER, USER_IDS.PRIYA_MEMBER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-30, 9),
    updatedAt: isoInTrailingWeek(2, 4, 15),
  },
  {
    _id: TASK_IDS.FINX_2,
    project: PROJECT_IDS.FINX_ACTIVE,
    taskKey: 'FINX-2',
    title: 'Build KYC document upload validation service',
    description:
      'Enforce PDF/PNG MIME checks, checksum generation, and 10MB payload limits.',
    status: 'In Progress',
    blockedFromStatus: null,
    priority: 'urgent',
    dueDate: isoInTrailingWeek(1, 3, 18),
    completedAt: null,
    assignees: [USER_IDS.PRIYA_MEMBER, USER_IDS.MARCUS_MEMBER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-14, 10),
    updatedAt: isoFromNow(-1, 14),
  },
  {
    _id: TASK_IDS.FINX_3,
    project: PROJECT_IDS.FINX_ACTIVE,
    taskKey: 'FINX-3',
    title: 'Integrate third-party KYC verification webhook',
    description:
      'Process signed webhook callbacks for verification pass/manual-review states. Blocked pending upload service completion.',
    status: 'Blocked',
    blockedFromStatus: 'In Progress',
    priority: 'high',
    dueDate: isoInTrailingWeek(0, 0, 9),
    completedAt: null,
    assignees: [USER_IDS.PRIYA_MEMBER],
    blockedBy: [TASK_IDS.FINX_2],
    // Priya dismissed this alert on her own assigned task; dashboard Overdue KPI still counts it!
    alertDismissals: [
      {
        user: USER_IDS.PRIYA_MEMBER,
        dismissedAt: isoFromNow(0, 8),
      },
    ],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-10, 11),
    updatedAt: isoFromNow(-1, 9),
  },
  {
    _id: TASK_IDS.FINX_4,
    project: PROJECT_IDS.FINX_ACTIVE,
    taskKey: 'FINX-4',
    title: 'Implement role-based compliance CSV export',
    description:
      'Allow account managers to export filtered onboarding status summaries. Reopened after v1 schema expansion.',
    status: 'In Review',
    blockedFromStatus: null,
    priority: 'medium',
    dueDate: isoUpcomingInCurrentWeek(),
    completedAt: null,
    assignees: [USER_IDS.MARCUS_MEMBER, USER_IDS.AARAV_MANAGER],
    blockedBy: [TASK_IDS.FINX_1],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoInTrailingWeek(6, 0, 10),
    updatedAt: isoFromNow(-1, 16),
  },
  {
    _id: TASK_IDS.FINX_5,
    project: PROJECT_IDS.FINX_ACTIVE,
    taskKey: 'FINX-5',
    title: 'Add multi-currency fee breakdown drawer',
    description:
      'Display FX rate timestamps and settlement fee tiers on client statements.',
    status: 'Backlog',
    blockedFromStatus: null,
    priority: 'low',
    dueDate: isoFromNow(10, 18),
    completedAt: null,
    assignees: [USER_IDS.PRIYA_MEMBER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-6, 13),
    updatedAt: isoFromNow(-6, 13),
  },
  {
    _id: TASK_IDS.FINX_6,
    project: PROJECT_IDS.FINX_ACTIVE,
    taskKey: 'FINX-6',
    title: 'Configure automated AML screening threshold rules',
    description:
      'Deploy rule configuration table and validation checks for high-value transfers.',
    status: 'Done',
    blockedFromStatus: null,
    priority: 'high',
    dueDate: isoInTrailingWeek(0, 1, 18),
    completedAt: isoInTrailingWeek(0, 0, 11),
    assignees: [USER_IDS.PRIYA_MEMBER, USER_IDS.AARAV_MANAGER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-11, 10),
    updatedAt: isoInTrailingWeek(0, 0, 11),
  },
  {
    _id: TASK_IDS.HLTH_1,
    project: PROJECT_IDS.HLTH_ACTIVE,
    taskKey: 'HLTH-1',
    title: 'Define HL7 FHIR R4 patient intake mappings',
    description:
      'Map clinic intake JSON fields to canonical FHIR Patient and QuestionnaireResponse resources.',
    status: 'Done',
    blockedFromStatus: null,
    priority: 'high',
    dueDate: isoInTrailingWeek(1, 5, 18),
    completedAt: isoInTrailingWeek(1, 4, 14),
    assignees: [USER_IDS.PRIYA_MEMBER, USER_IDS.SOFIA_MEMBER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-24, 9),
    updatedAt: isoInTrailingWeek(1, 4, 14),
  },
  {
    _id: TASK_IDS.HLTH_2,
    project: PROJECT_IDS.HLTH_ACTIVE,
    taskKey: 'HLTH-2',
    title: 'Validate HIPAA immutable audit middleware',
    description:
      'Verify every PHI read/write emits an append-only audit entry with actor and correlation ID. Reopened for correlation-header edge case.',
    status: 'In Review',
    blockedFromStatus: null,
    priority: 'urgent',
    dueDate: isoInTrailingWeek(1, 6, 18),
    completedAt: null,
    assignees: [USER_IDS.PRIYA_MEMBER, USER_IDS.SOFIA_MEMBER],
    blockedBy: [TASK_IDS.HLTH_1],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoInTrailingWeek(4, 0, 9),
    updatedAt: isoFromNow(-2, 17),
  },
  {
    _id: TASK_IDS.HLTH_3,
    project: PROJECT_IDS.HLTH_ACTIVE,
    taskKey: 'HLTH-3',
    title: 'Connect digital patient consent signature flow',
    description:
      'Store timestamped consent artifacts linked to patient intake sessions.',
    status: 'In Progress',
    blockedFromStatus: null,
    priority: 'high',
    dueDate: isoFromNow(8, 18),
    completedAt: null,
    assignees: [USER_IDS.SOFIA_MEMBER],
    blockedBy: [TASK_IDS.HLTH_2],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-8, 11),
    updatedAt: isoFromNow(-1, 13),
  },
  {
    _id: TASK_IDS.HLTH_4,
    project: PROJECT_IDS.HLTH_ACTIVE,
    taskKey: 'HLTH-4',
    title: 'Draft disaster recovery runbook for FHIR document store',
    description:
      'Document RPO/RTO targets and cross-region failover verification checklist.',
    status: 'Backlog',
    blockedFromStatus: null,
    priority: 'low',
    dueDate: null,
    completedAt: null,
    assignees: [],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-3, 10),
    updatedAt: isoFromNow(-3, 10),
  },
  {
    _id: TASK_IDS.RETL_1,
    project: PROJECT_IDS.RETL_ACTIVE,
    taskKey: 'RETL-1',
    title: 'Calibrate holiday demand anomaly thresholds',
    description:
      'Tune baseline variance alerts across regional distribution centers.',
    status: 'In Progress',
    blockedFromStatus: null,
    priority: 'high',
    dueDate: isoInTrailingWeek(1, 5, 18),
    completedAt: null,
    assignees: [USER_IDS.MARCUS_MEMBER, USER_IDS.SOFIA_MEMBER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.ELENA_MANAGER,
    createdAt: isoFromNow(-15, 9),
    updatedAt: isoFromNow(-2, 10),
  },
  {
    _id: TASK_IDS.RETL_2,
    project: PROJECT_IDS.RETL_ACTIVE,
    taskKey: 'RETL-2',
    title: 'Document warehouse SKU sync retry policy',
    description:
      'Specify exponential backoff intervals and dead-letter queue alerting for ERP sync jobs.',
    status: 'Backlog',
    blockedFromStatus: null,
    priority: 'low',
    dueDate: null,
    completedAt: null,
    assignees: [USER_IDS.MARCUS_MEMBER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.ELENA_MANAGER,
    createdAt: isoFromNow(-5, 14),
    updatedAt: isoFromNow(-5, 14),
  },
  {
    _id: TASK_IDS.RETL_3,
    project: PROJECT_IDS.RETL_ACTIVE,
    taskKey: 'RETL-3',
    title: 'Publish Q4 supplier lead-time benchmark table',
    description:
      'Aggregate historical vendor replenishment latency across East and West hubs.',
    status: 'Done',
    blockedFromStatus: null,
    priority: 'medium',
    dueDate: isoInTrailingWeek(0, 2, 18),
    completedAt: isoInTrailingWeek(0, 0, 15),
    assignees: [USER_IDS.MARCUS_MEMBER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.ELENA_MANAGER,
    createdAt: isoFromNow(-12, 9),
    updatedAt: isoInTrailingWeek(0, 0, 15),
  },
  {
    _id: TASK_IDS.LEGC_1,
    project: PROJECT_IDS.LEGC_ARCHIVED,
    taskKey: 'LEGC-1',
    title: 'Export FY24-FY25 general ledger snapshots',
    description: 'Generate verified cold-storage Parquet archives.',
    status: 'Done',
    blockedFromStatus: null,
    priority: 'medium',
    dueDate: isoInTrailingWeek(3, 4, 18),
    completedAt: isoInTrailingWeek(3, 3, 16),
    assignees: [USER_IDS.AARAV_MANAGER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-40, 10),
    updatedAt: isoInTrailingWeek(3, 3, 16),
  },
  {
    _id: TASK_IDS.LEGC_2,
    project: PROJECT_IDS.LEGC_ARCHIVED,
    taskKey: 'LEGC-2',
    title: 'Reconcile archived vendor credit memo checksums',
    description:
      'Deferred prior to project archive; preserved in read-only state unless project is restored.',
    status: 'In Progress',
    blockedFromStatus: null,
    priority: 'medium',
    dueDate: isoFromNow(-15, 18),
    completedAt: null,
    assignees: [USER_IDS.PRIYA_MEMBER],
    blockedBy: [TASK_IDS.LEGC_1],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-30, 11),
    updatedAt: isoFromNow(-16, 12),
  },
]

/**
 * Immutable task activity & comment timeline fixtures (append-only collection).
 * Includes historical completion events across the 8-week window, reopened-task
 * completion history (FINX-4 in W-6 and HLTH-2 in W-4), current-week completions
 * (FINX-6 and RETL-3 in W0), and an archived-project completion (LEGC-1 in W-3, excluded from dashboard).
 */
export const MOCK_TASK_EVENTS = [
  // W-6 completion on FINX-4, later reopened in W-5 -> demonstrates historical completion retention
  {
    _id: '675700000000000000005001',
    task: TASK_IDS.FINX_4,
    actor: USER_IDS.MARCUS_MEMBER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'In Review',
    newValue: 'Done',
    commentBody: null,
    createdAt: isoInTrailingWeek(6, 3, 16),
  },
  {
    _id: '675700000000000000005002',
    task: TASK_IDS.FINX_4,
    actor: USER_IDS.AARAV_MANAGER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'Done',
    newValue: 'In Progress',
    commentBody: null,
    createdAt: isoInTrailingWeek(5, 1, 10),
  },
  // W-4 completion on HLTH-2, later reopened in W-3 -> demonstrates historical completion retention
  {
    _id: '675700000000000000005003',
    task: TASK_IDS.HLTH_2,
    actor: USER_IDS.PRIYA_MEMBER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'In Review',
    newValue: 'Done',
    commentBody: null,
    createdAt: isoInTrailingWeek(4, 2, 15),
  },
  {
    _id: '675700000000000000005004',
    task: TASK_IDS.HLTH_2,
    actor: USER_IDS.SOFIA_MEMBER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'Done',
    newValue: 'In Progress',
    commentBody: null,
    createdAt: isoInTrailingWeek(3, 1, 11),
  },
  // W-3 completion on archived LEGC-1 -> excluded from active portfolio dashboard
  {
    _id: '675700000000000000005005',
    task: TASK_IDS.LEGC_1,
    actor: USER_IDS.AARAV_MANAGER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'In Review',
    newValue: 'Done',
    commentBody: null,
    createdAt: isoInTrailingWeek(3, 3, 16),
  },
  // W-2 completion on FINX-1
  {
    _id: '675700000000000000005006',
    task: TASK_IDS.FINX_1,
    actor: USER_IDS.AARAV_MANAGER,
    eventType: 'task_created',
    field: null,
    oldValue: null,
    newValue: 'Finalize compliance onboarding wireframes',
    commentBody: null,
    createdAt: isoFromNow(-30, 9),
  },
  {
    _id: '675700000000000000005007',
    task: TASK_IDS.FINX_1,
    actor: USER_IDS.PRIYA_MEMBER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'In Review',
    newValue: 'Done',
    commentBody: null,
    createdAt: isoInTrailingWeek(2, 4, 15),
  },
  // W-1 completion on HLTH-1
  {
    _id: '675700000000000000005008',
    task: TASK_IDS.HLTH_1,
    actor: USER_IDS.SOFIA_MEMBER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'In Review',
    newValue: 'Done',
    commentBody: null,
    createdAt: isoInTrailingWeek(1, 4, 14),
  },
  // W0 (current week) completion on FINX-6 (visible to Manager and Member Priya)
  {
    _id: '675700000000000000005009',
    task: TASK_IDS.FINX_6,
    actor: USER_IDS.PRIYA_MEMBER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'In Review',
    newValue: 'Done',
    commentBody: null,
    createdAt: isoInTrailingWeek(0, 0, 11),
  },
  // W0 (current week) completion on RETL-3 (visible to Manager; excluded for Member Priya)
  {
    _id: '675700000000000000005010',
    task: TASK_IDS.RETL_3,
    actor: USER_IDS.MARCUS_MEMBER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'In Review',
    newValue: 'Done',
    commentBody: null,
    createdAt: isoInTrailingWeek(0, 0, 15),
  },
  // Activity & comment timeline events on FINX-2 and FINX-3
  {
    _id: '675700000000000000005011',
    task: TASK_IDS.FINX_2,
    actor: USER_IDS.AARAV_MANAGER,
    eventType: 'task_created',
    field: null,
    oldValue: null,
    newValue: 'Build KYC document upload validation service',
    commentBody: null,
    createdAt: isoFromNow(-14, 10),
  },
  {
    _id: '675700000000000000005012',
    task: TASK_IDS.FINX_2,
    actor: USER_IDS.AARAV_MANAGER,
    eventType: 'assigned',
    field: 'assignees',
    oldValue: null,
    newValue: USER_IDS.PRIYA_MEMBER,
    commentBody: null,
    createdAt: isoFromNow(-14, 10),
  },
  {
    _id: '675700000000000000005013',
    task: TASK_IDS.FINX_2,
    actor: USER_IDS.PRIYA_MEMBER,
    eventType: 'comment',
    field: null,
    oldValue: null,
    newValue: null,
    commentBody:
      'MIME header sniffing is complete; finishing multi-part stream size enforcement today.',
    createdAt: isoFromNow(-1, 14),
  },
  {
    _id: '675700000000000000005014',
    task: TASK_IDS.FINX_3,
    actor: USER_IDS.PRIYA_MEMBER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'In Progress',
    newValue: 'Blocked',
    commentBody: null,
    createdAt: isoFromNow(-1, 9),
  },
  {
    _id: '675700000000000000005015',
    task: TASK_IDS.FINX_3,
    actor: USER_IDS.PRIYA_MEMBER,
    eventType: 'comment',
    field: null,
    oldValue: null,
    newValue: null,
    commentBody:
      'Blocked on FINX-2 storage key format before enabling webhook signature verification.',
    createdAt: isoFromNow(-1, 9),
  },
]
