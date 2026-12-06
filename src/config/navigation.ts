import type { NavItemConfig, RoleDefinition, UserRole } from '../types/domain';

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: 'citizen',
    name: {
      bn: 'নাগরিক (Citizen)',
      en: 'Citizen',
    },
    shortName: {
      bn: 'নাগরিক',
      en: 'Citizen',
    },
    responsibilities: {
      bn: 'সড়ক বা জনস্থানের সমস্যা প্রতিবেদন জমা দেওয়া, অবস্থান ট্যাগ করা, প্রমাণ সংযুক্ত করা এবং সমাধানের অগ্রগতি অনুসরণ করা।',
      en: 'Submit road or public-space problem reports, tag locations, attach supporting evidence, and track issue resolution progress.',
    },
    defaultPage: 'overview',
    keyFRs: ['FR1', 'FR2', 'FR3', 'FR4', 'FR5', 'FR6', 'FR18', 'FR19', 'FR20', 'FR23'],
  },
  {
    id: 'municipal_authority',
    name: {
      bn: 'পৌর কর্তৃপক্ষ (Municipal Authority)',
      en: 'Municipal Authority',
    },
    shortName: {
      bn: 'পৌর কর্তৃপক্ষ',
      en: 'Municipal Auth',
    },
    responsibilities: {
      bn: 'প্রতিবেদন পর্যালোচনা, তীব্রতা ও অগ্রাধিকার মূল্যায়ন, রক্ষণাবেক্ষণ কাজ বণ্টন, সমাধান তদারকি এবং বিশ্লেষণ প্রতিবেদন দেখা।',
      en: 'Review submitted reports, assess issue severity and priority, assign maintenance teams, monitor resolution, and view analytics.',
    },
    defaultPage: 'overview',
    keyFRs: ['FR1–FR3', 'FR7', 'FR8', 'FR9', 'FR10', 'FR15–FR17', 'FR20–FR24', 'FR27', 'FR28'],
  },
  {
    id: 'maintenance_team',
    name: {
      bn: 'রক্ষণাবেক্ষণ দল (Maintenance Team)',
      en: 'Maintenance Team',
    },
    shortName: {
      bn: 'রক্ষণাবেক্ষণ দল',
      en: 'Maintenance',
    },
    responsibilities: {
      bn: 'নির্ধারিত কাজ পর্যালোচনা, মাঠপর্যায়ের পরিদর্শন, অগ্রগতির হালনাগাদ নথিভুক্ত করা এবং মেরামত শেষে সমাধান চিহ্নিত করা।',
      en: 'Review assigned tasks, record field inspection and maintenance progress updates, and mark problems resolved upon verification.',
    },
    defaultPage: 'maintenance_queue',
    keyFRs: ['FR1–FR3', 'FR7', 'FR9', 'FR10', 'FR17', 'FR20', 'FR21', 'FR24', 'FR25', 'FR26', 'FR28'],
  },
  {
    id: 'traffic_safety',
    name: {
      bn: 'ট্রাফিক ও নিরাপত্তা কর্তৃপক্ষ',
      en: 'Traffic & Safety Authority',
    },
    shortName: {
      bn: 'ট্রাফিক নিরাপত্তা',
      en: 'Traffic & Safety',
    },
    responsibilities: {
      bn: 'দুর্ঘটনাপ্রবণ ও ঝুঁকিপূর্ণ সড়ক নজরদারি, জলাবদ্ধতা পর্যবেক্ষণ, উচ্চ-অগ্রাধিকার সতর্কতা গ্রহণ ও প্রতিবেদন দাখিল।',
      en: 'Monitor accident-prone and hazardous road zones, track waterlogging hotspots, receive priority alerts, and file safety reports.',
    },
    defaultPage: 'waterlogging_hazards',
    keyFRs: ['FR7', 'FR8', 'FR15', 'FR18', 'FR19', 'FR20', 'FR21', 'FR22', 'FR23'],
  },
  {
    id: 'administrator',
    name: {
      bn: 'সিস্টেম অ্যাডমিনিস্ট্রেটর (Administrator)',
      en: 'Administrator',
    },
    shortName: {
      bn: 'অ্যাডমিন',
      en: 'Admin',
    },
    responsibilities: {
      bn: 'ব্যবহারকারী অ্যাকাউন্ট ও অনুমোদিত অ্যাক্সেস পরিচালনা, ডেটা বৈধতা তদারকি এবং কেন্দ্রীয় ডেটা ও সিস্টেম পরিচালনা।',
      en: 'Manage authorized user access and account statuses, oversee data validation rules, and govern centralized storage and operations.',
    },
    defaultPage: 'admin_governance',
    keyFRs: ['FR1–FR3', 'FR10', 'FR13', 'FR14', 'FR22', 'FR28'],
  },
  {
    id: 'iot_data_team',
    name: {
      bn: 'আইওটি ও ডেটা টিম (IoT/Data Team)',
      en: 'IoT / Data Team',
    },
    shortName: {
      bn: 'আইওটি ও ডেটা',
      en: 'IoT / Data',
    },
    responsibilities: {
      bn: 'বাস্তব বা সিমুলেটেড আইওটি সেন্সর ডেটা সংগ্রহ, এপিআই-ভিত্তিক ডেটা ইনজেশন এবং পেলোড বৈধতা ও কারিগরি সমন্বয়।',
      en: 'Support IoT and simulated sensor data streams, operate API-based data ingestion endpoints, and maintain validation pipelines.',
    },
    defaultPage: 'iot_ingestion',
    keyFRs: ['FR11', 'FR12', 'FR13', 'FR14', 'FR15'],
  },
];

