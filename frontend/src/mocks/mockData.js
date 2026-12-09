/**
 * Centralized Day 1 mock fixtures shaped to match Day 2 MongoDB / Mongoose documents.
 * Uses 24-character hex ObjectId strings and relative ISO-8601 timestamps so overdue
 * and upcoming fixtures stay realistic regardless of when the demo is opened.
 */

const DAY_MS = 24 * 60 * 60 * 1000
const ANCHOR_TIME = Date.now()

const isoFromNow = (offsetDays, hourUtc = 12) => {
  const date = new Date(ANCHOR_TIME + offsetDays * DAY_MS)
  date.setUTCHours(hourUtc, 0, 0, 0)
  return date.toISOString()
}

export const USER_IDS = {
  AARAV_MANAGER: '675700000000000000000001',
  ELENA_MANAGER: '675700000000000000000002',
  PRIYA_MEMBER: '675700000000000000000003',
  MARCUS_MEMBER: '675700000000000000000004',
  SOFIA_MEMBER: '675700000000000000000005',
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
]

/**
 * Projects covering active and archived states and distinct team memberships.
 * Note: Priya (member@taskflow.demo) belongs to FINX, HLTH, and archived LEGC,
 * and intentionally does NOT belong to RETL so member project scoping is verifiable.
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
    taskSeq: 5,
    createdAt: isoFromNow(-42, 10),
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
    taskSeq: 3,
    createdAt: isoFromNow(-35, 11),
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
    taskSeq: 2,
    createdAt: isoFromNow(-28, 9),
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
 * Tasks covering all 5 statuses, single & multiple assignees, same-project dependencies,
 * overdue & upcoming due dates, archived project exclusion, and alert dismissal records.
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
    dueDate: isoFromNow(-12, 17),
    completedAt: isoFromNow(-13, 15),
    assignees: [USER_IDS.AARAV_MANAGER, USER_IDS.PRIYA_MEMBER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-25, 9),
    updatedAt: isoFromNow(-13, 15),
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
    dueDate: isoFromNow(-3, 18),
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
    dueDate: isoFromNow(-1, 18),
    completedAt: null,
    assignees: [USER_IDS.PRIYA_MEMBER],
    blockedBy: [TASK_IDS.FINX_2],
    // Priya dismissed this alert on her own assigned task; managers still see it undismissed.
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
      'Allow account managers to export filtered onboarding status summaries.',
    status: 'In Review',
    blockedFromStatus: null,
    priority: 'medium',
    dueDate: isoFromNow(3, 18),
    completedAt: null,
    assignees: [USER_IDS.MARCUS_MEMBER, USER_IDS.AARAV_MANAGER],
    blockedBy: [TASK_IDS.FINX_1],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-9, 10),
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
    _id: TASK_IDS.HLTH_1,
    project: PROJECT_IDS.HLTH_ACTIVE,
    taskKey: 'HLTH-1',
    title: 'Define HL7 FHIR R4 patient intake mappings',
    description:
      'Map clinic intake JSON fields to canonical FHIR Patient and QuestionnaireResponse resources.',
    status: 'Done',
    blockedFromStatus: null,
    priority: 'high',
    dueDate: isoFromNow(-6, 18),
    completedAt: isoFromNow(-6, 14),
    assignees: [USER_IDS.PRIYA_MEMBER, USER_IDS.SOFIA_MEMBER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-20, 9),
    updatedAt: isoFromNow(-6, 14),
  },
  {
    _id: TASK_IDS.HLTH_2,
    project: PROJECT_IDS.HLTH_ACTIVE,
    taskKey: 'HLTH-2',
    title: 'Validate HIPAA immutable audit middleware',
    description:
      'Verify every PHI read/write emits an append-only audit entry with actor and correlation ID.',
    status: 'In Review',
    blockedFromStatus: null,
    priority: 'urgent',
    dueDate: isoFromNow(-4, 18),
    completedAt: null,
    assignees: [USER_IDS.PRIYA_MEMBER, USER_IDS.SOFIA_MEMBER],
    blockedBy: [TASK_IDS.HLTH_1],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-12, 10),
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
    dueDate: isoFromNow(4, 18),
    completedAt: null,
    assignees: [USER_IDS.SOFIA_MEMBER],
    blockedBy: [TASK_IDS.HLTH_2],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-8, 11),
    updatedAt: isoFromNow(-1, 13),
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
    dueDate: isoFromNow(-5, 18),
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
    _id: TASK_IDS.LEGC_1,
    project: PROJECT_IDS.LEGC_ARCHIVED,
    taskKey: 'LEGC-1',
    title: 'Export FY24-FY25 general ledger snapshots',
    description: 'Generate verified cold-storage Parquet archives.',
    status: 'Done',
    blockedFromStatus: null,
    priority: 'medium',
    dueDate: isoFromNow(-20, 18),
    completedAt: isoFromNow(-21, 16),
    assignees: [USER_IDS.AARAV_MANAGER],
    blockedBy: [],
    alertDismissals: [],
    createdBy: USER_IDS.AARAV_MANAGER,
    createdAt: isoFromNow(-40, 10),
    updatedAt: isoFromNow(-21, 16),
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
 * Includes completion events used by historical 8-week throughput analytics.
 */
export const MOCK_TASK_EVENTS = [
  {
    _id: '675700000000000000005001',
    task: TASK_IDS.FINX_1,
    actor: USER_IDS.AARAV_MANAGER,
    eventType: 'task_created',
    field: null,
    oldValue: null,
    newValue: 'Finalize compliance onboarding wireframes',
    commentBody: null,
    createdAt: isoFromNow(-25, 9),
  },
  {
    _id: '675700000000000000005002',
    task: TASK_IDS.FINX_1,
    actor: USER_IDS.PRIYA_MEMBER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'In Review',
    newValue: 'Done',
    commentBody: null,
    createdAt: isoFromNow(-13, 15),
  },
  {
    _id: '675700000000000000005003',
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
    _id: '675700000000000000005004',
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
    _id: '675700000000000000005005',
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
    _id: '675700000000000000005006',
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
    _id: '675700000000000000005007',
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
  {
    _id: '675700000000000000005008',
    task: TASK_IDS.HLTH_1,
    actor: USER_IDS.SOFIA_MEMBER,
    eventType: 'field_changed',
    field: 'status',
    oldValue: 'In Review',
    newValue: 'Done',
    commentBody: null,
    createdAt: isoFromNow(-6, 14),
  },
]
