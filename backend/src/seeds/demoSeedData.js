import {
  ROLES,
  TASK_EVENT_TYPES,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from '../constants/domainConstants.js'
import { hashPassword } from '../utils/passwordUtils.js'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const WEEK_MS = 7 * DAY_MS

export const SEED_USER_IDS = Object.freeze({
  AARAV_MANAGER: '675700000000000000000001',
  ELENA_MANAGER: '675700000000000000000002',
  PRIYA_MEMBER: '675700000000000000000003',
  MARCUS_MEMBER: '675700000000000000000004',
  SOFIA_MEMBER: '675700000000000000000005',
  KIRAN_NEW_MEMBER: '675700000000000000000006',
})

export const SEED_PROJECT_IDS = Object.freeze({
  FINX_ACTIVE: '675700000000000000000101',
  HLTH_ACTIVE: '675700000000000000000102',
  RETL_ACTIVE: '675700000000000000000103',
  LEGC_ARCHIVED: '675700000000000000000104',
})

export const SEED_TASK_IDS = Object.freeze({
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
})

/**
 * Public demo login accounts (passwords hashed with bcrypt before database insertion;
 * recorded for reviewer convenience in SUBMISSION.md).
 */
export const DEMO_ACCOUNT_DIRECTORY = Object.freeze([
  {
    _id: SEED_USER_IDS.AARAV_MANAGER,
    name: 'Aarav Mehta',
    email: 'manager@taskflow.demo',
    demoPassword: 'DemoManager!26',
    role: ROLES.MANAGER,
    title: 'Delivery Portfolio Lead',
    avatarColor: '#4F46E5',
  },
  {
    _id: SEED_USER_IDS.ELENA_MANAGER,
    name: 'Elena Rostova',
    email: 'elena@taskflow.demo',
    demoPassword: 'DemoManager!26',
    role: ROLES.MANAGER,
    title: 'Engineering Manager',
    avatarColor: '#0284C7',
  },
  {
    _id: SEED_USER_IDS.PRIYA_MEMBER,
    name: 'Priya Nair',
    email: 'member@taskflow.demo',
    demoPassword: 'DemoMember!26',
    role: ROLES.MEMBER,
    title: 'Senior Full-Stack Engineer',
    avatarColor: '#16A34A',
  },
  {
    _id: SEED_USER_IDS.MARCUS_MEMBER,
    name: 'Marcus Vance',
    email: 'marcus@taskflow.demo',
    demoPassword: 'DemoMember!26',
    role: ROLES.MEMBER,
    title: 'Backend Systems Engineer',
    avatarColor: '#D97706',
  },
  {
    _id: SEED_USER_IDS.SOFIA_MEMBER,
    name: 'Sofia Chen',
    email: 'sofia@taskflow.demo',
    demoPassword: 'DemoMember!26',
    role: ROLES.MEMBER,
    title: 'Product & QA Specialist',
    avatarColor: '#9333EA',
  },
  {
    _id: SEED_USER_IDS.KIRAN_NEW_MEMBER,
    name: 'Kiran Rao',
    email: 'newmember@taskflow.demo',
    demoPassword: 'DemoMember!26',
    role: ROLES.MEMBER,
    title: 'Associate Engineer (Unassigned to Projects)',
    avatarColor: '#64748B',
  },
])

function getUtcWeekStartMs(referenceDate) {
  const d =
    referenceDate instanceof Date ? referenceDate : new Date(referenceDate)
  const utcDay = d.getUTCDay()
  const daysSinceMonday = (utcDay + 6) % 7
  return Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate() - daysSinceMonday,
    0,
    0,
    0,
    0,
  )
}

/**
 * Generates deterministic, relative-date demo documents matching the TaskFlow
 * frontend reference dataset with bcrypt-hashed user passwords.
 */