export const ALL_ROLES: UserRole[] = ROLE_DEFINITIONS.map((r) => r.id);

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'overview',
    section: 'core',
    label: { bn: 'ড্যাশবোর্ড ওভারভিউ', en: 'Dashboard Overview' },
    description: {
      bn: 'ভূমিকা-ভিত্তিক অপারেশনাল সারসংক্ষেপ, পরিসংখ্যান ও সক্রিয় সড়ক প্রতিবেদন',
      en: 'Role-tailored operational summary, visual analytics, and active road queue',
    },
    allowedRoles: ALL_ROLES,
    relatedFRs: ['FR7', 'FR23', 'FR27'],
    phaseLabel: { bn: 'মূল কর্মক্ষেত্র', en: 'Workspace' },
  },
  {
    id: 'report_issue',
    section: 'core',
    label: { bn: 'সমস্যা প্রতিবেদন', en: 'Report Road Issue' },
    description: {
      bn: 'নতুন সড়ক বা জনস্থানের সমস্যা জমা, অবস্থান ট্যাগ ও প্রমাণ সংযুক্তি',
      en: 'Submit road or public-space problems with geo-coordinates and supporting evidence',
    },
    allowedRoles: ['citizen', 'municipal_authority', 'maintenance_team', 'traffic_safety', 'administrator'],
    relatedFRs: ['FR4', 'FR5', 'FR6', 'FR8', 'FR18', 'FR19'],
    phaseLabel: { bn: 'প্রতিবেদন', en: 'Reporting' },
  },
  {
    id: 'track_reports',
    section: 'core',
    label: { bn: 'অবস্থা ট্র্যাকিং', en: 'Issue Tracking' },
    description: {
      bn: 'জমাকৃত প্রতিবেদনের বর্তমান অবস্থা ও সমাধান অগ্রগতি অনুসরণ',
      en: 'Follow report statuses, triage milestones, and resolution history',
    },
    allowedRoles: ['citizen', 'municipal_authority', 'maintenance_team', 'traffic_safety', 'administrator'],
    relatedFRs: ['FR23', 'FR28'],
    phaseLabel: { bn: 'অগ্রগতি', en: 'Tracking' },
  },
  {
    id: 'smart_map',
    section: 'monitoring',
    label: { bn: 'স্মার্ট ম্যাপ ও ফিল্টার', en: 'Smart Map & Filters' },
    description: {
      bn: 'এলাকা, ক্যাটাগরি, তীব্রতা ও অবস্থা অনুযায়ী ইন্টারঅ্যাক্টিভ সড়ক মানচিত্র',
      en: 'Interactive map visualization filterable by area, category, severity, and status',
    },
    allowedRoles: ALL_ROLES,
    relatedFRs: ['FR5', 'FR20', 'FR21'],
    phaseLabel: { bn: 'মানচিত্র', en: 'Mapping' },
  },
  {
    id: 'waterlogging_hazards',
    section: 'monitoring',
    label: { bn: 'জলাবদ্ধতা ও ঝুঁকি সতর্কতা', en: 'Waterlogging & Hazards' },
    description: {
      bn: 'জলাবদ্ধতা-প্রবণ এবং দুর্ঘটনাপ্রবণ ঝুঁকিপূর্ণ স্থানের নজরদারি ও সতর্কতা',
      en: 'Monitor waterlogging-prone and accident-prone zones with real-time alerts',
    },
    allowedRoles: ['citizen', 'municipal_authority', 'traffic_safety', 'maintenance_team', 'administrator'],
    relatedFRs: ['FR18', 'FR19', 'FR22'],
    phaseLabel: { bn: 'সতর্কতা', en: 'Monitoring' },
  },
  {
    id: 'iot_ingestion',
    section: 'monitoring',
    label: { bn: 'আইওটি ও এআই বিশ্লেষণ', en: 'IoT & AI Analysis' },
    description: {
      bn: 'সেন্সর নিবন্ধন, টেলিমেট্রি এবং এআই তীব্রতা ও অগ্রাধিকার বিশ্লেষণ',
      en: 'Sensor registry, telemetry ingestion, and AI severity & priority triage',
    },
    allowedRoles: ['iot_data_team', 'administrator', 'municipal_authority', 'traffic_safety'],
    relatedFRs: ['FR11', 'FR12', 'FR13', 'FR15', 'FR16', 'FR17'],
    phaseLabel: { bn: 'টেলিমেট্রি ও এআই', en: 'IoT & AI' },
  },
  {
    id: 'authority_review',
    section: 'operations',
    label: { bn: 'কর্তৃপক্ষ পর্যালোচনা ও বণ্টন', en: 'Authority Review & Dispatch' },
    description: {
      bn: 'প্রতিবেদন পর্যালোচনা, তীব্রতা/অগ্রাধিকার যাচাই ও রক্ষণাবেক্ষণ দল নিয়োগ',
      en: 'Review reports, verify severity & priority, and assign maintenance teams',
    },
    allowedRoles: ['municipal_authority', 'traffic_safety', 'administrator'],
    relatedFRs: ['FR9', 'FR10', 'FR16', 'FR17', 'FR24', 'FR26', 'FR28'],
    phaseLabel: { bn: 'কার্যক্রম', en: 'Dispatch' },
  },
  {
    id: 'maintenance_queue',
    section: 'operations',
    label: { bn: 'রক্ষণাবেক্ষণ মাঠ তালিকা', en: 'Maintenance Field Queue' },
    description: {
      bn: 'অর্পিত কাজের পরিদর্শন, অগ্রগতি হালনাগাদ এবং সমাধান নিশ্চিতকরণ',
      en: 'Inspect assigned tasks, log field progress updates, and verify resolution',
    },
    allowedRoles: ['maintenance_team', 'municipal_authority', 'administrator'],
    relatedFRs: ['FR9', 'FR10', 'FR17', 'FR24', 'FR25', 'FR26', 'FR28'],
    phaseLabel: { bn: 'মাঠপর্যায়', en: 'Field Work' },
  },
  {
    id: 'analytics',
    section: 'operations',
    label: { bn: 'বিশ্লেষণ ও প্রবণতা', en: 'Analytics & Trends' },
    description: {
      bn: 'অপারেশনাল পরিসংখ্যান, প্রভাবিত এলাকা ও সমস্যার সমাধান প্রবণতা',
      en: 'Operational analytics, affected area trends, and maintenance performance',
    },
    allowedRoles: ['municipal_authority', 'traffic_safety', 'administrator'],
    relatedFRs: ['FR27', 'FR28'],
    phaseLabel: { bn: 'বিশ্লেষণ', en: 'Analytics' },
  },
  {
    id: 'admin_governance',
    section: 'foundation',
    label: { bn: 'ব্যবহারকারী ও অডিট', en: 'Access & Audit Log' },
    description: {
      bn: 'ব্যবহারকারী ভূমিকা নিয়ন্ত্রণ, ডেটা বৈধতা নীতি ও ইতিহাস পর্যালোচনা',
      en: 'Manage account access, validation governance, and full activity audit logs',
    },
    allowedRoles: ['administrator', 'municipal_authority'],
    relatedFRs: ['FR3', 'FR13', 'FR14', 'FR28'],
    phaseLabel: { bn: 'প্রশাসন', en: 'Governance' },
  },
  {
    id: 'auth_portal',
    section: 'foundation',
    label: { bn: 'সাইন ইন / নিবন্ধন', en: 'Sign In / Sign Up' },
    description: {
      bn: 'নাগরিক ও অনুমোদিত স্টেকহোল্ডার অ্যাকাউন্ট নিবন্ধন ও লগইন',
      en: 'Account registration, credential login, and role-based access gateway',
    },
    allowedRoles: ALL_ROLES,
    relatedFRs: ['FR1', 'FR2', 'FR3'],
    phaseLabel: { bn: 'প্রবেশাধিকার', en: 'Access' },
  },
];