export async function buildDemoSeedPayload(referenceDate = new Date()) {
  const anchorMs =
    referenceDate instanceof Date
      ? referenceDate.getTime()
      : new Date(referenceDate).getTime()
  const currentWeekStartMs = getUtcWeekStartMs(new Date(anchorMs))
  const currentWeekEndMs = currentWeekStartMs + WEEK_MS - 1

  const dateFromAnchor = (offsetDays, hourUtc = 12) => {
    const d = new Date(anchorMs + offsetDays * DAY_MS)
    d.setUTCHours(hourUtc, 0, 0, 0)
    return d
  }

  const dateInTrailingWeek = (weeksAgo, dayOffsetInWeek = 2, hourUtc = 14) => {
    const weekStart = currentWeekStartMs - weeksAgo * WEEK_MS
    const candidate = weekStart + dayOffsetInWeek * DAY_MS + hourUtc * HOUR_MS
    if (weeksAgo === 0 && candidate >= anchorMs) {
      return new Date(Math.floor((currentWeekStartMs + anchorMs) / 2))
    }
    return new Date(candidate)
  }

  const dateUpcomingInCurrentWeek = () => {
    const candidate = currentWeekEndMs - 5 * HOUR_MS
    if (candidate > anchorMs) {
      return new Date(candidate)
    }
    return new Date(Math.floor((anchorMs + currentWeekEndMs) / 2))
  }

  // Pre-hash the two distinct demo passwords once for fast seeding
  const [managerHash, memberHash] = await Promise.all([
    hashPassword('DemoManager!26'),
    hashPassword('DemoMember!26'),
  ])

  const userOffsets = [-60, -58, -55, -50, -45, -2]
  const users = DEMO_ACCOUNT_DIRECTORY.map((account, idx) => ({
    _id: account._id,
    name: account.name,
    email: account.email,
    passwordHash:
      account.role === ROLES.MANAGER ? managerHash : memberHash,
    role: account.role,
    title: account.title,
    avatarColor: account.avatarColor,
    createdAt: dateFromAnchor(userOffsets[idx] ?? -10, 9),
    updatedAt: dateFromAnchor(-2, 9),
  }))

  const projects = [
    {
      _id: SEED_PROJECT_IDS.FINX_ACTIVE,
      key: 'FINX',
      name: 'FinTech Client Portal Redesign',
      description:
        'End-to-end redesign of client onboarding, KYC document verification, and compliance reporting.',
      owner: SEED_USER_IDS.AARAV_MANAGER,
      members: [
        SEED_USER_IDS.AARAV_MANAGER,
        SEED_USER_IDS.PRIYA_MEMBER,
        SEED_USER_IDS.MARCUS_MEMBER,
      ],
      isArchived: false,
      archivedAt: null,
      taskSeq: 6,
      createdAt: dateFromAnchor(-50, 10),
      updatedAt: dateFromAnchor(-1, 15),
    },
    {
      _id: SEED_PROJECT_IDS.HLTH_ACTIVE,
      key: 'HLTH',
      name: 'HealthSync Patient Intake API',
      description:
        'FHIR-compliant patient intake service, consent workflows, and HIPAA audit logging.',
      owner: SEED_USER_IDS.AARAV_MANAGER,
      members: [
        SEED_USER_IDS.AARAV_MANAGER,
        SEED_USER_IDS.PRIYA_MEMBER,
        SEED_USER_IDS.SOFIA_MEMBER,
      ],
      isArchived: false,
      archivedAt: null,
      taskSeq: 4,
      createdAt: dateFromAnchor(-45, 11),
      updatedAt: dateFromAnchor(-2, 16),
    },
    {
      _id: SEED_PROJECT_IDS.RETL_ACTIVE,
      key: 'RETL',
      name: 'OmniRetail Inventory Forecasting',
      description:
        'Weekly demand forecasting pipeline and multi-warehouse replenishment alerts.',
      owner: SEED_USER_IDS.ELENA_MANAGER,
      members: [
        SEED_USER_IDS.ELENA_MANAGER,
        SEED_USER_IDS.MARCUS_MEMBER,
        SEED_USER_IDS.SOFIA_MEMBER,
      ],
      isArchived: false,
      archivedAt: null,
      taskSeq: 3,
      createdAt: dateFromAnchor(-35, 9),
      updatedAt: dateFromAnchor(-1, 11),
    },
    {
      _id: SEED_PROJECT_IDS.LEGC_ARCHIVED,
      key: 'LEGC',
      name: 'Legacy ERP Data Migration',
      description:
        'Historical ledger extraction and checksum verification prior to ERP sun-setting.',
      owner: SEED_USER_IDS.AARAV_MANAGER,
      members: [SEED_USER_IDS.AARAV_MANAGER, SEED_USER_IDS.PRIYA_MEMBER],
      isArchived: true,
      archivedAt: dateFromAnchor(-7, 17),
      taskSeq: 2,
      createdAt: dateFromAnchor(-55, 10),
      updatedAt: dateFromAnchor(-7, 17),
    },
  ]

  const tasks = [
    {
      _id: SEED_TASK_IDS.FINX_1,
      project: SEED_PROJECT_IDS.FINX_ACTIVE,
      taskKey: 'FINX-1',
      title: 'Finalize compliance onboarding wireframes',
      description:
        'Sign off low- and high-fidelity wireframes with client legal and compliance stakeholders.',
      status: TASK_STATUSES.DONE,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.MEDIUM,
      dueDate: dateInTrailingWeek(2, 5, 17),
      dueDateRevision: 0,
      completedAt: dateInTrailingWeek(2, 4, 15),
      assignees: [SEED_USER_IDS.AARAV_MANAGER, SEED_USER_IDS.PRIYA_MEMBER],
      blockedBy: [],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateFromAnchor(-30, 9),
      updatedAt: dateInTrailingWeek(2, 4, 15),
    },
    {
      _id: SEED_TASK_IDS.FINX_2,
      project: SEED_PROJECT_IDS.FINX_ACTIVE,
      taskKey: 'FINX-2',
      title: 'Build KYC document upload validation service',
      description:
        'Enforce PDF/PNG MIME checks, checksum generation, and 10MB payload limits.',
      status: TASK_STATUSES.IN_PROGRESS,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.URGENT,
      dueDate: dateInTrailingWeek(1, 3, 18),
      dueDateRevision: 0,
      completedAt: null,
      assignees: [SEED_USER_IDS.PRIYA_MEMBER, SEED_USER_IDS.MARCUS_MEMBER],
      blockedBy: [],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateFromAnchor(-14, 10),
      updatedAt: dateFromAnchor(-1, 14),
    },
    {
      _id: SEED_TASK_IDS.FINX_3,
      project: SEED_PROJECT_IDS.FINX_ACTIVE,
      taskKey: 'FINX-3',
      title: 'Integrate third-party KYC verification webhook',
      description:
        'Process signed webhook callbacks for verification pass/manual-review states. Blocked pending upload service completion.',
      status: TASK_STATUSES.BLOCKED,
      blockedFromStatus: TASK_STATUSES.IN_PROGRESS,
      priority: TASK_PRIORITIES.HIGH,
      dueDate: dateInTrailingWeek(0, 0, 9),
      dueDateRevision: 0,
      completedAt: null,
      assignees: [SEED_USER_IDS.PRIYA_MEMBER],
      blockedBy: [SEED_TASK_IDS.FINX_2],
      alertDismissals: [
        {
          user: SEED_USER_IDS.PRIYA_MEMBER,
          dismissedAt: dateFromAnchor(0, 8),
          dueDateRevision: 0,
        },
      ],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateFromAnchor(-10, 11),
      updatedAt: dateFromAnchor(-1, 9),
    },
    {
      _id: SEED_TASK_IDS.FINX_4,
      project: SEED_PROJECT_IDS.FINX_ACTIVE,
      taskKey: 'FINX-4',
      title: 'Implement role-based compliance CSV export',
      description:
        'Allow account managers to export filtered onboarding status summaries. Reopened after v1 schema expansion.',
      status: TASK_STATUSES.IN_REVIEW,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.MEDIUM,
      dueDate: dateUpcomingInCurrentWeek(),
      dueDateRevision: 0,
      completedAt: null,
      assignees: [SEED_USER_IDS.MARCUS_MEMBER, SEED_USER_IDS.AARAV_MANAGER],
      blockedBy: [SEED_TASK_IDS.FINX_1],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateInTrailingWeek(6, 0, 10),
      updatedAt: dateFromAnchor(-1, 16),
    },
    {
      _id: SEED_TASK_IDS.FINX_5,
      project: SEED_PROJECT_IDS.FINX_ACTIVE,
      taskKey: 'FINX-5',
      title: 'Add multi-currency fee breakdown drawer',
      description:
        'Display FX rate timestamps and settlement fee tiers on client statements.',
      status: TASK_STATUSES.BACKLOG,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.LOW,
      dueDate: dateFromAnchor(10, 18),
      dueDateRevision: 0,
      completedAt: null,
      assignees: [SEED_USER_IDS.PRIYA_MEMBER],
      blockedBy: [],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateFromAnchor(-6, 13),
      updatedAt: dateFromAnchor(-6, 13),
    },
    {
      _id: SEED_TASK_IDS.FINX_6,
      project: SEED_PROJECT_IDS.FINX_ACTIVE,
      taskKey: 'FINX-6',
      title: 'Configure automated AML screening threshold rules',
      description:
        'Deploy rule configuration table and validation checks for high-value transfers.',
      status: TASK_STATUSES.DONE,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.HIGH,
      dueDate: dateInTrailingWeek(0, 1, 18),
      dueDateRevision: 0,
      completedAt: dateInTrailingWeek(0, 0, 11),
      assignees: [SEED_USER_IDS.PRIYA_MEMBER, SEED_USER_IDS.AARAV_MANAGER],
      blockedBy: [],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateFromAnchor(-11, 10),
      updatedAt: dateInTrailingWeek(0, 0, 11),
    },
    {
      _id: SEED_TASK_IDS.HLTH_1,
      project: SEED_PROJECT_IDS.HLTH_ACTIVE,
      taskKey: 'HLTH-1',
      title: 'Define HL7 FHIR R4 patient intake mappings',
      description:
        'Map clinic intake JSON fields to canonical FHIR Patient and QuestionnaireResponse resources.',
      status: TASK_STATUSES.DONE,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.HIGH,
      dueDate: dateInTrailingWeek(1, 5, 18),
      dueDateRevision: 0,
      completedAt: dateInTrailingWeek(1, 4, 14),
      assignees: [SEED_USER_IDS.PRIYA_MEMBER, SEED_USER_IDS.SOFIA_MEMBER],
      blockedBy: [],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateFromAnchor(-24, 9),
      updatedAt: dateInTrailingWeek(1, 4, 14),
    },
    {
      _id: SEED_TASK_IDS.HLTH_2,
      project: SEED_PROJECT_IDS.HLTH_ACTIVE,
      taskKey: 'HLTH-2',
      title: 'Validate HIPAA immutable audit middleware',
      description:
        'Verify every PHI read/write emits an append-only audit entry with actor and correlation ID. Reopened for correlation-header edge case.',
      status: TASK_STATUSES.IN_REVIEW,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.URGENT,
      dueDate: dateInTrailingWeek(1, 6, 18),
      dueDateRevision: 0,
      completedAt: null,
      assignees: [SEED_USER_IDS.PRIYA_MEMBER, SEED_USER_IDS.SOFIA_MEMBER],
      blockedBy: [SEED_TASK_IDS.HLTH_1],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateInTrailingWeek(4, 0, 9),
      updatedAt: dateFromAnchor(-2, 17),
    },
    {
      _id: SEED_TASK_IDS.HLTH_3,
      project: SEED_PROJECT_IDS.HLTH_ACTIVE,
      taskKey: 'HLTH-3',
      title: 'Connect digital patient consent signature flow',
      description:
        'Store timestamped consent artifacts linked to patient intake sessions.',
      status: TASK_STATUSES.IN_PROGRESS,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.HIGH,
      dueDate: dateFromAnchor(8, 18),
      dueDateRevision: 0,
      completedAt: null,
      assignees: [SEED_USER_IDS.SOFIA_MEMBER],
      blockedBy: [SEED_TASK_IDS.HLTH_2],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateFromAnchor(-8, 11),
      updatedAt: dateFromAnchor(-1, 13),
    },
    {
      _id: SEED_TASK_IDS.HLTH_4,
      project: SEED_PROJECT_IDS.HLTH_ACTIVE,
      taskKey: 'HLTH-4',
      title: 'Draft disaster recovery runbook for FHIR document store',
      description:
        'Document RPO/RTO targets and cross-region failover verification checklist.',
      status: TASK_STATUSES.BACKLOG,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.LOW,
      dueDate: null,
      dueDateRevision: 0,
      completedAt: null,
      assignees: [],
      blockedBy: [],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateFromAnchor(-3, 10),
      updatedAt: dateFromAnchor(-3, 10),
    },
    {
      _id: SEED_TASK_IDS.RETL_1,
      project: SEED_PROJECT_IDS.RETL_ACTIVE,
      taskKey: 'RETL-1',
      title: 'Calibrate holiday demand anomaly thresholds',
      description:
        'Tune baseline variance alerts across regional distribution centers.',
      status: TASK_STATUSES.IN_PROGRESS,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.HIGH,
      dueDate: dateInTrailingWeek(1, 5, 18),
      dueDateRevision: 0,
      completedAt: null,
      assignees: [SEED_USER_IDS.MARCUS_MEMBER, SEED_USER_IDS.SOFIA_MEMBER],
      blockedBy: [],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.ELENA_MANAGER,
      createdAt: dateFromAnchor(-15, 9),
      updatedAt: dateFromAnchor(-2, 10),
    },
    {
      _id: SEED_TASK_IDS.RETL_2,
      project: SEED_PROJECT_IDS.RETL_ACTIVE,
      taskKey: 'RETL-2',
      title: 'Document warehouse SKU sync retry policy',
      description:
        'Specify exponential backoff intervals and dead-letter queue alerting for ERP sync jobs.',
      status: TASK_STATUSES.BACKLOG,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.LOW,
      dueDate: null,
      dueDateRevision: 0,
      completedAt: null,
      assignees: [SEED_USER_IDS.MARCUS_MEMBER],
      blockedBy: [],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.ELENA_MANAGER,
      createdAt: dateFromAnchor(-5, 14),
      updatedAt: dateFromAnchor(-5, 14),
    },
    {
      _id: SEED_TASK_IDS.RETL_3,
      project: SEED_PROJECT_IDS.RETL_ACTIVE,
      taskKey: 'RETL-3',
      title: 'Publish Q4 supplier lead-time benchmark table',
      description:
        'Aggregate historical vendor replenishment latency across East and West hubs.',
      status: TASK_STATUSES.DONE,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.MEDIUM,
      dueDate: dateInTrailingWeek(0, 2, 18),
      dueDateRevision: 0,
      completedAt: dateInTrailingWeek(0, 0, 15),
      assignees: [SEED_USER_IDS.MARCUS_MEMBER],
      blockedBy: [],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.ELENA_MANAGER,
      createdAt: dateFromAnchor(-12, 9),
      updatedAt: dateInTrailingWeek(0, 0, 15),
    },
    {
      _id: SEED_TASK_IDS.LEGC_1,
      project: SEED_PROJECT_IDS.LEGC_ARCHIVED,
      taskKey: 'LEGC-1',
      title: 'Export FY24-FY25 general ledger snapshots',
      description: 'Generate verified cold-storage Parquet archives.',
      status: TASK_STATUSES.DONE,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.MEDIUM,
      dueDate: dateInTrailingWeek(3, 4, 18),
      dueDateRevision: 0,
      completedAt: dateInTrailingWeek(3, 3, 16),
      assignees: [SEED_USER_IDS.AARAV_MANAGER],
      blockedBy: [],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateFromAnchor(-40, 10),
      updatedAt: dateInTrailingWeek(3, 3, 16),
    },
    {
      _id: SEED_TASK_IDS.LEGC_2,
      project: SEED_PROJECT_IDS.LEGC_ARCHIVED,
      taskKey: 'LEGC-2',
      title: 'Reconcile archived vendor credit memo checksums',
      description:
        'Deferred prior to project archive; preserved in read-only state unless project is restored.',
      status: TASK_STATUSES.IN_PROGRESS,
      blockedFromStatus: null,
      priority: TASK_PRIORITIES.MEDIUM,
      dueDate: dateFromAnchor(-15, 18),
      dueDateRevision: 0,
      completedAt: null,
      assignees: [SEED_USER_IDS.PRIYA_MEMBER],
      blockedBy: [SEED_TASK_IDS.LEGC_1],
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: SEED_USER_IDS.AARAV_MANAGER,
      createdAt: dateFromAnchor(-30, 11),
      updatedAt: dateFromAnchor(-16, 12),
    },
  ]

  const taskEvents = [
    {
      _id: '675700000000000000005001',
      task: SEED_TASK_IDS.FINX_4,
      actor: SEED_USER_IDS.MARCUS_MEMBER,
      eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
      field: 'status',
      oldValue: TASK_STATUSES.IN_REVIEW,
      newValue: TASK_STATUSES.DONE,
      commentBody: null,
      createdAt: dateInTrailingWeek(6, 3, 16),
    },
    {
      _id: '675700000000000000005002',
      task: SEED_TASK_IDS.FINX_4,
      actor: SEED_USER_IDS.AARAV_MANAGER,
      eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
      field: 'status',
      oldValue: TASK_STATUSES.DONE,
      newValue: TASK_STATUSES.IN_PROGRESS,
      commentBody: null,
      createdAt: dateInTrailingWeek(5, 1, 10),
    },
    {
      _id: '675700000000000000005003',
      task: SEED_TASK_IDS.HLTH_2,
      actor: SEED_USER_IDS.PRIYA_MEMBER,
      eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
      field: 'status',
      oldValue: TASK_STATUSES.IN_REVIEW,
      newValue: TASK_STATUSES.DONE,
      commentBody: null,
      createdAt: dateInTrailingWeek(4, 2, 15),
    },
    {
      _id: '675700000000000000005004',
      task: SEED_TASK_IDS.HLTH_2,
      actor: SEED_USER_IDS.SOFIA_MEMBER,
      eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
      field: 'status',
      oldValue: TASK_STATUSES.DONE,
      newValue: TASK_STATUSES.IN_PROGRESS,
      commentBody: null,
      createdAt: dateInTrailingWeek(3, 1, 11),
    },
    {
      _id: '675700000000000000005005',
      task: SEED_TASK_IDS.LEGC_1,
      actor: SEED_USER_IDS.AARAV_MANAGER,
      eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
      field: 'status',
      oldValue: TASK_STATUSES.IN_REVIEW,
      newValue: TASK_STATUSES.DONE,
      commentBody: null,
      createdAt: dateInTrailingWeek(3, 3, 16),
    },
    {
      _id: '675700000000000000005006',
      task: SEED_TASK_IDS.FINX_1,
      actor: SEED_USER_IDS.AARAV_MANAGER,
      eventType: TASK_EVENT_TYPES.TASK_CREATED,
      field: null,
      oldValue: null,
      newValue: 'Finalize compliance onboarding wireframes',
      commentBody: null,
      createdAt: dateFromAnchor(-30, 9),
    },
    {
      _id: '675700000000000000005007',
      task: SEED_TASK_IDS.FINX_1,
      actor: SEED_USER_IDS.PRIYA_MEMBER,
      eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
      field: 'status',
      oldValue: TASK_STATUSES.IN_REVIEW,
      newValue: TASK_STATUSES.DONE,
      commentBody: null,
      createdAt: dateInTrailingWeek(2, 4, 15),
    },
    {
      _id: '675700000000000000005008',
      task: SEED_TASK_IDS.HLTH_1,
      actor: SEED_USER_IDS.SOFIA_MEMBER,
      eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
      field: 'status',
      oldValue: TASK_STATUSES.IN_REVIEW,
      newValue: TASK_STATUSES.DONE,
      commentBody: null,
      createdAt: dateInTrailingWeek(1, 4, 14),
    },
    {
      _id: '675700000000000000005009',
      task: SEED_TASK_IDS.FINX_6,
      actor: SEED_USER_IDS.PRIYA_MEMBER,
      eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
      field: 'status',
      oldValue: TASK_STATUSES.IN_REVIEW,
      newValue: TASK_STATUSES.DONE,
      commentBody: null,
      createdAt: dateInTrailingWeek(0, 0, 11),
    },
    {
      _id: '675700000000000000005010',
      task: SEED_TASK_IDS.RETL_3,
      actor: SEED_USER_IDS.MARCUS_MEMBER,
      eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
      field: 'status',
      oldValue: TASK_STATUSES.IN_REVIEW,
      newValue: TASK_STATUSES.DONE,
      commentBody: null,
      createdAt: dateInTrailingWeek(0, 0, 15),
    },
    {
      _id: '675700000000000000005011',
      task: SEED_TASK_IDS.FINX_2,
      actor: SEED_USER_IDS.AARAV_MANAGER,
      eventType: TASK_EVENT_TYPES.TASK_CREATED,
      field: null,
      oldValue: null,
      newValue: 'Build KYC document upload validation service',
      commentBody: null,
      createdAt: dateFromAnchor(-14, 10),
    },
    {
      _id: '675700000000000000005012',
      task: SEED_TASK_IDS.FINX_2,
      actor: SEED_USER_IDS.AARAV_MANAGER,
      eventType: TASK_EVENT_TYPES.ASSIGNED,
      field: 'assignees',
      oldValue: null,
      newValue: SEED_USER_IDS.PRIYA_MEMBER,
      commentBody: null,
      createdAt: dateFromAnchor(-14, 10),
    },
    {
      _id: '675700000000000000005013',
      task: SEED_TASK_IDS.FINX_2,
      actor: SEED_USER_IDS.PRIYA_MEMBER,
      eventType: TASK_EVENT_TYPES.COMMENT,
      field: null,
      oldValue: null,
      newValue: null,
      commentBody:
        'MIME header sniffing is complete; finishing multi-part stream size enforcement today.',
      createdAt: dateFromAnchor(-1, 14),
    },
    {
      _id: '675700000000000000005014',
      task: SEED_TASK_IDS.FINX_3,
      actor: SEED_USER_IDS.PRIYA_MEMBER,
      eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
      field: 'status',
      oldValue: TASK_STATUSES.IN_PROGRESS,
      newValue: TASK_STATUSES.BLOCKED,
      commentBody: null,
      createdAt: dateFromAnchor(-1, 9),
    },
    {
      _id: '675700000000000000005015',
      task: SEED_TASK_IDS.FINX_3,
      actor: SEED_USER_IDS.PRIYA_MEMBER,
      eventType: TASK_EVENT_TYPES.COMMENT,
      field: null,
      oldValue: null,
      newValue: null,
      commentBody:
        'Blocked on FINX-2 storage key format before enabling webhook signature verification.',
      createdAt: dateFromAnchor(-1, 9),
    },
  ]

  const tasksWithCreation = new Set(
    taskEvents
      .filter(({ eventType }) => eventType === TASK_EVENT_TYPES.TASK_CREATED)
      .map(({ task }) => task),
  )
  for (const task of tasks) {
    if (tasksWithCreation.has(task._id)) continue
    taskEvents.push({
      _id: `675700000000000000006${task._id.slice(-3)}`,
      task: task._id,
      actor: task.createdBy,
      eventType: TASK_EVENT_TYPES.TASK_CREATED,
      field: null,
      oldValue: null,
      newValue: task.title,
      commentBody: null,
      metadata: { taskKey: task.taskKey, source: 'demo_seed_fixture' },
      createdAt: task.createdAt,
    })
  }

  return { users, projects, tasks, taskEvents }
}
