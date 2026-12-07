import type {
  BilingualText,
  NavSectionId,
  PriorityLevel,
  ReportStatus,
  SeverityLevel,
} from '../types/domain';

export interface AppDictionary {
  brand: {
    name: string;
    tagline: string;
    subtitle: string;
    prototypeNotice: string;
  };
  header: {
    guestBadge: string;
    languageLabel: string;
    openMenu: string;
    closeMenu: string;
    primaryCtaReport: string;
    primaryCtaAuth: string;
    signOut: string;
    signingOut: string;
  };
  navSections: Record<NavSectionId, string>;
  overview: {
    heading: string;
    subheading: string;
    activeRoleLabel: string;
    permittedModulesLabel: string;
    guestRoleName: string;
    guestResponsibilities: string;
    signInPromptBtn: string;
    loadingLabel: string;
    loadError: string;
    retryBtn: string;
    awaitingAiLabel: string;
    dueDatePrefix: string;
    noReadingLabel: string;
    simulatedDisclosure: string;
    metrics: {
      totalReports: string;
      waterloggingZones: string;
      pendingMaintenance: string;
      iotNodesOnline: string;
      resolvedIssues: string;
      mappedPins: string;
    };
    kpiLabels: Record<
      | 'my_total_reports'
      | 'my_open_reports'
      | 'my_active_reports'
      | 'my_resolved_reports'
      | 'total_reports'
      | 'awaiting_assignment'
      | 'active_maintenance'
      | 'resolved_reports'
      | 'assigned_tasks'
      | 'pending_inspection'
      | 'in_progress_tasks'
      | 'completed_tasks'
      | 'waterlogging_reports'
      | 'hazard_high_risk'
      | 'iot_nodes_online'
      | 'unread_alerts'
      | 'registered_users'
      | 'audit_history_records'
      | 'registered_sensors'
      | 'ingested_readings'
      | 'ai_analyses',
      string
    >;
    kpiSecondaryLabels: {
      awaitingVerificationSuffix: string;
      verifiedResolvedSuffix: string;
      resolvedSuffix: string;
      simulatedSuffix: string;
      governanceLogsSuffix: string;
    };
    scopeQueues: Record<
      | 'guest_public_map'
      | 'citizen_own_reports'
      | 'municipal_operations'
      | 'maintenance_assigned_tasks'
      | 'traffic_safety_monitoring'
      | 'admin_system_overview'
      | 'iot_telemetry_registry',
      {
        title: string;
        subtitle: string;
        emptyTitle: string;
        emptyBody: string;
        emptyCtaLabel?: string;
        emptyCtaPage?: 'report_issue' | 'smart_map' | 'iot_ingestion' | 'maintenance_queue' | 'auth_portal';
      }
    >;
    pipelineTitle: string;
    pipelineSubtitle: string;
    pipelineSteps: {
      step: string;
      title: string;
      frRef: string;
      detail: string;
    }[];
    chartsSectionTitle: string;
    chartsSectionSubtitle: string;
    nearbyAreasTitle: string;
    nearbyAreasSubtitle: string;
    maintenanceBannerTitle: string;
    maintenanceBannerCaption: string;
    recentQueueTitle: string;
    recentQueueSubtitle: string;
    viewAllMap: string;
    tableHeaders: {
      id: string;
      issue: string;
      location: string;
      severity: string;
      status: string;
      action: string;
      sensorId: string;
      sensorTypeOrigin: string;
      lastReading: string;
      assignmentStatus: string;
    };
    inspectAction: string;
    roleResponsibilitiesTitle: string;
    quickJumpTitle: string;
  };
  moduleShell: {
    foundationBadge: string;
    coveredFRsLabel: string;
    authorizedRolesLabel: string;
    targetEntitiesLabel: string;
    integrationModeLabel: string;
    realIntegration: string;
    simulatedIntegration: string;
    plannedWorkflowTitle: string;
    interactivePreviewTitle: string;
    openArchitectureBtn: string;
    backToOverviewBtn: string;
    authPreview: {
      signInTab: string;
      signUpTab: string;
      emailLabel: string;
      passwordLabel: string;
      roleSelectLabel: string;
      fullNameLabel: string;
      phoneLabel: string;
      submitNote: string;
    };
    reportPreview: {
      titleLabel: string;
      categoryLabel: string;
      coordsLabel: string;
      evidenceLabel: string;
      validateCoordsBtn: string;
      validCoordsMsg: string;
      invalidCoordsMsg: string;
    };
    mapPreview: {
      filterCategory: string;
      filterSeverity: string;
      filterStatus: string;
      allOption: string;
      coordinatesHeader: string;
      noMatches: string;
    };
    iotPreview: {
      sourceLabel: string;
      endpointLabel: string;
      validationRuleLabel: string;
    };
  };
  architecture: {
    pageTitle: string;
    pageSubtitle: string;
    tabs: {
      frMatrix: string;
      actorsRbac: string;
      databaseErd: string;
      integrationsPlan: string;
    };
    searchPlaceholder: string;
    allModulesFilter: string;
    allStatusesFilter: string;
    frColumns: {
      id: string;
      requirement: string;
      stakeholders: string;
      targetPage: string;
      status: string;
      evidence: string;
    };
    actorColumns: {
      role: string;
      responsibilities: string;
      keyFRs: string;
      defaultRoute: string;
    };
    erdColumns: {
      entity: string;
      keys: string;
      fields: string;
      usedBy: string;
    };
    integrationSection: {
      realTitle: string;
      simulatedTitle: string;
      planTitle: string;
      limitationsTitle: string;
      realItems: string[];
      simulatedItems: string[];
      roadmapPhases: {
        phase: string;
        title: string;
        scope: string;
      }[];
      limitationsItems: string[];
    };
  };
  statuses: Record<ReportStatus, string>;
  severities: Record<SeverityLevel, string>;
  priorities: Record<PriorityLevel, string>;
  moduleGroups: Record<
    'auth' | 'reporting' | 'iot_ai' | 'mapping_alerts' | 'maintenance_analytics',
    string
  >;
  foundationStatuses: Record<
    'implemented' | 'partially_implemented' | 'planned' | 'not_verified',
    string
  >;
  auth: {
    pageTitle: string;
    pageSubtitle: string;
    signInTab: string;
    signUpTab: string;
    bootstrapTab: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    signInBtn: string;
    signUpBtn: string;
    bootstrapBtn: string;
    submittingBtn: string;
    citizenRoleRuleNotice: string;
    bootstrapNotice: string;
    validation: Record<string, string>;
    errors: Record<string, string>;
  };
  admin: {
    pageTitle: string;
    pageSubtitle: string;
    directoryTitle: string;
    totalUsersLabel: string;
    activeUsersLabel: string;
    pendingUsersLabel: string;
    suspendedUsersLabel: string;
    searchLabel: string;
    searchPlaceholder: string;
    filterRoleLabel: string;
    filterStatusLabel: string;
    sortLabel: string;
    sortOptions: {
      newest: string;
      oldest: string;
      name_asc: string;
      role: string;
    };
    resetFiltersBtn: string;
    retryBtn: string;
    emptyDirectory: string;
    selfProtectedTag: string;
    prevPageBtn: string;
    nextPageBtn: string;
    pageIndicator: string;
    createUserTitle: string;
    createUserBtn: string;
    creatingBtn: string;
    roleLabel: string;
    statusLabel: string;
    tableHeaders: {
      name: string;
      contact: string;
      role: string;
      status: string;
      created: string;
    };
    accountStatuses: Record<'active' | 'pending' | 'suspended', string>;
    createSuccess: string;
    updateSuccess: string;
    municipalReadOnlyTitle: string;
    municipalReadOnlyBody: string;
    rbacCheckVerified: string;
    tabs: {
      users: string;
      audit: string;
    };
    actionsLabel: string;
    activateBtn: string;
    suspendBtn: string;
    audit: {
      heading: string;
      subtitle: string;
      totalRecords: string;
      totalGovernanceLogs: string;
      trackedReports: string;
      activeAccounts: string;
      suspendedAccounts: string;
      filterSource: string;
      sourceOptions: {
        all: string;
        report_history: string;
        governance: string;
      };
      filterStatus: string;
      filterRole: string;
      searchPlaceholder: string;
      allOption: string;
      resetBtn: string;
      emptyHistory: string;
      governanceHeading: string;
      emptyGovernance: string;
      noCorrelation: string;
      columns: {
        timestamp: string;
        report: string;
        transition: string;
        actor: string;
        remarks: string;
      };
      governanceColumns: {
        timestamp: string;
        action: string;
        actor: string;
        summary: string;
      };
    };
  };
  reportForm: {
    pageTitle: string;
    pageSubtitle: string;
    titleLabel: string;
    titlePlaceholder: string;
    categoryLabel: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    locationSectionTitle: string;
    areaLabel: string;
    areaPlaceholder: string;
    addressLabel: string;
    addressPlaceholder: string;
    latitudeLabel: string;
    longitudeLabel: string;
    useGpsBtn: string;
    gpsLoadingBtn: string;
    gpsAccuracyNote: string;
    gpsPermissionDenied: string;
    gpsUnavailable: string;
    gpsOutsideBangladesh: string;
    mapPickerTitle: string;
    mapPickerHint: string;
    mapModeNational: string;
    mapModeDhaka: string;
    coordsValidMsg: string;
    coordsPendingMsg: string;
    evidenceSectionTitle: string;
    evidenceHint: string;
    selectFilesBtn: string;
    removeFileBtn: string;
    submitBtn: string;
    submittingBtn: string;
    successTitle: string;
    successBody: string;
    generatedIdLabel: string;
    trackNewReportBtn: string;
    submitAnotherBtn: string;
    referenceGuideTitle: string;
    referenceGuideSubtitle: string;
    referenceDisclaimer: string;
    referenceCategories: {
      pothole: string;
      waterlogging: string;
      damaged_road: string;
      broken_drainage: string;
      traffic_hazard: string;
    };
    validation: Record<string, string>;
  };
  tracking: {
    pageTitle: string;
    pageSubtitle: string;
    searchPlaceholder: string;
    searchBtn: string;
    showAllBtn: string;
    myReportsHeading: string;
    allReportsHeading: string;
    emptyList: string;
    selectPrompt: string;
    reportIdLabel: string;
    submittedAtLabel: string;
    submittedByLabel: string;
    locationLabel: string;
    evidenceHeading: string;
    noEvidence: string;
    addEvidenceLabel: string;
    uploadEvidenceBtn: string;
    uploadingBtn: string;
    evidenceUploadedMsg: string;
    viewPdfLabel: string;
    historyHeading: string;
    initialStatusTag: string;
    statusUpdateTitle: string;
    newStatusLabel: string;
    remarksLabel: string;
    remarksPlaceholder: string;
    saveStatusBtn: string;
    savingStatusBtn: string;
    statusUpdatedMsg: string;
    errors: Record<string, string>;
  };
  iotAi: {
    pageTitle: string;
    pageSubtitle: string;
    tabs: {
      sensorsTelemetry: string;
      aiAnalysis: string;
    };
    metrics: {
      registeredSensors: string;
      onlineSensors: string;
      totalReadings: string;
      aiAnalyses: string;
    };
    sensorTypes: Record<'water_depth' | 'road_vibration' | 'traffic_density' | 'visibility', string>;
    sourceTypes: Record<'physical_iot' | 'simulated_iot' | 'external_api', string>;
    telemetryOrigins: Record<'SIMULATED' | 'PHYSICAL_IOT' | 'EXTERNAL_API', string>;
    sensorStatuses: Record<'online' | 'intermittent' | 'offline', string>;
    sensorsHeading: string;
    noSensors: string;
    seedSimulatedBtn: string;
    seedingBtn: string;
    simulateBatchBtn: string;
    simulatingBtn: string;
    registerSensorTitle: string;
    sensorIdLabel: string;
    sensorTypeLabel: string;
    sourceTypeLabel: string;
    sensorStatusLabel: string;
    registerSensorBtn: string;
    registeringSensorBtn: string;
    ingestTitle: string;
    ingestBtn: string;
    ingestingBtn: string;
    dataTypeLabel: string;
    valueLabel: string;
    unitLabel: string;
    linkedReportOptionalLabel: string;
    noLinkedReport: string;
    lastReadingLabel: string;
    noReadingYet: string;
    readingsHeading: string;
    noReadings: string;
    aiStatusGeminiReady: string;
    aiStatusFallbackMode: string;
    analyzeFormTitle: string;
    selectReportLabel: string;
    selectReadingOptionalLabel: string;
    noAutoReadingOption: string;
    forceReanalyzeLabel: string;
    runAnalysisBtn: string;
    runningAnalysisBtn: string;
    noReportsPrompt: string;
    goToReportBtn: string;
    analysisResultTitle: string;
    analysisHistoryTitle: string;
    noAnalysesYet: string;
    sourceLabelGemini: string;
    sourceLabelFallback: string;
    confidenceLabel: string;
    priorityScoreLabel: string;
    reasoningLabel: string;
    factorsLabel: string;
    sensorContextLabel: string;
    reusedNotice: string;
    readOnlyTelemetryNote: string;
    aiPipelineClarification: string;
    errors: Record<string, string>;
  };
  smartMap: {
    pageTitle: string;
    pageSubtitle: string;
    metrics: {
      totalMatched: string;
      mappedPins: string;
      unmappedCount: string;
      criticalHigh: string;
    };
    filters: {
      title: string;
      categoryLabel: string;
      severityLabel: string;
      statusLabel: string;
      areaLabel: string;
      dateFromLabel: string;
      dateToLabel: string;
      searchPlaceholder: string;
      allOption: string;
      unclassifiedOption: string;
      resetBtn: string;
    };
    viewModes: {
      label: string;
      pins: string;
      clusters: string;
      heatmap: string;
    };
    mapControls: {
      fitVisibleBtn: string;
      dhakaViewBtn: string;
      bangladeshViewBtn: string;
      legendTitle: string;
      categoryLegendTitle: string;
      severityLegendTitle: string;
      osmNote: string;
      privacyNotice: string;
      heatmapHint: string;
    };
    affectedAreasTitle: string;
    affectedAreasSubtitle: string;
    affectedAreasEmpty: string;
    totalIssuesLabel: string;
    openLabel: string;
    resolvedLabel: string;
    criticalHighLabel: string;
    listHeading: string;
    noMatches: string;
    selectedReportHeading: string;
    selectPinHint: string;
    coordsLabel: string;
    severityLabel: string;
    unclassifiedBadge: string;
    evidenceCountLabel: string;
    viewTrackingBtn: string;
    openMonitoringBtn: string;
    unmappedTitle: string;
    unmappedHint: string;
    outsideBoundsLabel: string;
    invalidCoordsLabel: string;
  };
  monitoringAlerts: {
    pageTitle: string;
    pageSubtitle: string;
    tabs: {
      waterlogging: string;
      hazards: string;
      alerts: string;
    };
    thresholdLevels: Record<'normal' | 'elevated' | 'critical', string>;
    waterlogging: {
      heading: string;
      subtitle: string;
      thresholdTitle: string;
      thresholdNormal: string;
      thresholdElevated: string;
      thresholdCritical: string;
      reportsHeading: string;
      noReports: string;
      sensorsHeading: string;
      noSensors: string;
      readingsHeading: string;
      noReadings: string;
      simulatedBanner: string;
      refreshBtn: string;
    };
    hazards: {
      heading: string;
      subtitle: string;
      filterCategoryLabel: string;
      filterSeverityLabel: string;
      allOption: string;
      inferredNotice: string;
      reportsHeading: string;
      noReports: string;
      sensorsHeading: string;
      noSensors: string;
      originReportedBadge: string;
      originInferredBadge: string;
      thresholdsTitle: string;
    };
    alerts: {
      bellLabel: string;
      drawerTitle: string;
      drawerSubtitle: string;
      unreadSuffix: string;
      emptyTitle: string;
      emptyBody: string;
      nonRecipientNote: string;
      markReadBtn: string;
      markUnreadBtn: string;
      markAllReadBtn: string;
      viewOnMapBtn: string;
      openAlertsCenterBtn: string;
      evaluateTitle: string;
      selectReportLabel: string;
      evaluateBtn: string;
      evaluatingBtn: string;
      evaluateSuccess: string;
      evaluateNoNew: string;
      filterAll: string;
      filterUnread: string;
      simulatedTag: string;
      alertTypes: Record<'new_issue' | 'high_priority' | 'waterlogging_warning' | 'hazard_zone', string>;
      workflowEvents: Record<
        | 'assignment_created'
        | 'maintenance_progress'
        | 'completion_requested'
        | 'report_resolved'
        | 'rework_requested'
        | 'authority_status_update',
        string
      >;
    };
  };
  authorityReview: {
    pageTitle: string;
    pageSubtitle: string;
    metrics: {
      totalReports: string;
      awaitingAssignment: string;
      inMaintenance: string;
      awaitingVerification: string;
      resolvedTotal: string;
    };
    filters: {
      statusLabel: string;
      categoryLabel: string;
      searchPlaceholder: string;
      allOption: string;
      resetBtn: string;
    };
    readOnlyBanner: string;
    privacyBanner: string;
    queueHeading: string;
    emptyList: string;
    selectPrompt: string;
    openMapBtn: string;
    verificationRequiredBadge: string;
    reportSummaryHeading: string;
    submittedByLabel: string;
    aiSectionHeading: string;
    noAiYet: string;
    evidenceHeading: string;
    noEvidence: string;
    editSectionHeading: string;
    titleLabel: string;
    categoryLabel: string;
    areaLabel: string;
    addressLabel: string;
    descriptionLabel: string;
    editRemarksLabel: string;
    editRemarksPlaceholder: string;
    saveDetailsBtn: string;
    savingDetailsBtn: string;
    detailsSavedMsg: string;
    statusSectionHeading: string;
    newStatusLabel: string;
    statusRemarksLabel: string;
    statusRemarksPlaceholder: string;
    saveStatusBtn: string;
    savingStatusBtn: string;
    statusSavedMsg: string;
    assignSectionHeading: string;
    assigneeLabel: string;
    noActiveTeams: string;
    dueDateLabel: string;
    assignRemarksLabel: string;
    assignRemarksPlaceholder: string;
    assignBtn: string;
    assigningBtn: string;
    assignedMsg: string;
    activeAssignmentNotice: string;
    verifySectionHeading: string;
    verifyPrompt: string;
    verifyRemarksLabel: string;
    verifyRemarksPlaceholder: string;
    approveResolvedBtn: string;
    returnWorkBtn: string;
    verifyingBtn: string;
    approvedMsg: string;
    returnedMsg: string;
    assignmentsHistoryHeading: string;
    noAssignmentsYet: string;
    historyHeading: string;
    errors: Record<string, string>;
  };
  maintenanceQueue: {
    pageTitle: string;
    pageSubtitle: string;
    metrics: {
      totalAssigned: string;
      pendingAccept: string;
      inProgress: string;
      awaitingVerification: string;
    };
    filterStatusLabel: string;
    allAssignmentsOption: string;
    assignmentStatuses: Record<'pending' | 'accepted' | 'in_progress' | 'completed', string>;
    updateTypes: Record<'inspection' | 'progress' | 'resolution', string>;
    authorityOversightBanner: string;
    emptyQueue: string;
    selectPrompt: string;
    assignedByLabel: string;
    assignedToLabel: string;
    dueDateLabel: string;
    locationLabel: string;
    openMapBtn: string;
    severityLabel: string;
    unclassifiedBadge: string;
    evidenceHeading: string;
    addFieldEvidenceLabel: string;
    uploadEvidenceBtn: string;
    uploadingEvidenceBtn: string;
    evidenceSavedMsg: string;
    submitUpdateHeading: string;
    updateTypeLabel: string;
    remarksLabel: string;
    remarksPlaceholder: string;
    submitUpdateBtn: string;
    submitCompletionBtn: string;
    submittingBtn: string;
    updateSavedMsg: string;
    completionRequestedBanner: string;
    resolvedClosedBanner: string;
    updatesTimelineHeading: string;
    noUpdatesYet: string;
    reportHistoryHeading: string;
    errors: Record<string, string>;
  };
  analyticsPage: {
    pageTitle: string;
    pageSubtitle: string;
    filters: {
      dateFromLabel: string;
      dateToLabel: string;
      categoryLabel: string;
      statusLabel: string;
      areaLabel: string;
      granularityLabel: string;
      allOption: string;
      resetBtn: string;
    };
    granularities: {
      daily: string;
      weekly: string;
      monthly: string;
    };
    kpis: {
      totalReports: string;
      openQueue: string;
      assignedActive: string;
      resolvedReports: string;
      resolutionRate: string;
      avgPriority: string;
    };
    categoryBreakdownTitle: string;
    severityBreakdownTitle: string;
    priorityBreakdownTitle: string;
    waterloggingHazardTitle: string;
    waterloggingReportsLabel: string;
    hazardReportsLabel: string;
    highCriticalLabel: string;
    waterReadingsLabel: string;
    hazardReadingsLabel: string;
    simulatedDisclosure: string;
    workloadTitle: string;
    noMaintenanceTeams: string;
    workloadHeaders: {
      teamMember: string;
      status: string;
      pending: string;
      inProgress: string;
      awaitingVerify: string;
      resolved: string;
      total: string;
    };
    trendsTitle: string;
    trendsSubtitle: string;
    submittedLegend: string;
    resolvedLegend: string;
    emptyData: string;
    resolvedSuffix: string;
    unclassifiedLabel: string;
    charts: {
      statusChartTitle: string;
      statusChartSubtitle: string;
      areaChartTitle: string;
      areaChartSubtitle: string;
      categoryChartSubtitle: string;
      severityChartSubtitle: string;
      priorityChartSubtitle: string;
      maintenanceChartTitle: string;
      maintenanceChartSubtitle: string;
      iotChartTitle: string;
      iotChartSubtitle: string;
      iotVolumeTrendTitle: string;
      loading: string;
      error: string;
      retry: string;
      empty: string;
      totalLabel: string;
      resolvedLabel: string;
      assignedLabel: string;
      completedLabel: string;
      verifiedLabel: string;
      onlineLabel: string;
      intermittentLabel: string;
      offlineLabel: string;
      readingsLabel: string;
      elevatedLabel: string;
      simulatedSensorsLabel: string;
      realSensorsLabel: string;
      noTelemetry: string;
      rateLabel: string;
    };
  };
  footer: {
    academicNote: string;
    versionNote: string;
  };
}

export const TRANSLATIONS: Record<'bn' | 'en', AppDictionary> = {
  bn: {
    brand: {
      name: 'পথসেবা',
      tagline: 'স্মার্ট সড়ক, নিরাপদ বাংলাদেশ।',
      subtitle: 'আইওটি ও এআই-ভিত্তিক সড়ক সহায়তা ও ঝুঁকি সতর্কতা প্ল্যাটফর্ম',
      prototypeNotice:
        'পথসেবা নাগরিক সড়ক সহায়তা ও পৌর ঝুঁকি পর্যবেক্ষণ প্ল্যাটফর্ম',
    },
    header: {
      guestBadge: 'অতিথি দৃশ্য',
      languageLabel: 'ভাষা নির্বাচন',
      openMenu: 'নেভিগেশন মেনু খুলুন',
      closeMenu: 'নেভিগেশন মেনু বন্ধ করুন',
      primaryCtaReport: 'সমস্যা জানান',
      primaryCtaAuth: 'সাইন ইন',
      signOut: 'লগ আউট',
      signingOut: 'লগ আউট হচ্ছে...',
    },
    navSections: {
      core: 'মূল কার্যক্রম',
      monitoring: 'মানচিত্র ও পর্যবেক্ষণ',
      operations: 'রক্ষণাবেক্ষণ ও বিশ্লেষণ',
      foundation: 'সিস্টেম ও প্রশাসন',
    },
    overview: {
      heading: 'পথসেবা অপারেশনাল ড্যাশবোর্ড',
      subheading:
        'নাগরিক প্রতিবেদন, আইওটি সেন্সর ডেটা, এআই ঝুঁকি মূল্যায়ন ও পৌর রক্ষণাবেক্ষণ সমন্বয়ের কেন্দ্রীয় কর্মক্ষেত্র।',
      activeRoleLabel: 'সক্রিয় ভূমিকা',
      permittedModulesLabel: 'অনুমোদিত মডিউল',
      guestRoleName: 'অতিথি (প্রমাণীকৃত নন)',
      guestResponsibilities:
        'অতিথি হিসেবে সার্বজনীন সড়ক মানচিত্র ও প্রতিবেদন পরিসংখ্যান দেখতে পারবেন। নতুন সমস্যা প্রতিবেদন করতে বা আপনার ভূমিকাভিত্তিক কর্মক্ষেত্র খুলতে সাইন ইন করুন।',
      signInPromptBtn: 'সাইন ইন বা নিবন্ধন করুন',
      loadingLabel: 'ড্যাশবোর্ডের প্রকৃত তথ্য লোড হচ্ছে...',
      loadError: 'ডেটাবেস থেকে ড্যাশবোর্ডের তথ্য লোড করা যায়নি।',
      retryBtn: 'আবার চেষ্টা করুন',
      awaitingAiLabel: 'মূল্যায়ন বাকি',
      dueDatePrefix: 'নির্ধারিত তারিখ',
      noReadingLabel: 'এখনো কোনো রিডিং নেই',
      simulatedDisclosure:
        'তথ্য স্বচ্ছতা: এই দৃশ্যে থাকা সিমুলেটেড সেন্সর ও রিডিং সিমুলেটেড টেলিমেট্রি উৎস থেকে প্রাপ্ত, সরাসরি ভৌত হার্ডওয়্যার নয়।',
      metrics: {
        totalReports: 'সক্রিয় সড়ক প্রতিবেদন',
        waterloggingZones: 'জলাবদ্ধতা প্রতিবেদন',
        pendingMaintenance: 'অপেক্ষমাণ রক্ষণাবেক্ষণ কাজ',
        iotNodesOnline: 'সক্রিয় আইওটি নোড',
        resolvedIssues: 'সমাধানকৃত প্রতিবেদন',
        mappedPins: 'মানচিত্রে স্থাপিত পিন',
      },
      kpiLabels: {
        my_total_reports: 'আমার জমাকৃত প্রতিবেদন',
        my_open_reports: 'পর্যালোচনা / খোলা',
        my_active_reports: 'রক্ষণাবেক্ষণ চলমান',
        my_resolved_reports: 'সমাধান সম্পন্ন',
        total_reports: 'মোট সড়ক প্রতিবেদন',
        awaiting_assignment: 'দায়িত্ব বণ্টন বাকি',
        active_maintenance: 'চলমান রক্ষণাবেক্ষণ কাজ',
        resolved_reports: 'সমাধান সম্পন্ন',
        assigned_tasks: 'আমার অর্পিত কাজ',
        pending_inspection: 'পরিদর্শন বাকি',
        in_progress_tasks: 'মাঠে কাজ চলমান',
        completed_tasks: 'সম্পন্ন / যাচাই',
        waterlogging_reports: 'জলাবদ্ধতা প্রতিবেদন',
        hazard_high_risk: 'উচ্চ ঝুঁকি ও দুর্ঘটনাপ্রবণ',
        iot_nodes_online: 'সক্রিয় আইওটি সেন্সর',
        unread_alerts: 'অপঠিত সতর্কতা',
        registered_users: 'সক্রিয় ব্যবহারকারী অ্যাকাউন্ট',
        audit_history_records: 'মোট অডিট ইতিহাস এন্ট্রি',
        registered_sensors: 'নিবন্ধিত আইওটি সেন্সর',
        ingested_readings: 'সংগৃহীত সেন্সর রিডিং',
        ai_analyses: 'এআই বিশ্লেষণ রেকর্ড',
      },
      kpiSecondaryLabels: {
        awaitingVerificationSuffix: 'যাচাই অপেক্ষমাণ',
        verifiedResolvedSuffix: 'সমাধান নিশ্চিত',
        resolvedSuffix: 'সমাধানকৃত',
        simulatedSuffix: 'সিমুলেটেড',
        governanceLogsSuffix: 'গভর্ন্যান্স ও আইওটি লগ',
      },
      scopeQueues: {
        guest_public_map: {
          title: 'সার্বজনীন সড়ক ও ঝুঁকি মানচিত্র সারসংক্ষেপ',
          subtitle: 'সংরক্ষিত সড়ক প্রতিবেদনের ব্যক্তিগত-তথ্যমুক্ত সার্বজনীন তালিকা',
          emptyTitle: 'এখনো কোনো প্রতিবেদন জমা পড়েনি',
          emptyBody: 'কেন্দ্রীয় ডেটাবেসে এখনো কোনো সড়ক প্রতিবেদন সংরক্ষিত নেই। প্রথম প্রতিবেদন জমা দিতে সাইন ইন করুন।',
          emptyCtaLabel: 'সাইন ইন / নিবন্ধন করুন',
          emptyCtaPage: 'auth_portal',
        },
        citizen_own_reports: {
          title: 'আমার জমাকৃত সড়ক প্রতিবেদন ও অবস্থা',
          subtitle: 'কেবল আপনার অ্যাকাউন্ট থেকে জমাকৃত প্রতিবেদন ও বর্তমান অগ্রগতি',
          emptyTitle: 'আপনি এখনো কোনো প্রতিবেদন জমা দেননি',
          emptyBody: 'সড়ক গর্ত, জলাবদ্ধতা বা সড়ক ঝুঁকি জানাতে নতুন প্রতিবেদন জমা দিন।',
          emptyCtaLabel: 'নতুন সমস্যা প্রতিবেদন করুন',
          emptyCtaPage: 'report_issue',
        },
        municipal_operations: {
          title: 'অগ্রাধিকারভিত্তিক পৌর পরিচালন তালিকা',
          subtitle: 'সক্রিয় সড়ক প্রতিবেদন, তীব্রতা মূল্যায়ন ও রক্ষণাবেক্ষণ বণ্টন সারসংক্ষেপ',
          emptyTitle: 'পর্যালোচনার জন্য কোনো প্রতিবেদন নেই',
          emptyBody: 'কেন্দ্রীয় ডেটাবেসে এখনো কোনো সড়ক প্রতিবেদন জমা হয়নি।',
        },
        maintenance_assigned_tasks: {
          title: 'আমার নির্ধারিত রক্ষণাবেক্ষণ কাজের তালিকা',
          subtitle: 'কেবল আপনার রক্ষণাবেক্ষণ দলের নামে বণ্টিত সক্রিয় ও সম্পন্ন কাজসমূহ',
          emptyTitle: 'আপনার নামে এখনো কোনো কাজ বণ্টন করা হয়নি',
          emptyBody: 'পৌর কর্তৃপক্ষ কোনো রক্ষণাবেক্ষণ কাজ বণ্টন করলে তা এখানে প্রদর্শিত হবে।',
          emptyCtaLabel: 'রক্ষণাবেক্ষণ তালিকা খুলুন',
          emptyCtaPage: 'maintenance_queue',
        },
        traffic_safety_monitoring: {
          title: 'জলাবদ্ধতা ও সড়ক নিরাপত্তা নজরদারি তালিকা',
          subtitle: 'জলাবদ্ধতা, দুর্ঘটনাপ্রবণ ঝুঁকি এবং উচ্চ-তীব্রতার মূল্যায়নকৃত প্রতিবেদন',
          emptyTitle: 'কোনো নিরাপত্তা বা জলাবদ্ধতা প্রতিবেদন নেই',
          emptyBody: 'নজরদারির জন্য ডেটাবেসে এখনো কোনো ঝুঁকিপূর্ণ সড়ক প্রতিবেদন পাওয়া যায়নি।',
        },
        admin_system_overview: {
          title: 'সিস্টেম-ব্যাপী সাম্প্রতিক প্রতিবেদন ও পরিচালনা',
          subtitle: 'কেন্দ্রীয় ডেটাবেসে সংরক্ষিত সাম্প্রতিক প্রতিবেদন (ব্যক্তিগত যোগাযোগ তথ্য ব্যতীত)',
          emptyTitle: 'সিস্টেমে এখনো কোনো প্রতিবেদন নেই',
          emptyBody: 'নাগরিক বা কর্তৃপক্ষ প্রতিবেদন জমা দিলে তা এখানে ও অডিট ইতিহাসে দেখা যাবে।',
        },
        iot_telemetry_registry: {
          title: 'নিবন্ধিত আইওটি সেন্সর ও সর্বশেষ টেলিমেট্রি',
          subtitle: 'সক্রিয় সেন্সর অবস্থা এবং সংগৃহীত সর্বশেষ পরিমাপ মান',
          emptyTitle: 'এখনো কোনো আইওটি সেন্সর নিবন্ধিত নেই',
          emptyBody: 'নতুন সেন্সর নিবন্ধন করতে বা টেলিমেট্রি যুক্ত করতে আইওটি মডিউলে যান।',
          emptyCtaLabel: 'আইওটি ও এআই মডিউল খুলুন',
          emptyCtaPage: 'iot_ingestion',
        },
      },
      pipelineTitle: 'সড়ক সহায়তা ও রক্ষণাবেক্ষণ কর্মপ্রবাহ',
      pipelineSubtitle: 'প্রতিবেদন দাখিল থেকে যাচাইকৃত সমাধান পর্যন্ত অপারেশনাল প্রক্রিয়া',
      pipelineSteps: [
        {
          step: '০১',
          title: 'তথ্য সংগ্রহ ও ইনজেশন',
          frRef: 'প্রতিবেদন ও সেন্সর',
          detail: 'নাগরিক প্রতিবেদন, অবস্থান ট্যাগিং এবং আইওটি/এপিআই সেন্সর স্ট্রিম গ্রহণ।',
        },
        {
          step: '০২',
          title: 'বৈধতা যাচাই ও সংরক্ষণ',
          frRef: 'ডেটা যাচাই',
          detail: 'স্থানাঙ্ক, ফাইল ও পেলোড যাচাই করে কেন্দ্রীয় ডেটাবেসে সংরক্ষণ।',
        },
        {
          step: '০৩',
          title: 'এআই বিশ্লেষণ ও গুরুত্ব নির্ধারণ',
          frRef: 'ঝুঁকি মূল্যায়ন',
          detail: 'প্রতিবেদন ও সেন্সর ডেটা বিশ্লেষণ করে তীব্রতা ও অগ্রাধিকার শ্রেণিবিন্যাস।',
        },
        {
          step: '০৪',
          title: 'স্মার্ট ম্যাপ ও সতর্কতা',
          frRef: 'মানচিত্র ও সতর্কতা',
          detail: 'ইন্টারঅ্যাক্টিভ মানচিত্রে ঝুঁকি ও জলাবদ্ধতা প্রদর্শন এবং জরুরি সতর্কতা প্রেরণ।',
        },
        {
          step: '০৫',
          title: 'দায়িত্ব বণ্টন ও সমাধান',
          frRef: 'সমাধান যাচাই',
          detail: 'রক্ষণাবেক্ষণ দল নিয়োগ, অগ্রগতি হালনাগাদ, সমাধান নিশ্চিতকরণ ও অডিট ইতিহাস।',
        },
      ],
      chartsSectionTitle: 'অপারেশনাল ভিজ্যুয়াল বিশ্লেষণ ও প্রবণতা',
      chartsSectionSubtitle: 'আপনার অনুমোদিত ভূমিকার আওতায় সংরক্ষিত তথ্যের বাস্তবভিত্তিক চিত্র',
      nearbyAreasTitle: 'এলাকাভিত্তিক সমস্যার সামগ্রিক চিত্র',
      nearbyAreasSubtitle: 'ব্যক্তিগত প্রতিবেদন গোপন রেখে শীর্ষ প্রভাবিত এলাকার সমষ্টিগত পরিসংখ্যান',
      maintenanceBannerTitle: 'পৌর সড়ক রক্ষণাবেক্ষণ ও যাচাই কার্যক্রম',
      maintenanceBannerCaption: 'চিত্রণ: সড়ক মেরামত ও প্রকৌশল দল পরিদর্শন (উদাহরণমূলক ভিজ্যুয়াল, কোনো নির্দিষ্ট প্রতিবেদনের প্রমাণ নয়)',
      recentQueueTitle: 'ভূমিকাভিত্তিক সাম্প্রতিক কার্যক্রম',
      recentQueueSubtitle: 'ডেটাবেস থেকে প্রাপ্ত প্রকৃত তথ্য',
      viewAllMap: 'স্মার্ট ম্যাপ দেখুন',
      tableHeaders: {
        id: 'রিপোর্ট আইডি',
        issue: 'সমস্যার বিবরণ',
        location: 'এলাকা ও স্থানাঙ্ক',
        severity: 'তীব্রতা',
        status: 'অবস্থা',
        action: 'মডিউল',
        sensorId: 'সেন্সর আইডি',
        sensorTypeOrigin: 'ধরন ও উৎস',
        lastReading: 'সর্বশেষ রিডিং',
        assignmentStatus: 'কাজের অবস্থা',
      },
      inspectAction: 'দেখুন',
      roleResponsibilitiesTitle: 'বর্তমান ভূমিকার দায়িত্ব ও অনুমোদিত কার্যক্রম',
      quickJumpTitle: 'ভূমিকাভিত্তিক কর্মক্ষেত্রসমূহ',
    },
    moduleShell: {
      foundationBadge: 'মডিউল শেল — পরবর্তী ধাপে পূর্ণাঙ্গ কার্যকর হবে',
      coveredFRsLabel: 'সংশ্লিষ্ট SRS রিকোয়ারমেন্ট',
      authorizedRolesLabel: 'অনুমোদিত ব্যবহারকারী ভূমিকা',
      targetEntitiesLabel: 'সম্পর্কিত ডেটাবেস এনটিটি',
      integrationModeLabel: 'ইন্টিগ্রেশন ধরন',
      realIntegration: 'বাস্তব ইন্টিগ্রেশন (Real)',
      simulatedIntegration: 'প্রোটোটাইপ সিমুলেশন (Simulated per SRS)',
      plannedWorkflowTitle: 'পরিকল্পিত ওয়ার্কফ্লো ও স্কিমা সংযোগ',
      interactivePreviewTitle: 'ভিত্তি কাঠামো ও যাচাইকরণ প্রিভিউ',
      openArchitectureBtn: 'SRS ম্যাট্রিক্স দেখুন',
      backToOverviewBtn: 'ড্যাশবোর্ডে ফিরুন',
      authPreview: {
        signInTab: 'লগইন (FR2)',
        signUpTab: 'নিবন্ধন (FR1)',
        emailLabel: 'ইমেইল ঠিকানা',
        passwordLabel: 'পাসওয়ার্ড',
        roleSelectLabel: 'ব্যবহারকারীর ভূমিকা (RBAC)',
        fullNameLabel: 'পূর্ণ নাম',
        phoneLabel: 'মোবাইল নম্বর',
        submitNote: 'ধাপ ২-এ প্রকৃত সেশন ও ভূমিকা-ভিত্তিক প্রমাণীকরণ (FR3) যুক্ত করা হবে।',
      },
      reportPreview: {
        titleLabel: 'সমস্যার শিরোনাম',
        categoryLabel: 'ক্যাটাগরি',
        coordsLabel: 'ভৌগোলিক স্থানাঙ্ক (অক্ষাংশ, দ্রাঘিমাংশ)',
        evidenceLabel: 'সহায়ক প্রমাণ (FR6)',
        validateCoordsBtn: 'স্থানাঙ্ক যাচাই করুন (FR13)',
        validCoordsMsg: 'বৈধ স্থানাঙ্ক: বাংলাদেশের সড়ক নেটওয়ার্ক সীমার মধ্যে রয়েছে।',
        invalidCoordsMsg: 'অবৈধ স্থানাঙ্ক: অনুগ্রহ করে সঠিক অক্ষাংশ ও দ্রাঘিমাংশ দিন।',
      },
      mapPreview: {
        filterCategory: 'ক্যাটাগরি ফিল্টার',
        filterSeverity: 'তীব্রতা ফিল্টার',
        filterStatus: 'অবস্থা ফিল্টার',
        allOption: 'সবগুলো',
        coordinatesHeader: 'ভৌগোলিক স্থানাঙ্ক তালিকা',
        noMatches: 'নির্বাচিত ফিল্টারে কোনো প্রতিবেদন পাওয়া যায়নি।',
      },
      iotPreview: {
        sourceLabel: 'ডেটা উৎস',
        endpointLabel: 'ইনজেশন এন্ডপয়েন্ট কাঠামো (FR12)',
        validationRuleLabel: 'ডেটা বৈধতা নীতি (FR13)',
      },
    },
    architecture: {
      pageTitle: 'SRS আর্কিটেকচার ও রিকোয়ারমেন্ট ব্লুপ্রিন্ট',
      pageSubtitle:
        'পথসেবা SRS (FR1–FR28), ৬টি ভূমিকা, ১২টি ERD এনটিটি এবং পর্যায়ক্রমিক উন্নয়ন পরিকল্পনার পূর্ণাঙ্গ ম্যাপিং।',
      tabs: {
        frMatrix: 'FR1–FR28 ম্যাপিং',
        actorsRbac: 'অ্যাক্টর ও RBAC',
        databaseErd: '১২টি ডেটাবেস এনটিটি',
        integrationsPlan: 'ইন্টিগ্রেশন ও উন্নয়ন ধাপ',
      },
      searchPlaceholder: 'FR কোড বা নাম দিয়ে খুঁজুন...',
      allModulesFilter: 'সব মডিউল',
      allStatusesFilter: 'সব অবস্থা',
      frColumns: {
        id: 'কোড',
        requirement: 'কার্যকরী চাহিদা (Requirement)',
        stakeholders: 'সংশ্লিষ্ট ভূমিকা',
        targetPage: 'নির্ধারিত পেজ',
        status: 'বাস্তবায়ন অবস্থা',
        evidence: 'মডিউল, ডেটাবেস ও পরীক্ষা',
      },
      actorColumns: {
        role: 'অ্যাক্টর / ভূমিকা',
        responsibilities: 'দায়িত্বসমূহ (SRS §২.২)',
        keyFRs: 'প্রধান FR সমূহ',
        defaultRoute: 'প্রাথমিক রুট',
      },
      erdColumns: {
        entity: 'এনটিটি (ERD)',
        keys: 'প্রাথমিক ও ফরেন কী',
        fields: 'প্রধান ফিল্ডসমূহ',
        usedBy: 'ব্যবহৃত FR',
      },
      integrationSection: {
        realTitle: 'বাস্তব ইন্টিগ্রেশন (Real Integrations)',
        simulatedTitle: 'সিমুলেটেড ইন্টিগ্রেশন (Simulated per SRS §2.3 & FR11)',
        planTitle: 'পর্যায়ক্রমিক উন্নয়ন পরিকল্পনা',
        limitationsTitle: 'SRS অস্পষ্টতা ও কারিগরি সীমাবদ্ধতা',
        realItems: [
          'ওয়েব ইন্টারফেস ও বাংলা/ইংরেজি দ্বিভাষিক ডিজাইন সিস্টেম (React + TypeScript + Tailwind CSS)',
          'কেন্দ্রীয় ডেটা স্টোরেজ ও Express REST API ব্যাকএন্ড (/api/*) — SQLite/PostgreSQL-এর জন্য প্রস্তুত',
          'ব্রাউজার Geolocation API এবং ইন্টারঅ্যাক্টিভ মানচিত্র রেন্ডারিং (Leaflet/OpenStreetMap)',
          'সার্ভার-সাইড Gemini AI বিশ্লেষণ ইঞ্জিন (FR15–FR17: তীব্রতা ও অগ্রাধিকার শ্রেণিবিন্যাস)',
          'বাস্তব ফর্ম যাচাইকরণ, ভূমিকা-ভিত্তিক অ্যাক্সেস নিয়ন্ত্রণ (RBAC) ও অডিট লগ (FR28)',
        ],
        simulatedItems: [
          'ভৌত আইওটি হার্ডওয়্যার সেন্সর (পানির গভীরতা, রাস্তার কম্পন, যানজট) — SRS §২.৩ ও FR11 অনুযায়ী সিমুলেটেড সেন্সর স্ট্রিম',
          'বাহ্যিক সরকারি/পৌর ডেটাবেস ও SMS গেটওয়ে নোটিফিকেশন — প্রোটোটাইপ ইন-অ্যাপ সতর্কতা ও এপিআই পেলোড সিমুলেটর',
        ],
        roadmapPhases: [
          {
            phase: 'ধাপ ১–৪ (সম্পন্ন)',
            title: 'ভিত্তি, প্রমাণীকরণ, নাগরিক প্রতিবেদন ও আইওটি/এআই ইনজেশন',
            scope: '১২-টেবিল SQLite স্কিমা, RBAC সেশন, প্রমাণ আপলোড এবং সেন্সর + এআই মূল্যায়ন।',
          },
          {
            phase: 'ধাপ ৫–৭ (সম্পন্ন)',
            title: 'স্মার্ট ম্যাপ, সতর্কতা কেন্দ্র, রক্ষণাবেক্ষণ ও বিশ্লেষণ',
            scope: 'Leaflet/OSM মানচিত্র, জলাবদ্ধতা/ঝুঁকি নজরদারি, কর্মবণ্টন, সমাধান যাচাই ও FR27 বিশ্লেষণ।',
          },
          {
            phase: 'ধাপ ৮–১১ (সম্পন্ন)',
            title: 'নিরাপত্তা জোরদার, অডিট ও প্রকাশনা প্রস্তুতি',
            scope: 'রেট-লিমিটিং, স্ব-সুরক্ষা, ড্যাশবোর্ড রিয়েল SQLite ডেটা এবং সম্পূর্ণ ইন্টিগ্রেশন পরীক্ষা।',
          },
          {
            phase: 'ধাপ ১২ (বর্তমান)',
            title: 'অ্যাডমিন ডেটা অখণ্ডতা, SRS নির্ভুলতা ও পূর্ণ অডিট লগিং',
            scope: 'ব্যবহারকারী ডিরেক্টরি ফিল্টার/পেজিনেশন, গভর্ন্যান্স অডিট লগ এবং FR1–FR28 নির্ভুল ম্যাপিং।',
          },
        ],
        limitationsItems: [
          'SRS §২.৩ ও FR11 অনুযায়ী প্রোটোটাইপ প্রদর্শনের জন্য ভৌত আইওটি হার্ডওয়্যার সিমুলেটেড সেন্সর দ্বারা প্রতিস্থাপিত।',
          'GEMINI_API_KEY না থাকলে FR15 এআই বিশ্লেষণ স্বচ্ছভাবে নিয়ম-ভিত্তিক ফলব্যাক ব্যবহার করে (কখনোই ভুয়া Gemini উত্তর দেখায় না)।',
          'FR22-এ ইন-অ্যাপ সতর্কতা কেন্দ্র বাস্তবায়িত; বাহ্যিক SMS/ইমেইল গেটওয়ে কনফিগার করা নেই।',
        ],
      },
    },
    statuses: {
      submitted: 'জমা হয়েছে',
      validated: 'যাচাইকৃত',
      under_review: 'পর্যালোচনাধীন',
      assigned: 'দায়িত্ব অর্পিত',
      in_progress: 'কাজ চলমান',
      resolved: 'সমাধান হয়েছে',
      rejected: 'প্রত্যাখ্যাত',
    },
    severities: {
      low: 'নিম্ন',
      medium: 'মাঝারি',
      high: 'উচ্চ',
      critical: 'জরুরি',
    },
    priorities: {
      p4_low: 'পি৪ · সাধারণ',
      p3_normal: 'পি৩ · মাঝারি',
      p2_high: 'পি২ · উচ্চ অগ্রাধিকার',
      p1_urgent: 'পি১ · সর্বোচ্চ জরুরি',
    },
    moduleGroups: {
      auth: 'প্রমাণীকরণ ও অ্যাক্সেস',
      reporting: 'নাগরিক ও স্টেকহোল্ডার প্রতিবেদন',
      iot_ai: 'আইওটি ও এআই বিশ্লেষণ',
      mapping_alerts: 'স্মার্ট ম্যাপ ও সতর্কতা',
      maintenance_analytics: 'রক্ষণাবেক্ষণ ও বিশ্লেষণ',
    },
    foundationStatuses: {
      implemented: 'বাস্তবায়িত',
      partially_implemented: 'আংশিক বাস্তবায়িত',
      planned: 'পরিকল্পিত',
      not_verified: 'যাচাই হয়নি',
    },
    auth: {
      pageTitle: 'প্রমাণীকরণ ও অ্যাক্সেস পোর্টাল',
      pageSubtitle:
        'সেশন-ভিত্তিক নিরাপদ লগইন, নাগরিক নিবন্ধন এবং ভূমিকা-ভিত্তিক প্রবেশাধিকার ব্যবস্থাপনা।',
      signInTab: 'লগইন',
      signUpTab: 'নাগরিক নিবন্ধন',
      bootstrapTab: 'প্রথম অ্যাডমিন সেটআপ',
      fullNameLabel: 'পূর্ণ নাম',
      fullNamePlaceholder: 'যেমন: রজত রায়',
      phoneLabel: 'মোবাইল নম্বর',
      phonePlaceholder: '+8801711000000',
      emailLabel: 'ইমেইল ঠিকানা',
      emailPlaceholder: 'name@example.com',
      passwordLabel: 'পাসওয়ার্ড (ন্যূনতম ৮ অক্ষর)',
      passwordPlaceholder: 'কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন',
      signInBtn: 'সাইন ইন করুন',
      signUpBtn: 'নাগরিক অ্যাকাউন্ট তৈরি করুন',
      bootstrapBtn: 'প্রাথমিক অ্যাডমিন অ্যাকাউন্ট তৈরি করুন',
      submittingBtn: 'যাচাই হচ্ছে...',
      citizenRoleRuleNotice:
        'সাধারণ নিবন্ধনের মাধ্যমে কেবল নাগরিক (Citizen) অ্যাকাউন্ট তৈরি করা যায়। পৌর কর্তৃপক্ষ, রক্ষণাবেক্ষণ দল, ট্রাফিক নিরাপত্তা ও আইওটি টিম অ্যাকাউন্ট অ্যাডমিনিস্ট্রেটর দ্বারা তৈরি ও অনুমোদিত হয়।',
      bootstrapNotice:
        'ডেটাবেসে এখনো কোনো সিস্টেম অ্যাডমিনিস্ট্রেটর নেই। প্রথম অ্যাডমিন অ্যাকাউন্ট তৈরির পর এই সেটআপ ট্যাব স্বয়ংক্রিয়ভাবে বন্ধ হয়ে যাবে।',
      validation: {
        INVALID_FULL_NAME: 'পূর্ণ নাম কমপক্ষে ২ অক্ষরের হতে হবে।',
        INVALID_EMAIL: 'সঠিক ইমেইল ঠিকানা প্রদান করুন।',
        INVALID_PHONE: 'সঠিক মোবাইল নম্বর দিন (৮ থেকে ১৮ অঙ্ক)।',
        INVALID_PASSWORD: 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।',
      },
      errors: {
        DUPLICATE_EMAIL: 'এই ইমেইল ঠিকানায় ইতিমধ্যে একটি অ্যাকাউন্ট রয়েছে।',
        DUPLICATE_PHONE: 'এই মোবাইল নম্বরে ইতিমধ্যে একটি অ্যাকাউন্ট রয়েছে।',
        INVALID_CREDENTIALS: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।',
        ACCOUNT_INACTIVE: 'এই অ্যাকাউন্টটি বর্তমানে সক্রিয় নয়। অ্যাডমিনিস্ট্রেটরের সাথে যোগাযোগ করুন।',
        ROLE_SELF_ASSIGNMENT_FORBIDDEN: 'সাধারণ নিবন্ধনের মাধ্যমে বিশেষ ভূমিকা গ্রহণ অনুমোদিত নয়।',
        BOOTSTRAP_ALREADY_COMPLETED: 'প্রাথমিক অ্যাডমিন ইতিমধ্যে তৈরি হয়েছে। অনুগ্রহ করে লগইন করুন।',
        RATE_LIMIT_EXCEEDED: 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে। অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
        DEFAULT: 'অনুরোধ সম্পন্ন করা যায়নি। অনুগ্রহ করে তথ্য যাচাই করে আবার চেষ্টা করুন।',
      },
    },
    admin: {
      pageTitle: 'ব্যবহারকারী ও ভূমিকা নিয়ন্ত্রণ',
      pageSubtitle:
        '৬টি অনুমোদিত ভূমিকা অনুযায়ী ব্যবহারকারী অ্যাকাউন্ট তৈরি, ভূমিকা পরিবর্তন ও অ্যাকাউন্টের অবস্থা পরিচালনা।',
      directoryTitle: 'নিবন্ধিত ব্যবহারকারী তালিকা',
      totalUsersLabel: 'মোট অ্যাকাউন্ট',
      activeUsersLabel: 'সক্রিয়',
      pendingUsersLabel: 'অপেক্ষমাণ',
      suspendedUsersLabel: 'স্থগিত',
      searchLabel: 'অনুসন্ধান',
      searchPlaceholder: 'নাম, ইমেইল, মোবাইল বা ইউজার আইডি...',
      filterRoleLabel: 'ভূমিকা ফিল্টার',
      filterStatusLabel: 'অবস্থা ফিল্টার',
      sortLabel: 'সাজান',
      sortOptions: {
        newest: 'নতুনতম আগে',
        oldest: 'পুরাতন আগে',
        name_asc: 'নাম (ক–হ)',
        role: 'ভূমিকা অনুযায়ী',
      },
      resetFiltersBtn: 'রিসেট',
      retryBtn: 'আবার চেষ্টা করুন',
      emptyDirectory: 'নির্বাচিত ফিল্টারে কোনো নিবন্ধিত ব্যবহারকারী পাওয়া যায়নি।',
      selfProtectedTag: 'স্ব-সুরক্ষিত (বর্তমান অ্যাডমিন)',
      prevPageBtn: 'পূর্ববর্তী',
      nextPageBtn: 'পরবর্তী',
      pageIndicator: 'পৃষ্ঠা',
      createUserTitle: 'নতুন ব্যবহারকারী বা স্টেকহোল্ডার অ্যাকাউন্ট তৈরি করুন',
      createUserBtn: 'অ্যাকাউন্ট তৈরি করুন',
      creatingBtn: 'সংরক্ষণ হচ্ছে...',
      roleLabel: 'ব্যবহারকারীর ভূমিকা',
      statusLabel: 'অ্যাকাউন্ট অবস্থা',
      tableHeaders: {
        name: 'নাম ও আইডি',
        contact: 'ইমেইল ও মোবাইল',
        role: 'ভূমিকা',
        status: 'অবস্থা',
        created: 'তৈরির সময়',
      },
      accountStatuses: {
        active: 'সক্রিয়',
        pending: 'অপেক্ষমাণ',
        suspended: 'স্থগিত',
      },
      createSuccess: 'নতুন ব্যবহারকারী অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে।',
      updateSuccess: 'ব্যবহারকারীর ভূমিকা ও অবস্থা হালনাগাদ হয়েছে।',
      municipalReadOnlyTitle: 'পৌর কর্তৃপক্ষের পর্যালোচনা প্রবেশাধিকার যাচাইকৃত',
      municipalReadOnlyBody:
        'আপনি পৌর কর্তৃপক্ষ (Municipal Authority) হিসেবে সংযুক্ত আছেন। ব্যবহারকারী তৈরি, ভূমিকা পরিবর্তন ও কেন্দ্রীয় অডিট লগ কেবল সিস্টেম অ্যাডমিনিস্ট্রেটরের জন্য সংরক্ষিত।',
      rbacCheckVerified: 'সার্ভার-সাইড অ্যাক্সেস যাচাই সম্পন্ন',
      tabs: {
        users: 'ব্যবহারকারী ও ভূমিকা',
        audit: 'অডিট ও ইতিহাস লগ',
      },
      actionsLabel: 'দ্রুত কার্যক্রম',
      activateBtn: 'সক্রিয় করুন',
      suspendBtn: 'স্থগিত করুন',
      audit: {
        heading: 'কেন্দ্রীয় প্রতিবেদন অবস্থার অডিট লগ',
        subtitle: 'প্রতিবেদন অবস্থা পরিবর্তন এবং অ্যাডমিন ও আইওটি কার্যক্রমের অপরিবর্তনীয় রেকর্ড।',
        totalRecords: 'প্রতিবেদন ইতিহাস',
        totalGovernanceLogs: 'প্রশাসনিক ও আইওটি লগ',
        trackedReports: 'অনুসরণকৃত প্রতিবেদন',
        activeAccounts: 'সক্রিয় অ্যাকাউন্ট',
        suspendedAccounts: 'স্থগিত অ্যাকাউন্ট',
        filterSource: 'অডিট উৎস',
        sourceOptions: {
          all: 'সব উৎস (সম্মিলিত)',
          report_history: 'কেবল প্রতিবেদন ইতিহাস',
          governance: 'কেবল অ্যাডমিন ও আইওটি লগ',
        },
        filterStatus: 'অবস্থা ফিল্টার',
        filterRole: 'ভূমিকা ফিল্টার',
        searchPlaceholder: 'রিপোর্ট আইডি, নাম, সেন্সর বা মন্তব্য খুঁজুন...',
        allOption: 'সবগুলো',
        resetBtn: 'রিসেট',
        emptyHistory: 'নির্বাচিত ফিল্টারে কোনো প্রতিবেদন ইতিহাস রেকর্ড পাওয়া যায়নি।',
        governanceHeading: 'অ্যাডমিনিস্ট্রেটর ও আইওটি অডিট লগ',
        emptyGovernance: 'নির্বাচিত ফিল্টারে কোনো প্রশাসনিক বা আইওটি অডিট এন্ট্রি নেই।',
        noCorrelation: 'কোরিলেশন আইডি নেই',
        columns: {
          timestamp: 'সময়',
          report: 'প্রতিবেদন ও এলাকা',
          transition: 'অবস্থা পরিবর্তন',
          actor: 'সম্পাদনকারী',
          remarks: 'মন্তব্য',
        },
        governanceColumns: {
          timestamp: 'সময়',
          action: 'কার্যক্রম ও লক্ষ্য',
          actor: 'সম্পাদনকারী',
          summary: 'বিবরণ ও কোরিলেশন আইডি',
        },
      },
    },
    reportForm: {
      pageTitle: 'সড়ক বা জনস্থানের সমস্যা প্রতিবেদন',
      pageSubtitle:
        'বৈধ স্থানাঙ্ক, বিবরণ ও সহায়ক প্রমাণসহ নতুন সড়ক সমস্যা কেন্দ্রীয় ডেটাবেসে জমা দিন।',
      titleLabel: 'সমস্যার শিরোনাম',
      titlePlaceholder: 'যেমন: মিরপুর ১০ গোলচত্বর সংলগ্ন সড়কে গভীর গর্ত',
      categoryLabel: 'সমস্যার ক্যাটাগরি',
      descriptionLabel: 'বিস্তারিত বিবরণ',
      descriptionPlaceholder: 'সমস্যার প্রকৃতি, যানবাহন/পথচারীর ঝুঁকি এবং কতদিন ধরে রয়েছে তা লিখুন...',
      locationSectionTitle: 'ভৌগোলিক অবস্থান ট্যাগিং',
      areaLabel: 'এলাকা / থানা / শহর',
      areaPlaceholder: 'যেমন: মিরপুর-১০, ঢাকা',
      addressLabel: 'সড়ক বা নির্দিষ্ট ঠিকানা',
      addressPlaceholder: 'যেমন: বেগম রোকেয়া সরণি, ফায়ার সার্ভিস সংলগ্ন',
      latitudeLabel: 'অক্ষাংশ (Latitude)',
      longitudeLabel: 'দ্রাঘিমাংশ (Longitude)',
      useGpsBtn: 'আমার বর্তমান অবস্থান ব্যবহার করুন',
      gpsLoadingBtn: 'অবস্থান নেওয়া হচ্ছে...',
      gpsAccuracyNote: 'ব্রাউজার GPS নির্ভুলতা: আনুমানিক',
      gpsPermissionDenied: 'লোকেশন অনুমতি পাওয়া যায়নি। মানচিত্র থেকে স্থান নির্বাচন করুন বা স্থানাঙ্ক লিখুন।',
      gpsUnavailable: 'এই ব্রাউজারে স্বয়ংক্রিয় লোকেশন পাওয়া যায়নি।',
      gpsOutsideBangladesh: 'আপনার প্রাপ্ত স্থানাঙ্ক বাংলাদেশের সীমার বাইরে রয়েছে।',
      mapPickerTitle: 'ইন্টারঅ্যাক্টিভ বাংলাদেশ লোকেশন পিকার',
      mapPickerHint: 'সঠিক স্থান নির্ধারণ করতে মানচিত্রে ক্লিক করুন অথবা নিচে অক্ষাংশ ও দ্রাঘিমাংশ লিখুন।',
      mapModeNational: 'সমগ্র বাংলাদেশ',
      mapModeDhaka: 'ঢাকা করিডোর',
      coordsValidMsg: 'বৈধ স্থানাঙ্ক: বাংলাদেশের ভৌগোলিক সীমার মধ্যে রয়েছে।',
      coordsPendingMsg: 'এখনো অবস্থান নির্ধারিত হয়নি — মানচিত্রে ক্লিক করুন বা স্থানাঙ্ক দিন।',
      evidenceSectionTitle: 'সহায়ক প্রমাণ সংযুক্তি (সর্বোচ্চ ৩টি ফাইল)',
      evidenceHint: 'অনুমোদিত ফরম্যাট: JPG, PNG, WEBP অথবা PDF (প্রতিটি সর্বোচ্চ ৫ মেগাবাইট)।',
      selectFilesBtn: 'ছবি বা PDF ফাইল নির্বাচন করুন',
      removeFileBtn: 'মুছুন',
      submitBtn: 'প্রতিবেদন জমা দিন',
      submittingBtn: 'যাচাই ও সংরক্ষণ হচ্ছে...',
      successTitle: 'প্রতিবেদন সফলভাবে জমা হয়েছে',
      successBody:
        'আপনার প্রতিবেদন এবং প্রাথমিক অবস্থার ইতিহাস কেন্দ্রীয় ডেটাবেসে সংরক্ষিত হয়েছে।',
      generatedIdLabel: 'ইউনিক রিপোর্ট আইডি',
      trackNewReportBtn: 'অবস্থা ট্র্যাক করুন',
      submitAnotherBtn: 'আরও একটি প্রতিবেদন দিন',
      referenceGuideTitle: 'সমস্যার ধরন নির্দেশিকা (উদাহরণমূলক চিত্র)',
      referenceGuideSubtitle: 'সঠিক ক্যাটাগরি নির্বাচন করতে নিচের উদাহরণমূলক চিত্রগুলো দেখুন।',
      referenceDisclaimer: 'নির্দেশিকা চিত্র — কোনো প্রকৃত ঘটনার প্রমাণ হিসেবে ব্যবহৃত নয়।',
      referenceCategories: {
        pothole: 'রাস্তার গর্ত',
        waterlogging: 'জলাবদ্ধতা',
        damaged_road: 'ক্ষতিগ্রস্ত সড়ক',
        broken_drainage: 'ভাঙা ড্রেনেজ',
        traffic_hazard: 'সড়ক ও ট্রাফিক ঝুঁকি',
      },
      validation: {
        INVALID_TITLE_LENGTH: 'শিরোনাম ৫ থেকে ১৬০ অক্ষরের মধ্যে হতে হবে।',
        INVALID_DESCRIPTION_LENGTH: 'বিবরণ কমপক্ষে ১০ অক্ষরের হতে হবে।',
        INVALID_CATEGORY_ID: 'সঠিক ক্যাটাগরি নির্বাচন করুন।',
        UNKNOWN_CATEGORY_ID: 'নির্বাচিত ক্যাটাগরি ডেটাবেসে পাওয়া যায়নি।',
        INVALID_ADDRESS: 'সড়ক বা ঠিকানা কমপক্ষে ৩ অক্ষরের হতে হবে।',
        INVALID_AREA_NAME: 'এলাকা বা শহরের নাম কমপক্ষে ২ অক্ষরের হতে হবে।',
        COORDINATES_NAN: 'সঠিক অক্ষাংশ ও দ্রাঘিমাংশ প্রদান করুন।',
        OUTSIDE_BANGLADESH_BOUNDS:
          'স্থানাঙ্ক অবশ্যই বাংলাদেশের সীমার মধ্যে (২০.৫–২৬.৭° উত্তর, ৮৮.০–৯২.৭° পূর্ব) হতে হবে।',
        UNSUPPORTED_FILE_TYPE: 'কেবল JPG, PNG, WEBP বা PDF ফাইল আপলোড করা যাবে।',
        INVALID_FILE_SIZE: 'প্রতিটি ফাইলের আকার ১ বাইট থেকে ৫ মেগাবাইটের মধ্যে হতে হবে।',
        INVALID_FILE_SIGNATURE: 'ফাইলের ভেতরের গঠন ঘোষিত ফরম্যাটের সাথে মিলছে না।',
        TOO_MANY_EVIDENCE_FILES: 'প্রতি প্রতিবেদনে সর্বোচ্চ ৩টি ফাইল সংযুক্ত করা যাবে।',
        EVIDENCE_BATCH_TOO_LARGE: 'একসাথে সংযুক্ত সব ফাইলের মোট আকার সর্বোচ্চ ৪ মেগাবাইট হতে পারবে।',
        DEFAULT: 'তথ্য যাচাইয়ে ত্রুটি পাওয়া গেছে। অনুগ্রহ করে ফর্মটি পরীক্ষা করুন।',
      },
    },
    tracking: {
      pageTitle: 'সমস্যার অবস্থা ট্র্যাকিং ও ইতিহাস',
      pageSubtitle:
        'রিপোর্ট আইডি দিয়ে অনুসন্ধান করুন, সংযুক্ত প্রমাণ দেখুন এবং সময়ানুক্রমিক অবস্থার ইতিহাস পর্যালোচনা করুন।',
      searchPlaceholder: 'রিপোর্ট আইডি লিখুন (যেমন: PS-2026-...)',
      searchBtn: 'খুঁজুন',
      showAllBtn: 'সবগুলো দেখুন',
      myReportsHeading: 'আমার জমাকৃত প্রতিবেদনসমূহ',
      allReportsHeading: 'অনুমোদিত প্রতিবেদন তালিকা',
      emptyList: 'কোনো প্রতিবেদন পাওয়া যায়নি।',
      selectPrompt: 'বিস্তারিত বিবরণ ও ইতিহাস দেখতে তালিকা থেকে একটি প্রতিবেদন নির্বাচন করুন বা আইডি দিয়ে খুঁজুন।',
      reportIdLabel: 'রিপোর্ট আইডি',
      submittedAtLabel: 'জমার সময়',
      submittedByLabel: 'প্রতিবেদক',
      locationLabel: 'অবস্থান ও স্থানাঙ্ক',
      evidenceHeading: 'সংযুক্ত প্রমাণসমূহ',
      noEvidence: 'এই প্রতিবেদনের সাথে কোনো প্রমাণ ফাইল যুক্ত করা হয়নি।',
      addEvidenceLabel: 'অতিরিক্ত প্রমাণ যোগ করুন',
      uploadEvidenceBtn: 'প্রমাণ আপলোড করুন',
      uploadingBtn: 'আপলোড হচ্ছে...',
      evidenceUploadedMsg: 'নতুন প্রমাণ সফলভাবে সংযুক্ত হয়েছে।',
      viewPdfLabel: 'PDF নথি দেখুন',
      historyHeading: 'সময়ানুক্রমিক অবস্থার ইতিহাস',
      initialStatusTag: 'প্রাথমিক দাখিল',
      statusUpdateTitle: 'অবস্থা পরিবর্তন নথিভুক্ত করুন',
      newStatusLabel: 'নতুন অবস্থা',
      remarksLabel: 'মন্তব্য / কারণ',
      remarksPlaceholder: 'যেমন: প্রাথমিক যাচাই সম্পন্ন ও পর্যালোচনার জন্য গৃহীত',
      saveStatusBtn: 'ইতিহাসে সংরক্ষণ করুন',
      savingStatusBtn: 'সংরক্ষণ হচ্ছে...',
      statusUpdatedMsg: 'নতুন অবস্থা রিপোর্ট ইতিহাসে সংরক্ষিত হয়েছে।',
      errors: {
        REPORT_NOT_FOUND: 'এই রিপোর্ট আইডিতে কোনো প্রতিবেদন পাওয়া যায়নি।',
        REPORT_ACCESS_DENIED: 'আপনি কেবল আপনার নিজের অ্যাকাউন্ট থেকে জমা দেওয়া প্রতিবেদন দেখতে পারবেন।',
        FORBIDDEN_ROLE: 'এই কার্যক্রম দেখার জন্য আপনার ভূমিকার অনুমতি নেই।',
        DEFAULT: 'প্রতিবেদনের তথ্য লোড করা যায়নি।',
      },
    },
    iotAi: {
      pageTitle: 'আইওটি সেন্সর নজরদারি ও এআই সমস্যা বিশ্লেষণ',
      pageSubtitle:
        'নিবন্ধিত সেন্সর পরিচালনা, যাচাইকৃত টেলিমেট্রি ইনজেশন, স্পষ্টভাবে চিহ্নিত সিমুলেটেড রিডিং এবং এআই তীব্রতা ও অগ্রাধিকার মূল্যায়ন।',
      tabs: {
        sensorsTelemetry: 'সেন্সর ও টেলিমেট্রি',
        aiAnalysis: 'এআই বিশ্লেষণ ও গুরুত্ব',
      },
      metrics: {
        registeredSensors: 'নিবন্ধিত সেন্সর',
        onlineSensors: 'অনলাইন সেন্সর',
        totalReadings: 'মোট গৃহীত রিডিং',
        aiAnalyses: 'এআই বিশ্লেষণ রেকর্ড',
      },
      sensorTypes: {
        water_depth: 'পানির গভীরতা (Water Depth)',
        road_vibration: 'সড়ক কম্পন (Road Vibration)',
        traffic_density: 'যানবাহন ঘনত্ব (Traffic Density)',
        visibility: 'দৃশ্যমানতা (Visibility)',
      },
      sourceTypes: {
        physical_iot: 'ভৌত আইওটি হার্ডওয়্যার',
        simulated_iot: 'সিমুলেটেড আইওটি (Simulated)',
        external_api: 'বাহ্যিক এপিআই স্ট্রিম',
      },
      telemetryOrigins: {
        SIMULATED: 'SIMULATED · সিমুলেটেড',
        PHYSICAL_IOT: 'PHYSICAL_IOT · হার্ডওয়্যার',
        EXTERNAL_API: 'EXTERNAL_API · এপিআই',
      },
      sensorStatuses: {
        online: 'অনলাইন',
        intermittent: 'অস্থির',
        offline: 'অফলাইন',
      },
      sensorsHeading: 'নিবন্ধিত আইওটি সেন্সর তালিকা',
      noSensors: 'এখনো কোনো সেন্সর নিবন্ধিত হয়নি। নতুন সেন্সর নিবন্ধন করুন অথবা সিমুলেটেড সেন্সর যোগ করুন।',
      seedSimulatedBtn: 'সিমুলেটেড সেন্সর যোগ করুন',
      seedingBtn: 'যোগ হচ্ছে...',
      simulateBatchBtn: 'সিমুলেটেড টেলিমেট্রি তৈরি করুন',
      simulatingBtn: 'তৈরি হচ্ছে...',
      registerSensorTitle: 'নতুন আইওটি সেন্সর নিবন্ধন করুন',
      sensorIdLabel: 'সেন্সর আইডি',
      sensorTypeLabel: 'সেন্সর ধরন',
      sourceTypeLabel: 'উৎস ধরন',
      sensorStatusLabel: 'সেন্সর অবস্থা',
      registerSensorBtn: 'সেন্সর নিবন্ধন করুন',
      registeringSensorBtn: 'সংরক্ষণ হচ্ছে...',
      ingestTitle: 'এপিআই টেলিমেট্রি ইনজেশন',
      ingestBtn: 'রিডিং ইনজেস্ট করুন',
      ingestingBtn: 'যাচাই ও সংরক্ষণ হচ্ছে...',
      dataTypeLabel: 'ডেটা টাইপ',
      valueLabel: 'পরিমাপ মান',
      unitLabel: 'একক (Unit)',
      linkedReportOptionalLabel: 'সংশ্লিষ্ট প্রতিবেদন (ঐচ্ছিক)',
      noLinkedReport: 'কোনো প্রতিবেদনের সাথে যুক্ত নয়',
      lastReadingLabel: 'সর্বশেষ রিডিং',
      noReadingYet: 'এখনো কোনো রিডিং নেই',
      readingsHeading: 'সাম্প্রতিক সেন্সর রিডিং ইতিহাস',
      noReadings: 'এখনো কোনো সেন্সর রিডিং সংরক্ষিত হয়নি।',
      aiStatusGeminiReady:
        'সার্ভার-সাইড Gemini AI বিশ্লেষণ ইঞ্জিন সচল আছে; প্রয়োজন হলে স্বয়ংক্রিয়ভাবে নিয়ম-ভিত্তিক মূল্যায়ন ব্যবহৃত হবে।',
      aiStatusFallbackMode:
        'স্বয়ংক্রিয় নিয়ম-ভিত্তিক ঝুঁকি মূল্যায়ন (Rule-Based Analysis) সক্রিয় রয়েছে।',
      analyzeFormTitle: 'সড়ক সমস্যা এআই বিশ্লেষণ ও তীব্রতা/অগ্রাধিকার নির্ধারণ',
      selectReportLabel: 'বিশ্লেষণের জন্য প্রতিবেদন নির্বাচন করুন',
      selectReadingOptionalLabel: 'প্রাসঙ্গিক সেন্সর রিডিং যুক্ত করুন (ঐচ্ছিক)',
      noAutoReadingOption: 'স্বয়ংক্রিয়ভাবে প্রতিবেদনের যুক্ত রিডিং ব্যবহার করুন',
      forceReanalyzeLabel: 'অপরিবর্তিত থাকলেও নতুন করে বিশ্লেষণ করুন',
      runAnalysisBtn: 'বিশ্লেষণ চালান',
      runningAnalysisBtn: 'বিশ্লেষণ হচ্ছে...',
      noReportsPrompt: 'বিশ্লেষণের জন্য কেন্দ্রীয় ডেটাবেসে এখনো কোনো সড়ক প্রতিবেদন জমা হয়নি।',
      goToReportBtn: 'সমস্যা প্রতিবেদন খুলুন',
      analysisResultTitle: 'এআই বিশ্লেষণ ফলাফল',
      analysisHistoryTitle: 'সংরক্ষিত বিশ্লেষণ ইতিহাস',
      noAnalysesYet: 'এখনো কোনো বিশ্লেষণ রেকর্ড তৈরি হয়নি।',
      sourceLabelGemini: 'Gemini AI বিশ্লেষণ',
      sourceLabelFallback: 'নিয়ম-ভিত্তিক মূল্যায়ন (Rule-Based)',
      confidenceLabel: 'আত্মবিশ্বাস (Confidence)',
      priorityScoreLabel: 'অগ্রাধিকার স্কোর',
      reasoningLabel: 'বিশ্লেষণ ব্যাখ্যা',
      factorsLabel: 'অগ্রাধিকার নির্ধারণের কারণসমূহ',
      sensorContextLabel: 'সংশ্লিষ্ট সেন্সর প্রেক্ষাপট',
      reusedNotice: 'ইনপুট অপরিবর্তিত থাকায় পূর্বের সামঞ্জস্যপূর্ণ বিশ্লেষণ রেকর্ড প্রদর্শিত হচ্ছে।',
      readOnlyTelemetryNote:
        'আপনি পর্যালোচনা মোডে রয়েছেন। সেন্সর নিবন্ধন ও ডেটা ইনজেশন কেবল IoT/Data Team ও Administrator-এর জন্য অনুমোদিত।',
      aiPipelineClarification:
        'এআই বিশ্লেষণ রেকর্ড সরাসরি জমাকৃত সড়ক প্রতিবেদনের সাথে যুক্ত; প্রতিবেদন শূন্য থাকলে বিশ্লেষণ রেকর্ড শূন্য থাকে, তবে সেন্সর রিডিং স্বতন্ত্রভাবে সংরক্ষিত হয়।',
      errors: {
        UNKNOWN_SENSOR: 'এই সেন্সর আইডি নিবন্ধিত নয়।',
        SENSOR_OFFLINE: 'অফলাইন সেন্সর থেকে রিডিং গ্রহণ করা যায় না।',
        DUPLICATE_SENSOR_ID: 'এই সেন্সর আইডি ইতিমধ্যে নিবন্ধিত রয়েছে।',
        DUPLICATE_READING: 'ডুপ্লিকেট সেন্সর রিডিং নিরাপদে প্রত্যাখ্যান করা হয়েছে।',
        SOURCE_TYPE_MISMATCH: 'পেলোডের উৎস নিবন্ধিত সেন্সরের উৎসের সাথে মিলছে না।',
        NO_SIMULATED_SENSORS: 'সক্রিয় সিমুলেটেড সেন্সর নেই। আগে সিমুলেটেড সেন্সর যোগ করুন।',
        INVALID_SENSOR_VALUE: 'সেন্সর পরিমাপ মান অনুমোদিত ভৌত সীমার বাইরে রয়েছে।',
        INVALID_SENSOR_ID: 'সেন্সর আইডি ৩–৬৪ অক্ষরের (ইংরেজি অক্ষর, সংখ্যা, _ বা -) হতে হবে।',
        INVALID_SENSOR_TYPE: 'সঠিক সেন্সর ধরন নির্বাচন করুন।',
        INVALID_SOURCE_TYPE: 'সঠিক ডেটা উৎস নির্বাচন করুন।',
        INVALID_SENSOR_STATUS: 'সঠিক সেন্সর অবস্থা নির্বাচন করুন।',
        INVALID_REPORT_ID: 'সঠিক রিপোর্ট আইডি প্রদান করুন।',
        INVALID_READING_ID: 'রিডিং আইডি ৩–৬৪ অক্ষরের হতে হবে।',
        INVALID_DATA_TYPE: 'ডেটা টাইপ ২–৬৪ অক্ষরের হতে হবে।',
        INVALID_UNIT: 'পরিমাপের একক ১–২৪ অক্ষরের হতে হবে।',
        INVALID_TIMESTAMP: 'সঠিক ISO-8601 সময় প্রদান করুন।',
        FORBIDDEN_ROLE: 'এই কার্যক্রম পরিচালনার জন্য আপনার ভূমিকার অনুমতি নেই।',
        RATE_LIMIT_EXCEEDED: 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে। অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
        DEFAULT: 'অনুরোধ সম্পন্ন করা যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।',
      },
    },
    smartMap: {
      pageTitle: 'ইন্টারেক্টিভ স্মার্ট ম্যাপ ও হটস্পট বিশ্লেষণ',
      pageSubtitle:
        'OpenStreetMap ভিত্তিক মানচিত্রে প্রকৃত সংরক্ষিত স্থানাঙ্কসহ সড়ক প্রতিবেদন দেখুন, এলাকা ও তীব্রতা অনুযায়ী ফিল্টার করুন এবং ক্লাস্টার ও হিটম্যাপ দৃশ্যে ঝুঁকিপূর্ণ এলাকা শনাক্ত করুন।',
      metrics: {
        totalMatched: 'ফিল্টারকৃত প্রতিবেদন',
        mappedPins: 'মানচিত্রে পিনযুক্ত',
        unmappedCount: 'অবৈধ/মানচিত্র-বহির্ভূত স্থানাঙ্ক',
        criticalHigh: 'উচ্চ / জরুরি তীব্রতা',
      },
      filters: {
        title: 'মানচিত্র ও এলাকা ফিল্টার',
        categoryLabel: 'ক্যাটাগরি',
        severityLabel: 'তীব্রতা',
        statusLabel: 'অবস্থা',
        areaLabel: 'এলাকা / অঞ্চল',
        dateFromLabel: 'তারিখ থেকে',
        dateToLabel: 'তারিখ পর্যন্ত',
        searchPlaceholder: 'আইডি, শিরোনাম বা এলাকা খুঁজুন...',
        allOption: 'সবগুলো',
        unclassifiedOption: 'অশ্রেণিবদ্ধ (মূল্যায়ন বাকি)',
        resetBtn: 'ফিল্টার রিসেট',
      },
      viewModes: {
        label: 'মানচিত্রের ধরন',
        pins: 'পিন',
        clusters: 'ক্লাস্টার',
        heatmap: 'ঘনত্ব (হিটম্যাপ)',
      },
      mapControls: {
        fitVisibleBtn: 'সকল পিন ফিট করুন',
        dhakaViewBtn: 'ঢাকা কেন্দ্র',
        bangladeshViewBtn: 'সমগ্র বাংলাদেশ',
        legendTitle: 'মানচিত্র সংকেত (ক্যাটাগরি ও তীব্রতা)',
        categoryLegendTitle: 'ক্যাটাগরি মার্কার',
        severityLegendTitle: 'তীব্রতার রং',
        osmNote: 'মানচিত্র টাইলস: OpenStreetMap (মার্কার ও হিটম্যাপ কেবল ডেটাবেসে সংরক্ষিত বৈধ স্থানাঙ্ক থেকে তৈরি)',
        privacyNotice: 'গোপনীয়তা সুরক্ষা: পাবলিক মানচিত্রে প্রতিবেদকের ব্যক্তিগত ইমেইল বা ফোন নম্বর প্রদর্শিত হয় না।',
        heatmapHint: 'হিটম্যাপ ও ক্লাস্টার স্তরগুলো কেবল প্রকৃত সংরক্ষিত প্রতিবেদনের অবস্থান ও ঘনত্ব থেকে গণনা করা হয়েছে।',
      },
      affectedAreasTitle: 'সর্বাধিক প্রভাবিত এলাকাসমূহ',
      affectedAreasSubtitle: 'ফিল্টারকৃত প্রতিবেদন অনুযায়ী শীর্ষ এলাকা নির্বাচন করে মানচিত্র ফোকাস করুন',
      affectedAreasEmpty: 'বর্তমান ফিল্টারে কোনো প্রভাবিত এলাকার তথ্য পাওয়া যায়নি।',
      totalIssuesLabel: 'মোট সমস্যা',
      openLabel: 'খোলা/চলমান',
      resolvedLabel: 'সমাধান',
      criticalHighLabel: 'উচ্চ/জরুরি',
      listHeading: 'সমন্বিত প্রতিবেদন তালিকা',
      noMatches: 'নির্বাচিত ফিল্টারে কোনো সড়ক প্রতিবেদন পাওয়া যায়নি।',
      selectedReportHeading: 'নির্বাচিত প্রতিবেদনের বিবরণ',
      selectPinHint: 'বিস্তারিত তথ্য দেখতে মানচিত্রের যেকোনো পিন অথবা পাশের তালিকা থেকে একটি প্রতিবেদন নির্বাচন করুন।',
      coordsLabel: 'সংরক্ষিত স্থানাঙ্ক',
      severityLabel: 'তীব্রতা ও অগ্রাধিকার',
      unclassifiedBadge: 'মূল্যায়ন বাকি',
      evidenceCountLabel: 'সহায়ক প্রমাণ ফাইল',
      viewTrackingBtn: 'অবস্থা ট্র্যাক করুন',
      openMonitoringBtn: 'জলাবদ্ধতা ও ঝুঁকি প্যানেলে যান',
      unmappedTitle: 'মানচিত্রে প্রদর্শিত না হওয়া প্রতিবেদন (স্থানাঙ্ক অসম্পূর্ণ/বহির্ভূত)',
      unmappedHint:
        'যাচাই নীতি অনুযায়ী নিচের প্রতিবেদনগুলোর স্থানাঙ্ক বাংলাদেশের সীমার বাইরে থাকায় কোনো কাল্পনিক পিন তৈরি করা হয়নি:',
      outsideBoundsLabel: 'বাংলাদেশের সীমার বাইরে',
      invalidCoordsLabel: 'অবৈধ স্থানাঙ্ক',
    },
    monitoringAlerts: {
      pageTitle: 'জলাবদ্ধতা, ঝুঁকিপূর্ণ স্থান ও সতর্কতা ব্যবস্থাপনা',
      pageSubtitle:
        'জলাবদ্ধতা-প্রবণ পয়েন্ট, দুর্ঘটনাপ্রবণ ও উচ্চ-তীব্রতার ঝুঁকি এবং স্বয়ংক্রিয় স্টেকহোল্ডার সতর্কতার রিয়েল ডেটাবেস দৃশ্য।',
      tabs: {
        waterlogging: 'জলাবদ্ধতা পর্যবেক্ষণ',
        hazards: 'ঝুঁকিপূর্ণ স্থান পর্যবেক্ষণ',
        alerts: 'সতর্কতা কেন্দ্র',
      },
      thresholdLevels: {
        normal: 'স্বাভাবিক / পর্যবেক্ষণ',
        elevated: 'উচ্চ সতর্কতা',
        critical: 'জরুরি / গুরুতর',
      },
      waterlogging: {
        heading: 'জলাবদ্ধতা ও ড্রেনেজ নজরদারি',
        subtitle:
          'জলাবদ্ধতা বিষয়ক নাগরিক প্রতিবেদন এবং পানির গভীরতা সেন্সর পরিমাপ সমন্বিত করে প্রদর্শিত।',
        thresholdTitle: 'পানির গভীরতা সতর্কতা সীমা',
        thresholdNormal: '< ১৫ সে.মি. · স্বাভাবিক পর্যবেক্ষণ',
        thresholdElevated: '১৫–২৯.৯ সে.মি. · উচ্চ জলাবদ্ধতা সতর্কতা',
        thresholdCritical: '≥ ৩০ সে.মি. · জরুরি জলাবদ্ধতা সতর্কতা',
        reportsHeading: 'জলাবদ্ধতা প্রতিবেদন',
        noReports: 'এখনো কোনো জলাবদ্ধতা প্রতিবেদন জমা হয়নি।',
        sensorsHeading: 'পানির গভীরতা সেন্সরসমূহ',
        noSensors: 'কোনো পানির গভীরতা সেন্সর নিবন্ধিত নেই। আইওটি ও এআই পেজ থেকে নিবন্ধন করুন।',
        readingsHeading: 'সাম্প্রতিক পানির গভীরতা রিডিং',
        noReadings: 'এখনো কোনো পানির গভীরতা রিডিং পাওয়া যায়নি।',
        simulatedBanner: 'স্বচ্ছতা: "SIMULATED" ট্যাগযুক্ত রিডিংগুলো সিমুলেটেড টেলিমেট্রি উৎস থেকে প্রাপ্ত; সরাসরি হার্ডওয়্যার নয়।',
        refreshBtn: 'রিফ্রেশ',
      },
      hazards: {
        heading: 'দুর্ঘটনাপ্রবণ ও সড়ক ঝুঁকি পর্যবেক্ষণ',
        subtitle:
          'সরাসরি ঝুঁকিপূর্ণ প্রতিবেদন, সড়ক গর্ত/সড়কবাতি এবং উচ্চ/জরুরি শ্রেণিবদ্ধ ঝুঁকিসমূহ ফিল্টার করুন।',
        filterCategoryLabel: 'ক্যাটাগরি ফিল্টার',
        filterSeverityLabel: 'তীব্রতা ফিল্টার',
        allOption: 'সব প্রাসঙ্গিক ঝুঁকি',
        inferredNotice:
          'তথ্য স্বচ্ছতা: কোনো কাল্পনিক দুর্ঘটনা পরিসংখ্যান ব্যবহার করা হয়নি। "অনুমিত ঝুঁকি" কেবল জমাকৃত প্রতিবেদন, সেন্সর সীমা বা এআই তীব্রতা থেকে প্রাপ্ত।',
        reportsHeading: 'শনাক্তকৃত ঝুঁকিপূর্ণ সড়ক প্রতিবেদন',
        noReports: 'নির্বাচিত ফিল্টারে কোনো ঝুঁকিপূর্ণ প্রতিবেদন নেই।',
        sensorsHeading: 'কম্পন, যানবাহন ঘনত্ব ও দৃশ্যমানতা সেন্সর',
        noSensors: 'সড়ক ঝুঁকি সম্পর্কিত কোনো সেন্সর নিবন্ধিত নেই।',
        originReportedBadge: 'সরাসরি ঝুঁকি প্রতিবেদন',
        originInferredBadge: 'প্রতিবেদন / তীব্রতা থেকে অনুমিত ঝুঁকি',
        thresholdsTitle: 'সেন্সর থ্রেশহোল্ড নীতি: কম্পন ≥৭ মি.মি./সে. | যানঘনত্ব ≥৫০/মি. | দৃশ্যমানতা ≤৩০০ মি.',
      },
      alerts: {
        bellLabel: 'সিস্টেম সতর্কতা ও নোটিফিকেশন',
        drawerTitle: 'জরুরি সতর্কতা কেন্দ্র',
        drawerSubtitle: 'নতুন প্রতিবেদন, উচ্চ-অগ্রাধিকার ও থ্রেশহোল্ড অতিক্রম করলে স্বয়ংক্রিয় সতর্কতা।',
        unreadSuffix: 'অপঠিত',
        emptyTitle: 'কোনো সতর্কতা পাওয়া যায়নি',
        emptyBody: 'নতুন সড়ক প্রতিবেদন, উচ্চ-তীব্রতা মূল্যায়ন বা থ্রেশহোল্ড সতর্কতা তৈরি হলে এখানে দেখা যাবে।',
        nonRecipientNote:
          'অপারেশনাল সতর্কতা পৌর কর্তৃপক্ষ, ট্রাফিক নিরাপত্তা ও অ্যাডমিনিস্ট্রেটরের কাছে প্রেরিত হয়।',
        markReadBtn: 'পঠিত চিহ্নিত করুন',
        markUnreadBtn: 'অপঠিত রাখুন',
        markAllReadBtn: 'সবগুলো পঠিত করুন',
        viewOnMapBtn: 'মানচিত্রে দেখুন',
        openAlertsCenterBtn: 'সব সতর্কতা দেখুন',
        evaluateTitle: 'বিদ্যমান প্রতিবেদনের জন্য সতর্কতা সমন্বয়/যাচাই করুন',
        selectReportLabel: 'প্রতিবেদন নির্বাচন করুন',
        evaluateBtn: 'সতর্কতা যাচাই ও প্রেরণ করুন',
        evaluatingBtn: 'যাচাই হচ্ছে...',
        evaluateSuccess: 'প্রযোজ্য নতুন সতর্কতা সংরক্ষিত হয়েছে।',
        evaluateNoNew: 'এই প্রতিবেদনের সকল প্রযোজ্য সতর্কতা ইতিমধ্যেই তৈরি রয়েছে।',
        filterAll: 'সব সতর্কতা',
        filterUnread: 'কেবল অপঠিত',
        simulatedTag: 'সিমুলেটেড টেলিমেট্রি',
        alertTypes: {
          new_issue: 'নতুন সমস্যা',
          high_priority: 'উচ্চ অগ্রাধিকার',
          waterlogging_warning: 'জলাবদ্ধতা সতর্কতা',
          hazard_zone: 'ঝুঁকিপূর্ণ এলাকা',
        },
        workflowEvents: {
          assignment_created: 'কাজ বণ্টন',
          maintenance_progress: 'মাঠপর্যায়ের অগ্রগতি',
          completion_requested: 'সমাধান যাচাই অনুরোধ',
          report_resolved: 'সমাধান নিশ্চিত',
          rework_requested: 'পুনরায় কাজ প্রয়োজন',
          authority_status_update: 'কর্তৃপক্ষ হালনাগাদ',
        },
      },
    },
    authorityReview: {
      pageTitle: 'কর্তৃপক্ষ পর্যালোচনা, বণ্টন ও সমাধান যাচাই',
      pageSubtitle:
        'জমাকৃত সড়ক প্রতিবেদন পরিদর্শন, তীব্রতা ও প্রমাণ যাচাই, রক্ষণাবেক্ষণ দল নিয়োগ ও চূড়ান্ত সমাধান অনুমোদন করুন।',
      metrics: {
        totalReports: 'মোট প্রতিবেদন',
        awaitingAssignment: 'বণ্টন অপেক্ষমাণ',
        inMaintenance: 'রক্ষণাবেক্ষণে চলমান',
        awaitingVerification: 'সমাধান যাচাই বাকি',
        resolvedTotal: 'সমাধান সম্পন্ন',
      },
      filters: {
        statusLabel: 'অবস্থা',
        categoryLabel: 'ক্যাটাগরি',
        searchPlaceholder: 'রিপোর্ট আইডি, শিরোনাম বা এলাকা...',
        allOption: 'সবগুলো',
        resetBtn: 'ফিল্টার রিসেট',
      },
      readOnlyBanner:
        'ট্রাফিক ও নিরাপত্তা কর্তৃপক্ষ মোড: আপনি প্রতিবেদন, এআই বিশ্লেষণ, প্রমাণ ও ইতিহাস পরিদর্শন করতে পারবেন। অবস্থা পরিবর্তন ও দল নিয়োগ কেবল পৌর কর্তৃপক্ষ বা অ্যাডমিনিস্ট্রেটরের জন্য নির্ধারিত।',
      privacyBanner:
        'গোপনীয়তা সুরক্ষা: প্রতিবেদকের ব্যক্তিগত ইমেইল ও ফোন নম্বর পর্যালোচনা কর্মক্ষেত্রে গোপন রাখা হয়েছে।',
      queueHeading: 'প্রতিবেদন পর্যালোচনা তালিকা',
      emptyList: 'নির্বাচিত ফিল্টারে কোনো প্রতিবেদন পাওয়া যায়নি।',
      selectPrompt: 'বিস্তারিত পরিদর্শন, বণ্টন ও সমাধান যাচাইয়ের জন্য তালিকা থেকে একটি প্রতিবেদন নির্বাচন করুন।',
      openMapBtn: 'স্মার্ট ম্যাপে দেখুন',
      verificationRequiredBadge: 'সমাধান যাচাই অপেক্ষমাণ',
      reportSummaryHeading: 'প্রতিবেদনের মূল তথ্য',
      submittedByLabel: 'প্রতিবেদক',
      aiSectionHeading: 'এআই বিশ্লেষণ ও অগ্রাধিকার',
      noAiYet: 'এই প্রতিবেদনে এখনো এআই বিশ্লেষণ চালানো হয়নি।',
      evidenceHeading: 'সহায়ক প্রমাণসমূহ',
      noEvidence: 'কোনো প্রমাণ ফাইল সংযুক্ত নেই।',
      editSectionHeading: 'প্রতিবেদনের তথ্য সংশোধন ও হালনাগাদ',
      titleLabel: 'শিরোনাম',
      categoryLabel: 'ক্যাটাগরি',
      areaLabel: 'এলাকা',
      addressLabel: 'ঠিকানা',
      descriptionLabel: 'বিবরণ',
      editRemarksLabel: 'সংশোধনের কারণ (অডিট মন্তব্য)',
      editRemarksPlaceholder: 'যেমন: মাঠপর্যায়ের পরিদর্শনের পর এলাকার নাম ও বিবরণ সংশোধিত',
      saveDetailsBtn: 'সংশোধন সংরক্ষণ করুন',
      savingDetailsBtn: 'সংরক্ষণ হচ্ছে...',
      detailsSavedMsg: 'প্রতিবেদনের তথ্য সংশোধিত হয়েছে এবং ইতিহাসে নথিভুক্ত হয়েছে।',
      statusSectionHeading: 'অবস্থা হালনাগাদ',
      newStatusLabel: 'নতুন অবস্থা',
      statusRemarksLabel: 'সিদ্ধান্তের মন্তব্য',
      statusRemarksPlaceholder: 'যেমন: প্রাথমিক যাচাই সম্পন্ন ও পর্যালোচনাধীন',
      saveStatusBtn: 'অবস্থা হালনাগাদ করুন',
      savingStatusBtn: 'হালনাগাদ হচ্ছে...',
      statusSavedMsg: 'অবস্থা পরিবর্তন ইতিহাসে সংরক্ষিত হয়েছে।',
      assignSectionHeading: 'রক্ষণাবেক্ষণ দল নিয়োগ',
      assigneeLabel: 'নিবন্ধিত রক্ষণাবেক্ষণ দল নির্বাচন করুন',
      noActiveTeams: 'কোনো সক্রিয় রক্ষণাবেক্ষণ দল পাওয়া যায়নি। অ্যাডমিন প্যানেল থেকে সক্রিয় দল তৈরি করুন।',
      dueDateLabel: 'নির্ধারিত শেষ তারিখ',
      assignRemarksLabel: 'কাজের নির্দেশনা (ঐচ্ছিক)',
      assignRemarksPlaceholder: 'যেমন: ড্রেনেজ গ্রিল পরিষ্কার ও সড়ক গর্ত ভরাট জরুরি',
      assignBtn: 'রক্ষণাবেক্ষণ দল নিয়োগ করুন',
      assigningBtn: 'নিয়োগ হচ্ছে...',
      assignedMsg: 'রক্ষণাবেক্ষণ দল নিয়োগ সম্পন্ন ও সতর্কতা প্রেরিত হয়েছে।',
      activeAssignmentNotice:
        'এই প্রতিবেদনে ইতিমধ্যে একটি সক্রিয় বা যাচাই-অপেক্ষমাণ রক্ষণাবেক্ষণ কাজ রয়েছে।',
      verifySectionHeading: 'চূড়ান্ত সমাধান যাচাই ও অনুমোদন',
      verifyPrompt:
        'রক্ষণাবেক্ষণ দল কাজ সম্পন্ন করার অনুরোধ পাঠিয়েছে। মাঠপর্যায়ের প্রমাণ ও অগ্রগতি যাচাই করে অনুমোদন দিন অথবা পুনরায় কাজে ফেরত পাঠান।',
      verifyRemarksLabel: 'যাচাই মন্তব্য',
      verifyRemarksPlaceholder: 'যেমন: মাঠপর্যায়ের ছবি অনুযায়ী সড়ক মেরামত সম্পূর্ণ হয়েছে',
      approveResolvedBtn: 'যাচাই অনুমোদন ও সমাধান নিশ্চিত করুন',
      returnWorkBtn: 'পুনরায় কাজ চলমান অবস্থায় ফেরত পাঠান',
      verifyingBtn: 'প্রক্রিয়াকরণ হচ্ছে...',
      approvedMsg: 'প্রতিবেদন যাচাইপূর্বক সমাধান হয়েছে (Resolved) হিসেবে চিহ্নিত হয়েছে।',
      returnedMsg: 'প্রতিবেদনটি পুনরায় মেরামতের জন্য রক্ষণাবেক্ষণ দলে ফেরত পাঠানো হয়েছে।',
      assignmentsHistoryHeading: 'রক্ষণাবেক্ষণ নিয়োগ ও মাঠ অগ্রগতি',
      noAssignmentsYet: 'এখনো কোনো রক্ষণাবেক্ষণ দল নিয়োগ দেওয়া হয়নি।',
      historyHeading: 'অবস্থা পরিবর্তনের ইতিহাস',
      errors: {
        COMPLETION_VERIFICATION_REQUIRED:
          'রক্ষণাবেক্ষণ দলের সমাধান অনুরোধ ও কর্তৃপক্ষের যাচাই ছাড়া সরাসরি "সমাধান হয়েছে" নির্ধারণ করা যাবে না।',
        ACTIVE_ASSIGNMENT_EXISTS: 'এই প্রতিবেদনে ইতিমধ্যে একটি সক্রিয় রক্ষণাবেক্ষণ কাজ চালু রয়েছে।',
        AWAITING_RESOLUTION_VERIFICATION: 'কাজটি বর্তমানে সমাধান যাচাইয়ের অপেক্ষায় রয়েছে।',
        NO_CHANGES_DETECTED: 'সংরক্ষণের আগে অন্তত একটি তথ্য পরিবর্তন করুন।',
        DEFAULT: 'কার্যক্রম সম্পন্ন করা যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।',
      },
    },
    maintenanceQueue: {
      pageTitle: 'রক্ষণাবেক্ষণ মাঠ তালিকা ও অগ্রগতি',
      pageSubtitle:
        'আপনার নামে নির্ধারিত রক্ষণাবেক্ষণ কাজের পরিদর্শন, মাঠপর্যায়ের অগ্রগতি, প্রমাণ আপলোড এবং সমাধান যাচাই অনুরোধ জমা দিন।',
      metrics: {
        totalAssigned: 'মোট অর্পিত কাজ',
        pendingAccept: 'গ্রহণ/পরিদর্শন বাকি',
        inProgress: 'কাজ চলমান',
        awaitingVerification: 'যাচাই অপেক্ষমাণ',
      },
      filterStatusLabel: 'কাজের অবস্থা ফিল্টার',
      allAssignmentsOption: 'সবগুলো কাজ',
      assignmentStatuses: {
        pending: 'অপেক্ষমাণ (Pending)',
        accepted: 'পরিদর্শিত (Accepted)',
        in_progress: 'কাজ চলমান (In Progress)',
        completed: 'সমাধান অনুরোধকৃত (Completed)',
      },
      updateTypes: {
        inspection: 'মাঠ পরিদর্শন (Inspection)',
        progress: 'কাজের অগ্রগতি (Progress)',
        resolution: 'মেরামত সম্পন্ন — যাচাই অনুরোধ',
      },
      authorityOversightBanner:
        'তদারকি দৃশ্য: আপনি কর্তৃপক্ষ/অ্যাডমিন হিসেবে সকল রক্ষণাবেক্ষণ কাজ দেখছেন। মাঠপর্যায়ের অগ্রগতি হালনাগাদ কেবল নির্ধারিত রক্ষণাবেক্ষণ দল জমা দিতে পারবেন।',
      emptyQueue: 'বর্তমানে কোনো অর্পিত রক্ষণাবেক্ষণ কাজ নেই।',
      selectPrompt: 'বিবরণ দেখতে এবং অগ্রগতি হালনাগাদ করতে তালিকা থেকে একটি কাজ নির্বাচন করুন।',
      assignedByLabel: 'বণ্টনকারী',
      assignedToLabel: 'দায়িত্বপ্রাপ্ত দল',
      dueDateLabel: 'নির্ধারিত তারিখ',
      locationLabel: 'ঘটনাস্থল ও স্থানাঙ্ক',
      openMapBtn: 'স্মার্ট ম্যাপে দেখুন',
      severityLabel: 'এআই তীব্রতা ও অগ্রাধিকার',
      unclassifiedBadge: 'মূল্যায়ন বাকি',
      evidenceHeading: 'সংযুক্ত প্রমাণসমূহ',
      addFieldEvidenceLabel: 'মাঠপর্যায়ের প্রমাণ ছবি/PDF যুক্ত করুন (মেরামতের আগে/পরে)',
      uploadEvidenceBtn: 'প্রমাণ আপলোড করুন',
      uploadingEvidenceBtn: 'আপলোড হচ্ছে...',
      evidenceSavedMsg: 'মাঠপর্যায়ের প্রমাণ সফলভাবে যুক্ত হয়েছে।',
      submitUpdateHeading: 'মাঠ পরিদর্শন ও অগ্রগতি নথিভুক্ত করুন',
      updateTypeLabel: 'হালনাগাদের ধরন',
      remarksLabel: 'মাঠপর্যায়ের বিবরণ / মন্তব্য',
      remarksPlaceholder: 'যেমন: ক্ষতিগ্রস্ত অংশ পরিদর্শন শেষে বিটুমিন কার্পেটিং শুরু করা হয়েছে',
      submitUpdateBtn: 'অগ্রগতি সংরক্ষণ করুন',
      submitCompletionBtn: 'কাজ সম্পন্ন — যাচাইয়ের জন্য পাঠান',
      submittingBtn: 'সংরক্ষণ হচ্ছে...',
      updateSavedMsg: 'মাঠপর্যায়ের হালনাগাদ সংরক্ষিত হয়েছে ও কর্তৃপক্ষকে সতর্কতা পাঠানো হয়েছে।',
      completionRequestedBanner:
        'কাজ সম্পন্নের অনুরোধ জমা হয়েছে। পৌর কর্তৃপক্ষ যাচাই করার পর প্রতিবেদনটি চূড়ান্ত সমাধান (Resolved) হিসেবে চিহ্নিত হবে।',
      resolvedClosedBanner: 'এই কাজটি কর্তৃপক্ষ কর্তৃক যাচাই ও চূড়ান্ত সমাধান হিসেবে অনুমোদিত হয়েছে।',
      updatesTimelineHeading: 'মাঠপর্যায়ের অগ্রগতি বিবরণী',
      noUpdatesYet: 'এখনো কোনো মাঠপর্যায়ের হালনাগাদ জমা দেওয়া হয়নি।',
      reportHistoryHeading: 'প্রতিবেদন অবস্থা ইতিহাস',
      errors: {
        ASSIGNMENT_ACCESS_DENIED: 'আপনি কেবল আপনার অ্যাকাউন্টে নির্ধারিত কাজই হালনাগাদ করতে পারবেন।',
        ASSIGNMENT_ALREADY_COMPLETED: 'এই কাজের সমাধান অনুরোধ ইতিমধ্যেই জমা হয়েছে এবং যাচাইয়ের অপেক্ষায় রয়েছে।',
        DEFAULT: 'হালনাগাদ সংরক্ষণ করা যায়নি।',
      },
    },
    analyticsPage: {
      pageTitle: 'অপারেশনাল বিশ্লেষণ ও রক্ষণাবেক্ষণ পরিকল্পনা',
      pageSubtitle:
        'প্রকৃত সংরক্ষিত প্রতিবেদন, তীব্রতা ও অগ্রাধিকার বণ্টন, প্রভাবিত এলাকা, জলাবদ্ধতা/ঝুঁকি প্রবণতা এবং রক্ষণাবেক্ষণ দলের কার্যভার বিশ্লেষণ।',
      filters: {
        dateFromLabel: 'তারিখ থেকে',
        dateToLabel: 'তারিখ পর্যন্ত',
        categoryLabel: 'ক্যাটাগরি',
        statusLabel: 'অবস্থা',
        areaLabel: 'এলাকা / অঞ্চল',
        granularityLabel: 'সময়সীমার ধরন',
        allOption: 'সবগুলো',
        resetBtn: 'ফিল্টার রিসেট',
      },
      granularities: {
        daily: 'দৈনিক',
        weekly: 'সাপ্তাহিক',
        monthly: 'মাসিক',
      },
      kpis: {
        totalReports: 'মোট প্রতিবেদন',
        openQueue: 'পর্যালোচনা / খোলা',
        assignedActive: 'বণ্টনকৃত ও চলমান',
        resolvedReports: 'সমাধান সম্পন্ন',
        resolutionRate: 'সমাধান হার',
        avgPriority: 'গড় অগ্রাধিকার স্কোর',
      },
      categoryBreakdownTitle: 'সড়ক সমস্যার ক্যাটাগরি বিভাজন',
      severityBreakdownTitle: 'তীব্রতা (Severity) বিভাজন',
      priorityBreakdownTitle: 'অগ্রাধিকার (Priority) বিভাজন',
      waterloggingHazardTitle: 'জলাবদ্ধতা ও ঝুঁকি প্রবণতা সারসংক্ষেপ',
      waterloggingReportsLabel: 'জলাবদ্ধতা প্রতিবেদন',
      hazardReportsLabel: 'ঝুঁকিপূর্ণ এলাকা প্রতিবেদন',
      highCriticalLabel: 'উচ্চ / জরুরি এআই ঝুঁকি',
      waterReadingsLabel: 'পানির গভীরতা সেন্সর রিডিং (সতর্কতা ≥১৫ সে.মি.)',
      hazardReadingsLabel: 'কম্পন / যানঘনত্ব / দৃশ্যমানতা রিডিং',
      simulatedDisclosure:
        'তথ্য স্বচ্ছতা: সেন্সর রিডিংয়ে সিমুলেটেড টেলিমেট্রি অন্তর্ভুক্ত থাকলে তা সিমুলেটেড উৎস থেকে প্রাপ্ত হিসেবে চিহ্নিত রয়েছে।',
      workloadTitle: 'রক্ষণাবেক্ষণ দলের কার্যভার ও সমাধান দক্ষতা',
      noMaintenanceTeams: 'এখনো কোনো রক্ষণাবেক্ষণ দল অ্যাকাউন্ট নিবন্ধিত নেই।',
      workloadHeaders: {
        teamMember: 'দলের সদস্য',
        status: 'অবস্থা',
        pending: 'অপেক্ষমাণ',
        inProgress: 'চলমান',
        awaitingVerify: 'যাচাই বাকি',
        resolved: 'সমাধানকৃত',
        total: 'মোট কাজ',
      },
      trendsTitle: 'প্রাপ্ত প্রতিবেদন বনাম সমাধানকৃত প্রতিবেদন',
      trendsSubtitle: 'সময়সীমা অনুযায়ী দাখিলকৃত প্রতিবেদন ও যাচাইকৃত সমাধানের তুলনা',
      submittedLegend: 'প্রাপ্ত প্রতিবেদন',
      resolvedLegend: 'সমাধানকৃত',
      emptyData: 'নির্বাচিত ফিল্টারে কোনো সংরক্ষিত প্রতিবেদন পাওয়া যায়নি।',
      resolvedSuffix: 'সমাধানকৃত',
      unclassifiedLabel: 'মূল্যায়ন বাকি',
      charts: {
        statusChartTitle: 'প্রতিবেদনের বর্তমান অবস্থা বণ্টন',
        statusChartSubtitle: 'দাখিল, পর্যালোচনা, চলমান, সমাধান ও প্রত্যাখ্যাত অবস্থার অনুপাত',
        areaChartTitle: 'সর্বাধিক প্রভাবিত এলাকাসমূহ',
        areaChartSubtitle: 'প্রতিবেদন সংখ্যা অনুযায়ী শীর্ষ অঞ্চলসমূহ',
        categoryChartSubtitle: 'ক্যাটাগরি অনুযায়ী মোট ও সমাধানকৃত প্রতিবেদন',
        severityChartSubtitle: 'এআই বা ঝুঁকি মূল্যায়ন অনুযায়ী তীব্রতার স্তর',
        priorityChartSubtitle: 'পি১ থেকে পি৪ অগ্রাধিকার অনুযায়ী প্রতিবেদন',
        maintenanceChartTitle: 'রক্ষণাবেক্ষণ দলের কার্যসম্পাদন তুলনা',
        maintenanceChartSubtitle: 'দায়িত্বপ্রাপ্ত কাজ বনাম সম্পন্ন ও যাচাইকৃত সমাধান',
        iotChartTitle: 'আইওটি সেন্সর নেটওয়ার্ক ও রিডিং পরিসংখ্যান',
        iotChartSubtitle: 'নিবন্ধিত সেন্সরের অবস্থা, উৎস ও সতর্কতা সীমা অতিক্রমকারী রিডিং',
        iotVolumeTrendTitle: 'দৈনিক সেন্সর রিডিং ও সতর্কতা প্রবণতা',
        loading: 'চার্টের প্রকৃত তথ্য লোড হচ্ছে...',
        error: 'চার্টের তথ্য লোড করা যায়নি।',
        retry: 'আবার চেষ্টা করুন',
        empty: 'চার্ট প্রদর্শনের জন্য পর্যাপ্ত সংরক্ষিত তথ্য নেই।',
        totalLabel: 'মোট',
        resolvedLabel: 'সমাধানকৃত',
        assignedLabel: 'মোট কাজ',
        completedLabel: 'সম্পন্ন অনুরোধ',
        verifiedLabel: 'সমাধান নিশ্চিত',
        onlineLabel: 'অনলাইন',
        intermittentLabel: 'অস্থির',
        offlineLabel: 'অফলাইন',
        readingsLabel: 'মোট রিডিং',
        elevatedLabel: 'সতর্কতা স্তর',
        simulatedSensorsLabel: 'সিমুলেটেড সেন্সর',
        realSensorsLabel: 'ভৌত/এপিআই সেন্সর',
        noTelemetry: 'এখনো কোনো সেন্সর বা রিডিং নথিভুক্ত হয়নি।',
        rateLabel: 'সমাধান হার',
      },
    },
    footer: {
      academicNote: 'পথসেবা — স্মার্ট সড়ক সহায়তা ও পৌর ঝুঁকি পর্যবেক্ষণ প্ল্যাটফর্ম',
      versionNote: 'বাংলা / English দ্বিভাষিক সিস্টেম',
    },
  },
  en: {
    brand: {
      name: 'PothSheba',
      tagline: 'Smarter Roads, Safer Bangladesh.',
      subtitle: 'IoT- and AI-Based Road Assistance and Hazard Warning Solution',
      prototypeNotice:
        'PothSheba Civic Road Assistance & Municipal Hazard Monitoring Platform',
    },
    header: {
      guestBadge: 'Guest View',
      languageLabel: 'Language',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
      primaryCtaReport: 'Report Issue',
      primaryCtaAuth: 'Sign In',
      signOut: 'Sign Out',
      signingOut: 'Signing out...',
    },
    navSections: {
      core: 'Core Workspace',
      monitoring: 'Map & Monitoring',
      operations: 'Maintenance & Analytics',
      foundation: 'System & Administration',
    },
    overview: {
      heading: 'PothSheba Operational Dashboard',
      subheading:
        'Unified civic workspace connecting citizen road reports, IoT sensor telemetry, AI severity triage, and municipal maintenance operations.',
      activeRoleLabel: 'Active Role',
      permittedModulesLabel: 'Accessible Modules',
      guestRoleName: 'Guest (Unauthenticated)',
      guestResponsibilities:
        'Guest visitors can inspect the public road map and aggregate report statistics. Sign in or register to submit road reports or open your role-scoped workspace.',
      signInPromptBtn: 'Sign In or Register',
      loadingLabel: 'Loading real-time operational data...',
      loadError: 'Unable to load dashboard overview.',
      retryBtn: 'Retry',
      awaitingAiLabel: 'Pending Triage',
      dueDatePrefix: 'Due',
      noReadingLabel: 'No readings yet',
      simulatedDisclosure:
        'Data transparency: Simulated IoT sensors and readings shown here originate from simulated telemetry feeds rather than physical roadside hardware.',
      metrics: {
        totalReports: 'Active Road Reports',
        waterloggingZones: 'Waterlogging Reports',
        pendingMaintenance: 'Pending Maintenance Tasks',
        iotNodesOnline: 'Online IoT Nodes',
        resolvedIssues: 'Resolved Reports',
        mappedPins: 'Mapped Locations',
      },
      kpiLabels: {
        my_total_reports: 'My Submitted Reports',
        my_open_reports: 'Open / Under Review',
        my_active_reports: 'Assigned / In Progress',
        my_resolved_reports: 'Resolved Reports',
        total_reports: 'Total Road Reports',
        awaiting_assignment: 'Awaiting Assignment',
        active_maintenance: 'Active Maintenance Tasks',
        resolved_reports: 'Resolved Reports',
        assigned_tasks: 'My Assigned Tasks',
        pending_inspection: 'Pending Inspection',
        in_progress_tasks: 'Active Field Work',
        completed_tasks: 'Completed / Verified',
        waterlogging_reports: 'Waterlogging Reports',
        hazard_high_risk: 'Hazard & High-Risk Issues',
        iot_nodes_online: 'Online IoT Sensors',
        unread_alerts: 'Unread Safety Alerts',
        registered_users: 'Active User Accounts',
        audit_history_records: 'Audit History Records',
        registered_sensors: 'Registered IoT Sensors',
        ingested_readings: 'Ingested Sensor Readings',
        ai_analyses: 'AI Analysis Records',
      },
      kpiSecondaryLabels: {
        awaitingVerificationSuffix: 'awaiting verification',
        verifiedResolvedSuffix: 'verified resolved',
        resolvedSuffix: 'resolved',
        simulatedSuffix: 'simulated',
        governanceLogsSuffix: 'governance & IoT logs',
      },
      scopeQueues: {
        guest_public_map: {
          title: 'Public Road & Hazard Map Summary',
          subtitle: 'Privacy-safe summary of recorded road reports without reporter personal details',
          emptyTitle: 'No Road Reports Submitted Yet',
          emptyBody: 'No road reports have been recorded yet. Sign in or register to submit the first report.',
          emptyCtaLabel: 'Sign In or Register',
          emptyCtaPage: 'auth_portal',
        },
        citizen_own_reports: {
          title: 'My Submitted Reports & Statuses',
          subtitle: 'Scoped strictly to road issues submitted from your account',
          emptyTitle: 'You Have Not Submitted Any Reports Yet',
          emptyBody: 'Report a pothole, waterlogging hotspot, or road hazard to track its progress here.',
          emptyCtaLabel: 'Report Road Issue',
          emptyCtaPage: 'report_issue',
        },
        municipal_operations: {
          title: 'Operational Triage & Maintenance Queue',
          subtitle: 'Prioritized road issues, severity scoring, and maintenance coordination',
          emptyTitle: 'No Reports in Operational Queue',
          emptyBody: 'No road issues have been submitted yet.',
        },
        maintenance_assigned_tasks: {
          title: 'My Assigned Maintenance Tasks',
          subtitle: 'Scoped strictly to field assignments assigned to your team account',
          emptyTitle: 'No Maintenance Tasks Assigned Yet',
          emptyBody: 'Tasks assigned to your team by Municipal Authority will appear here.',
          emptyCtaLabel: 'Open Maintenance Queue',
          emptyCtaPage: 'maintenance_queue',
        },
        traffic_safety_monitoring: {
          title: 'Waterlogging & Safety Monitoring Queue',
          subtitle: 'Waterlogging zones, accident hazards, and high/critical risk corridors',
          emptyTitle: 'No Monitoring or Hazard Reports Yet',
          emptyBody: 'No road hazard or waterlogging reports have been recorded yet.',
        },
        admin_system_overview: {
          title: 'System-Wide Recent Reports',
          subtitle: 'Centralized report summary across all corridors (reporter contact details omitted)',
          emptyTitle: 'No Reports Recorded Yet',
          emptyBody: 'Submitted reports and corresponding status updates will appear here once created.',
        },
        iot_telemetry_registry: {
          title: 'IoT Sensor Registry & Latest Telemetry',
          subtitle: 'Live sensor status and latest ingested roadside sensor readings',
          emptyTitle: 'No IoT Sensors Registered Yet',
          emptyBody: 'Register a sensor or initialize simulated demo nodes in the IoT & AI Analysis module.',
          emptyCtaLabel: 'Open IoT & AI Analysis',
          emptyCtaPage: 'iot_ingestion',
        },
      },
      pipelineTitle: 'Operational Resolution Workflow',
      pipelineSubtitle: 'End-to-end road issue lifecycle from citizen submission to verified repair',
      pipelineSteps: [
        {
          step: '01',
          title: 'Collection & Ingestion',
          frRef: 'Intake',
          detail: 'Ingest citizen reports, location tags, evidence, and IoT/API sensor streams.',
        },
        {
          step: '02',
          title: 'Validation & Storage',
          frRef: 'Quality',
          detail: 'Validate coordinates, payloads, and file rules before centralized storage.',
        },
        {
          step: '03',
          title: 'AI Triage & Scoring',
          frRef: 'Triage',
          detail: 'Analyze reports and sensor readings to classify severity and priority.',
        },
        {
          step: '04',
          title: 'Smart Map & Alerts',
          frRef: 'Monitoring',
          detail: 'Render interactive hazard/waterlogging map views and trigger priority alerts.',
        },
        {
          step: '05',
          title: 'Assignment & Resolution',
          frRef: 'Resolution',
          detail: 'Assign teams, record field updates, verify resolution, and preserve history.',
        },
      ],
      chartsSectionTitle: 'Operational Analytics & Visual Overview',
      chartsSectionSubtitle: 'Role-scoped visual insights computed directly from live database records',
      nearbyAreasTitle: 'Nearby Public Area Activity',
      nearbyAreasSubtitle: 'Aggregate incident counts by area without exposing individual reporter details',
      maintenanceBannerTitle: 'Field Maintenance Operations',
      maintenanceBannerCaption: 'Illustrative road maintenance workflow visual — live field metrics shown alongside',
      recentQueueTitle: 'Role-Scoped Operational Activity',
      recentQueueSubtitle: 'Live metrics and records queried from the operational database',
      viewAllMap: 'Open Smart Map',
      tableHeaders: {
        id: 'Report ID',
        issue: 'Issue Summary',
        location: 'Area & Coordinates',
        severity: 'Severity',
        status: 'Status',
        action: 'Open',
        sensorId: 'Sensor ID',
        sensorTypeOrigin: 'Type & Source',
        lastReading: 'Last Reading',
        assignmentStatus: 'Task Status',
      },
      inspectAction: 'Inspect',
      roleResponsibilitiesTitle: 'Active Role Responsibilities & Scope',
      quickJumpTitle: 'Role-Authorized Workspace Routes',
    },
    moduleShell: {
      foundationBadge: 'Operational Module',
      coveredFRsLabel: 'Module Capabilities',
      authorizedRolesLabel: 'Authorized User Roles',
      targetEntitiesLabel: 'Data Domains',
      integrationModeLabel: 'Integration Mode',
      realIntegration: 'Live Integration',
      simulatedIntegration: 'Simulated Telemetry Feed',
      plannedWorkflowTitle: 'Workflow Summary',
      interactivePreviewTitle: 'Module Overview',
      openArchitectureBtn: 'Open Operational Overview',
      backToOverviewBtn: 'Back to Overview',
      authPreview: {
        signInTab: 'Login',
        signUpTab: 'Sign Up',
        emailLabel: 'Email Address',
        passwordLabel: 'Password',
        roleSelectLabel: 'Account Role',
        fullNameLabel: 'Full Name',
        phoneLabel: 'Phone Number',
        submitNote: 'Session-backed credential verification active.',
      },
      reportPreview: {
        titleLabel: 'Problem Title',
        categoryLabel: 'Category',
        coordsLabel: 'Geographic Coordinates (Latitude, Longitude)',
        evidenceLabel: 'Supporting Evidence',
        validateCoordsBtn: 'Validate Coordinates',
        validCoordsMsg: 'Valid coordinates: within Bangladesh road corridor bounds.',
        invalidCoordsMsg: 'Invalid coordinates: provide valid decimal latitude and longitude.',
      },
      mapPreview: {
        filterCategory: 'Category Filter',
        filterSeverity: 'Severity Filter',
        filterStatus: 'Status Filter',
        allOption: 'All',
        coordinatesHeader: 'Geo-Tagged Records',
        noMatches: 'No records match the selected filters.',
      },
      iotPreview: {
        sourceLabel: 'Sensor Source Mode',
        endpointLabel: 'Ingestion API Contract',
        validationRuleLabel: 'Payload Validation Rules',
      },
    },
    architecture: {
      pageTitle: 'SRS Architecture & Requirement Blueprint',
      pageSubtitle:
        'Complete mapping of PothSheba FR1–FR28, 6 system actors, 12 ERD entities, and phased implementation roadmap.',
      tabs: {
        frMatrix: 'FR1–FR28 Mapping',
        actorsRbac: 'Actors & RBAC',
        databaseErd: '12 Database Entities',
        integrationsPlan: 'Integrations & Plan',
      },
      searchPlaceholder: 'Search by FR ID or requirement...',
      allModulesFilter: 'All Modules',
      allStatusesFilter: 'All Statuses',
      frColumns: {
        id: 'ID',
        requirement: 'Functional Requirement',
        stakeholders: 'Stakeholders',
        targetPage: 'Target Page',
        status: 'Status',
        evidence: 'Module, DB & Verification',
      },
      actorColumns: {
        role: 'Actor / Role',
        responsibilities: 'Responsibilities (SRS §2.2)',
        keyFRs: 'Primary FRs',
        defaultRoute: 'Default Route',
      },
      erdColumns: {
        entity: 'ERD Entity',
        keys: 'Primary & Foreign Keys',
        fields: 'Core Attributes',
        usedBy: 'Used By FRs',
      },
      integrationSection: {
        realTitle: 'Real Integrations',
        simulatedTitle: 'Simulated Integrations (per SRS §2.3 & FR11)',
        planTitle: 'Phased Development Plan',
        limitationsTitle: 'SRS Gaps & Technical Limitations',
        realItems: [
          'Responsive bilingual web interface (React + TypeScript + Tailwind CSS)',
          'Centralized database persistence & Express REST API (/api/*) ready for SQLite/PostgreSQL',
          'Browser Geolocation API & interactive map rendering (Leaflet / OpenStreetMap)',
          'Server-side Gemini AI analysis engine (FR15–FR17 severity and priority scoring)',
          'Strict input validation, role-based access control (RBAC), and audit trails (FR28)',
        ],
        simulatedItems: [
          'Physical IoT roadside sensors (water depth, road vibration, traffic density) — simulated telemetry generator per SRS §2.3 & FR11',
          'External municipal/SMS gateway notifications — prototype in-app alert queue & API ingestion simulator',
        ],
        roadmapPhases: [
          {
            phase: 'Phases 1–4 (Completed)',
            title: 'Foundation, Auth/RBAC, Problem Reporting & IoT/AI Ingestion',
            scope: '12-table SQLite schema, scrypt sessions, evidence uploads, and IoT + Gemini/fallback triage.',
          },
          {
            phase: 'Phases 5–7 (Completed)',
            title: 'Smart Map, Hazard/Waterlogging Alerts, Maintenance & Analytics',
            scope: 'Leaflet/OSM interactive map, threshold alerts, team assignment, resolution verification, and FR27 analytics.',
          },
          {
            phase: 'Phases 8–11 (Completed)',
            title: 'Security Hardening, Role-Aware Dashboard & Release Audits',
            scope: 'Endpoint rate limits, production SESSION_SECRET guard, real SQLite dashboard KPIs, and E2E integration tests.',
          },
          {
            phase: 'Phase 12 (Current)',
            title: 'Admin Data Integrity, SRS Accuracy & Unified Audit Governance',
            scope: 'Server directory filters/pagination, self-protection, append-only governance audit trail, and verified FR1–FR28 status.',
          },
        ],
        limitationsItems: [
          'Per SRS §2.3 and FR11, physical roadside IoT hardware is substituted with a labeled simulated sensor stream for prototype demonstration.',
          'When GEMINI_API_KEY is unset, FR15 AI triage explicitly activates deterministic rule-based fallback rather than mocking Gemini output.',
          'FR22 implements real-time in-app alerts; external SMS/email gateway transport is not wired.',
        ],
      },
    },
    statuses: {
      submitted: 'Submitted',
      validated: 'Validated',
      under_review: 'Under Review',
      assigned: 'Assigned',
      in_progress: 'In Progress',
      resolved: 'Resolved',
      rejected: 'Rejected',
    },
    severities: {
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      critical: 'Critical',
    },
    priorities: {
      p4_low: 'P4 · Low',
      p3_normal: 'P3 · Normal',
      p2_high: 'P2 · High Priority',
      p1_urgent: 'P1 · Urgent',
    },
    moduleGroups: {
      auth: 'Auth & Access Control',
      reporting: 'Citizen & Stakeholder Reporting',
      iot_ai: 'IoT & AI Analysis',
      mapping_alerts: 'Smart Map & Alerts',
      maintenance_analytics: 'Maintenance & Analytics',
    },
    foundationStatuses: {
      implemented: 'Implemented',
      partially_implemented: 'Partially Implemented',
      planned: 'Planned',
      not_verified: 'Not Verified',
    },
    auth: {
      pageTitle: 'Authentication & Access Gateway',
      pageSubtitle:
        'Session-backed credential login, Citizen registration, and role-based access control.',
      signInTab: 'Login',
      signUpTab: 'Citizen Sign Up',
      bootstrapTab: 'Initial Admin Setup',
      fullNameLabel: 'Full Name',
      fullNamePlaceholder: 'e.g., Rajat Roy',
      phoneLabel: 'Phone Number',
      phonePlaceholder: '+8801711000000',
      emailLabel: 'Email Address',
      emailPlaceholder: 'name@example.com',
      passwordLabel: 'Password (min 8 characters)',
      passwordPlaceholder: 'Enter at least 8 characters',
      signInBtn: 'Sign In',
      signUpBtn: 'Create Citizen Account',
      bootstrapBtn: 'Create Initial Administrator',
      submittingBtn: 'Verifying...',
      citizenRoleRuleNotice:
        'Public registration creates Citizen accounts only. Municipal Authority, Maintenance Team, Traffic & Safety, IoT/Data Team, and Administrator accounts are provisioned by an Administrator.',
      bootstrapNotice:
        'No Administrator exists yet. Create the initial Administrator account once; this setup tab locks automatically afterwards.',
      validation: {
        INVALID_FULL_NAME: 'Full name must be at least 2 characters.',
        INVALID_EMAIL: 'Please enter a valid email address.',
        INVALID_PHONE: 'Enter a valid phone number (8 to 18 digits).',
        INVALID_PASSWORD: 'Password must be at least 8 characters.',
      },
      errors: {
        DUPLICATE_EMAIL: 'An account with this email address already exists.',
        DUPLICATE_PHONE: 'An account with this phone number already exists.',
        INVALID_CREDENTIALS: 'Incorrect email address or password.',
        ACCOUNT_INACTIVE: 'This account is not active. Please contact an Administrator.',
        ROLE_SELF_ASSIGNMENT_FORBIDDEN: 'Privileged roles cannot be requested during public registration.',
        BOOTSTRAP_ALREADY_COMPLETED: 'An Administrator already exists. Please sign in instead.',
        RATE_LIMIT_EXCEEDED: 'Too many requests. Please wait a moment before trying again.',
        DEFAULT: 'Unable to complete the request. Please verify your details and try again.',
      },
    },
    admin: {
      pageTitle: 'User Accounts & Role Governance',
      pageSubtitle:
        'Provision accounts across all stakeholder roles, assign permissions, and manage account statuses.',
      directoryTitle: 'Registered User Directory',
      totalUsersLabel: 'Total Accounts',
      activeUsersLabel: 'Active',
      pendingUsersLabel: 'Pending',
      suspendedUsersLabel: 'Suspended',
      searchLabel: 'Search',
      searchPlaceholder: 'Name, email, phone, or User ID...',
      filterRoleLabel: 'Filter Role',
      filterStatusLabel: 'Filter Status',
      sortLabel: 'Sort By',
      sortOptions: {
        newest: 'Newest First',
        oldest: 'Oldest First',
        name_asc: 'Name (A–Z)',
        role: 'By Role',
      },
      resetFiltersBtn: 'Reset',
      retryBtn: 'Retry',
      emptyDirectory: 'No user accounts match the current directory filters.',
      selfProtectedTag: 'Self-Protected (Current Admin)',
      prevPageBtn: 'Previous',
      nextPageBtn: 'Next',
      pageIndicator: 'Page',
      createUserTitle: 'Provision New User or Stakeholder Account',
      createUserBtn: 'Create Account',
      creatingBtn: 'Saving...',
      roleLabel: 'Account Role',
      statusLabel: 'Account Status',
      tableHeaders: {
        name: 'Name & ID',
        contact: 'Email & Phone',
        role: 'Role',
        status: 'Status',
        created: 'Created',
      },
      accountStatuses: {
        active: 'Active',
        pending: 'Pending',
        suspended: 'Suspended',
      },
      createSuccess: 'User account created successfully.',
      updateSuccess: 'User role and status updated.',
      municipalReadOnlyTitle: 'Municipal Authority Scope Verified',
      municipalReadOnlyBody:
        'You are signed in as Municipal Authority. User provisioning, role updates, and system-wide audit logs are restricted to the System Administrator.',
      rbacCheckVerified: 'Server-side access control verified',
      tabs: {
        users: 'Users & Roles',
        audit: 'Audit & History Log',
      },
      actionsLabel: 'Quick Actions',
      activateBtn: 'Activate',
      suspendBtn: 'Suspend',
      audit: {
        heading: 'Central Report History Audit Trail',
        subtitle:
          'Immutable chronological record of report status transitions plus Admin & IoT governance actions.',
        totalRecords: 'Report History Entries',
        totalGovernanceLogs: 'Governance & IoT Logs',
        trackedReports: 'Reports Tracked',
        activeAccounts: 'Active Accounts',
        suspendedAccounts: 'Suspended Accounts',
        filterSource: 'Audit Source',
        sourceOptions: {
          all: 'All Sources (Combined)',
          report_history: 'Report History Only',
          governance: 'Admin & IoT Governance Only',
        },
        filterStatus: 'Status Filter',
        filterRole: 'Actor Role Filter',
        searchPlaceholder: 'Search Report ID, sensor, actor, or remarks...',
        allOption: 'All',
        resetBtn: 'Reset',
        emptyHistory: 'No report history records match the selected filters.',
        governanceHeading: 'Administrator & IoT Governance Audit Log',
        emptyGovernance: 'No governance or IoT audit entries match the selected filters.',
        noCorrelation: 'No correlation ID',
        columns: {
          timestamp: 'Timestamp',
          report: 'Report & Area',
          transition: 'Status Transition',
          actor: 'Actor',
          remarks: 'Remarks',
        },
        governanceColumns: {
          timestamp: 'Timestamp',
          action: 'Action & Target',
          actor: 'Actor',
          summary: 'Summary & Correlation ID',
        },
      },
    },
    reportForm: {
      pageTitle: 'Report Road or Public-Space Issue',
      pageSubtitle:
        'Submit validated problem details, Bangladesh geo-coordinates, and supporting evidence to the central operations center.',
      titleLabel: 'Problem Title',
      titlePlaceholder: 'e.g., Deep pothole near Mirpur-10 intersection',
      categoryLabel: 'Problem Category',
      descriptionLabel: 'Detailed Description',
      descriptionPlaceholder: 'Describe the issue, traffic or safety impact, and duration...',
      locationSectionTitle: 'Geographic Location Tagging',
      areaLabel: 'Area / Thana / City',
      areaPlaceholder: 'e.g., Mirpur-10, Dhaka',
      addressLabel: 'Street Address or Landmark',
      addressPlaceholder: 'e.g., Begum Rokeya Sarani near Fire Station',
      latitudeLabel: 'Latitude',
      longitudeLabel: 'Longitude',
      useGpsBtn: 'Use My Current Location',
      gpsLoadingBtn: 'Requesting location...',
      gpsAccuracyNote: 'Browser GPS reported accuracy: approx.',
      gpsPermissionDenied: 'Location permission was denied. Click the map or enter coordinates manually.',
      gpsUnavailable: 'Geolocation is unavailable in this browser.',
      gpsOutsideBangladesh: 'Detected browser coordinates fall outside Bangladesh bounds.',
      mapPickerTitle: 'Interactive Bangladesh Location Picker',
      mapPickerHint: 'Click anywhere on the map to pin coordinates, or enter latitude/longitude manually.',
      mapModeNational: 'All Bangladesh',
      mapModeDhaka: 'Dhaka Corridor',
      coordsValidMsg: 'Valid coordinates within Bangladesh geographic bounds.',
      coordsPendingMsg: 'No location pinned yet — click the map or enter coordinates.',
      evidenceSectionTitle: 'Supporting Evidence (up to 3 files)',
      evidenceHint: 'Permitted formats: JPG, PNG, WEBP, or PDF (max 5 MB per file).',
      selectFilesBtn: 'Choose Images or PDF Files',
      removeFileBtn: 'Remove',
      submitBtn: 'Submit Problem Report',
      submittingBtn: 'Validating & Saving...',
      successTitle: 'Problem Report Submitted',
      successBody:
        'Your report and initial status record have been saved to the central database.',
      generatedIdLabel: 'Unique Report ID',
      trackNewReportBtn: 'Track Report Status',
      submitAnotherBtn: 'Submit Another Report',
      referenceGuideTitle: 'Issue Category Reference Guide (Illustrative Examples)',
      referenceGuideSubtitle: 'Use these visual examples to select the most accurate issue category.',
      referenceDisclaimer: 'Illustrative guide only — not real incident evidence.',
      referenceCategories: {
        pothole: 'Road Pothole',
        waterlogging: 'Waterlogging',
        damaged_road: 'Damaged Road Surface',
        broken_drainage: 'Broken Drainage',
        traffic_hazard: 'Road & Traffic Hazard',
      },
      validation: {
        INVALID_TITLE_LENGTH: 'Title must be between 5 and 160 characters.',
        INVALID_DESCRIPTION_LENGTH: 'Description must be at least 10 characters.',
        INVALID_CATEGORY_ID: 'Please select a valid category.',
        UNKNOWN_CATEGORY_ID: 'Selected category does not exist in the database.',
        INVALID_ADDRESS: 'Street address must be at least 3 characters.',
        INVALID_AREA_NAME: 'Area or city name must be at least 2 characters.',
        COORDINATES_NAN: 'Enter valid numeric latitude and longitude coordinates.',
        OUTSIDE_BANGLADESH_BOUNDS:
          'Coordinates must fall within Bangladesh bounds (20.5–26.7 N, 88.0–92.7 E).',
        UNSUPPORTED_FILE_TYPE: 'Only JPG, PNG, WEBP, or PDF files are permitted.',
        INVALID_FILE_SIZE: 'Each file must be between 1 byte and 5 MB.',
        INVALID_FILE_SIGNATURE: 'File content does not match its declared image or PDF format.',
        TOO_MANY_EVIDENCE_FILES: 'At most 3 supporting evidence files may be attached.',
        EVIDENCE_BATCH_TOO_LARGE: 'Total combined size of attached files per upload must not exceed 4 MB.',
        DEFAULT: 'Validation failed. Please review the form fields and try again.',
      },
    },
    tracking: {
      pageTitle: 'Issue Status Tracking & Timeline',
      pageSubtitle:
        'Search by Report ID, review authorized supporting evidence, and inspect the chronological status history.',
      searchPlaceholder: 'Search by Report ID (e.g., PS-2026-...)',
      searchBtn: 'Search',
      showAllBtn: 'Show All',
      myReportsHeading: 'My Submitted Reports',
      allReportsHeading: 'Authorized Reports Queue',
      emptyList: 'No reports found matching your access scope.',
      selectPrompt: 'Select a report from the list or search by Report ID to inspect status and history.',
      reportIdLabel: 'Report ID',
      submittedAtLabel: 'Submitted At',
      submittedByLabel: 'Submitted By',
      locationLabel: 'Location & Coordinates',
      evidenceHeading: 'Supporting Evidence',
      noEvidence: 'No supporting evidence files attached to this report.',
      addEvidenceLabel: 'Attach Additional Evidence',
      uploadEvidenceBtn: 'Upload Evidence',
      uploadingBtn: 'Uploading...',
      evidenceUploadedMsg: 'Evidence uploaded and attached successfully.',
      viewPdfLabel: 'Open PDF Document',
      historyHeading: 'Chronological Status Timeline',
      initialStatusTag: 'Initial Submission',
      statusUpdateTitle: 'Record Status Transition',
      newStatusLabel: 'New Status',
      remarksLabel: 'Remarks',
      remarksPlaceholder: 'e.g., Initial validation passed and moved under review',
      saveStatusBtn: 'Append to History',
      savingStatusBtn: 'Saving...',
      statusUpdatedMsg: 'Status change saved to report history.',
      errors: {
        REPORT_NOT_FOUND: 'No report found with that Report ID.',
        REPORT_ACCESS_DENIED: 'You can only view status history for reports submitted by your account.',
        FORBIDDEN_ROLE: 'Your role is not authorized to view issue tracking.',
        DEFAULT: 'Unable to load report details.',
      },
    },
    iotAi: {
      pageTitle: 'IoT Sensor Monitoring & AI Road Issue Analysis',
      pageSubtitle:
        'Manage registered sensors, ingest validated readings, generate clearly labeled simulated telemetry, and classify severity & priority.',
      tabs: {
        sensorsTelemetry: 'Sensors & Telemetry',
        aiAnalysis: 'AI Analysis & Triage',
      },
      metrics: {
        registeredSensors: 'Registered Sensors',
        onlineSensors: 'Online Sensors',
        totalReadings: 'Ingested Readings',
        aiAnalyses: 'AI Analysis Records',
      },
      sensorTypes: {
        water_depth: 'Water Depth',
        road_vibration: 'Road Vibration',
        traffic_density: 'Traffic Density',
        visibility: 'Visibility',
      },
      sourceTypes: {
        physical_iot: 'Physical IoT Hardware',
        simulated_iot: 'Simulated IoT',
        external_api: 'External API Stream',
      },
      telemetryOrigins: {
        SIMULATED: 'SIMULATED',
        PHYSICAL_IOT: 'PHYSICAL IoT',
        EXTERNAL_API: 'EXTERNAL API',
      },
      sensorStatuses: {
        online: 'Online',
        intermittent: 'Intermittent',
        offline: 'Offline',
      },
      sensorsHeading: 'Registered IoT Sensors',
      noSensors: 'No sensors registered yet. Register a sensor below or initialize clearly labeled simulated demo sensors.',
      seedSimulatedBtn: 'Initialize Demo Simulated Sensors',
      seedingBtn: 'Initializing...',
      simulateBatchBtn: 'Generate Simulated Telemetry',
      simulatingBtn: 'Generating...',
      registerSensorTitle: 'Register IoT Sensor',
      sensorIdLabel: 'Sensor ID',
      sensorTypeLabel: 'Sensor Type',
      sourceTypeLabel: 'Source Classification',
      sensorStatusLabel: 'Sensor Status',
      registerSensorBtn: 'Register Sensor',
      registeringSensorBtn: 'Registering...',
      ingestTitle: 'Manual Telemetry Ingestion',
      ingestBtn: 'Ingest Reading',
      ingestingBtn: 'Validating & Storing...',
      dataTypeLabel: 'Data Type',
      valueLabel: 'Measured Value',
      unitLabel: 'Unit',
      linkedReportOptionalLabel: 'Link to Report (Optional)',
      noLinkedReport: 'Not linked to a specific report',
      lastReadingLabel: 'Last Reading',
      noReadingYet: 'No readings received yet',
      readingsHeading: 'Recent Ingestion History',
      noReadings: 'No telemetry readings ingested yet.',
      aiStatusGeminiReady:
        'Server-side AI triage engine is active with automatic rule-based fallback if upstream is unavailable.',
      aiStatusFallbackMode:
        'Deterministic Rule-Based Triage is active for severity and priority scoring.',
      analyzeFormTitle: 'Run Road Issue Analysis, Severity & Priority Triage',
      selectReportLabel: 'Select Submitted Report',
      selectReadingOptionalLabel: 'Correlate Sensor Reading (Optional)',
      noAutoReadingOption: 'Auto-use latest reading linked to report (if any)',
      forceReanalyzeLabel: 'Force new analysis record even if inputs are unchanged',
      runAnalysisBtn: 'Run Road Issue Analysis',
      runningAnalysisBtn: 'Analyzing...',
      noReportsPrompt: 'No road reports exist in the database yet to analyze.',
      goToReportBtn: 'Go to Report Road Issue',
      analysisResultTitle: 'Selected AI Analysis Output',
      analysisHistoryTitle: 'Persisted AI Analysis History',
      noAnalysesYet: 'No AI analysis records saved yet.',
      sourceLabelGemini: 'Gemini AI Analysis',
      sourceLabelFallback: 'Rule-Based Triage',
      confidenceLabel: 'Confidence',
      priorityScoreLabel: 'Priority Score',
      reasoningLabel: 'Analysis Reasoning',
      factorsLabel: 'Priority Classification Factors',
      sensorContextLabel: 'Correlated Sensor Context',
      reusedNotice: 'Inputs unchanged since last analysis — returned existing consistent assessment.',
      readOnlyTelemetryNote:
        'Read-only monitoring view: Sensor registration and telemetry ingestion require IoT/Data Team or Administrator role.',
      aiPipelineClarification:
        'AI analysis records link directly to submitted reports; when zero reports exist, AI analysis records remain zero while sensor readings persist independently.',
      errors: {
        UNKNOWN_SENSOR: 'Unknown sensor ID — register the sensor before ingesting telemetry.',
        SENSOR_OFFLINE: 'Offline sensors cannot accept incoming telemetry readings.',
        DUPLICATE_SENSOR_ID: 'A sensor with this Sensor ID is already registered.',
        DUPLICATE_READING: 'Duplicate telemetry submission was rejected safely.',
        SOURCE_TYPE_MISMATCH: 'Payload source_type does not match the registered sensor source.',
        NO_SIMULATED_SENSORS: 'No active simulated sensors found. Initialize demo simulated sensors first.',
        INVALID_SENSOR_VALUE: 'Sensor reading value falls outside permitted physical bounds.',
        INVALID_SENSOR_ID: 'Sensor ID must be 3–64 characters (letters, digits, _ or -).',
        INVALID_SENSOR_TYPE: 'Please select a valid sensor type.',
        INVALID_SOURCE_TYPE: 'Please select a valid source type.',
        INVALID_SENSOR_STATUS: 'Please select a valid sensor status.',
        INVALID_REPORT_ID: 'Please enter a valid report identifier.',
        INVALID_READING_ID: 'Reading ID must be 3–64 characters.',
        INVALID_DATA_TYPE: 'Data type must be 2–64 valid characters.',
        INVALID_UNIT: 'Measurement unit must be between 1 and 24 characters.',
        INVALID_TIMESTAMP: 'Timestamp must be a valid ISO-8601 date/time.',
        FORBIDDEN_ROLE: 'Your role is not authorized to perform this IoT/AI operation.',
        RATE_LIMIT_EXCEEDED: 'Too many requests. Please wait a moment before trying again.',
        DEFAULT: 'Unable to complete the request. Verify fields and try again.',
      },
    },
    smartMap: {
      pageTitle: 'Interactive Smart Map & Hotspot Analysis',
      pageSubtitle:
        'Visualize persisted road reports using real database coordinates on OpenStreetMap, filter by area and severity, and inspect pin, cluster, and density layers.',
      metrics: {
        totalMatched: 'Matched Reports',
        mappedPins: 'Mapped Pins',
        unmappedCount: 'Invalid / Unmapped Coords',
        criticalHigh: 'Critical / High Severity',
      },
      filters: {
        title: 'Map & Area Filters',
        categoryLabel: 'Category',
        severityLabel: 'Severity (AI)',
        statusLabel: 'Status',
        areaLabel: 'Area / Corridor',
        dateFromLabel: 'Date From',
        dateToLabel: 'Date To',
        searchPlaceholder: 'Search ID, title, or area...',
        allOption: 'All',
        unclassifiedOption: 'Unclassified (Pending Triage)',
        resetBtn: 'Reset Filters',
      },
      viewModes: {
        label: 'Map Layer',
        pins: 'Pins',
        clusters: 'Clusters',
        heatmap: 'Density (Heatmap)',
      },
      mapControls: {
        fitVisibleBtn: 'Fit Visible Pins',
        dhakaViewBtn: 'Dhaka Focus',
        bangladeshViewBtn: 'All Bangladesh',
        legendTitle: 'Map Legend (Category & Severity)',
        categoryLegendTitle: 'Category Shapes',
        severityLegendTitle: 'Severity Colors',
        osmNote: 'Map tiles: OpenStreetMap. Markers and heat overlays render exclusively from persisted Bangladesh coordinates.',
        privacyNotice: 'Privacy guard: Public Smart Map omits reporter email, phone, and personal identifiers.',
        heatmapHint: 'Cluster and density views are computed strictly from real persisted report coordinates.',
      },
      affectedAreasTitle: 'Most Affected Areas',
      affectedAreasSubtitle: 'Click an area from the filtered dataset to focus the map',
      affectedAreasEmpty: 'No affected area data matches the current filters.',
      totalIssuesLabel: 'Total',
      openLabel: 'Open',
      resolvedLabel: 'Resolved',
      criticalHighLabel: 'High/Critical',
      listHeading: 'Synchronized Report List',
      noMatches: 'No persisted road reports match the selected filters.',
      selectedReportHeading: 'Selected Report Details',
      selectPinHint: 'Select any marker on the map or a report card in the list to inspect coordinates and status.',
      coordsLabel: 'Stored Coordinates',
      severityLabel: 'Severity & Priority',
      unclassifiedBadge: 'Awaiting Triage',
      evidenceCountLabel: 'Evidence Files',
      viewTrackingBtn: 'Track Status & History',
      openMonitoringBtn: 'Open Waterlogging & Hazards',
      unmappedTitle: 'Reports Without Valid Map Coordinates',
      unmappedHint:
        'Reports whose coordinates fall outside Bangladesh or are invalid are listed separately rather than fabricating map pins:',
      outsideBoundsLabel: 'Outside Bangladesh bounds',
      invalidCoordsLabel: 'Invalid coordinates',
    },
    monitoringAlerts: {
      pageTitle: 'Waterlogging, Hazard Monitoring & Alerts',
      pageSubtitle:
        'Database-backed monitoring of waterlogging-prone zones, hazard-prone corridors, and deduplicated stakeholder alerts.',
      tabs: {
        waterlogging: 'Waterlogging Monitor',
        hazards: 'Hazard Monitor',
        alerts: 'Alert Center',
      },
      thresholdLevels: {
        normal: 'Normal / Watch',
        elevated: 'Elevated Warning',
        critical: 'Critical Alert',
      },
      waterlogging: {
        heading: 'Waterlogging & Drainage Monitoring',
        subtitle:
          'Combines persisted waterlogging reports with water depth IoT sensor nodes and incoming readings.',
        thresholdTitle: 'Waterlogging Alert Thresholds',
        thresholdNormal: '< 15 cm · Normal Watch',
        thresholdElevated: '15–29.9 cm · Elevated Warning',
        thresholdCritical: '≥ 30 cm · Critical Flooding',
        reportsHeading: 'Persisted Waterlogging Reports',
        noReports: 'No waterlogging reports submitted yet.',
        sensorsHeading: 'Water Depth Sensors',
        noSensors: 'No water depth sensors registered yet. Register or seed sensors on IoT & AI Analysis.',
        readingsHeading: 'Recent Water Depth Readings',
        noReadings: 'No water depth telemetry readings ingested yet.',
        simulatedBanner: 'Transparency: Readings tagged "SIMULATED" come from simulated telemetry feeds, not live physical hardware or weather feeds.',
        refreshBtn: 'Refresh',
      },
      hazards: {
        heading: 'Accident-Prone & Road Hazard Monitoring',
        subtitle:
          'Track hazard, pothole, streetlight, and high/critical risk corridors alongside vibration, traffic, and visibility sensors.',
        filterCategoryLabel: 'Category Filter',
        filterSeverityLabel: 'Severity Filter',
        allOption: 'All Hazard-Relevant Categories',
        inferredNotice:
          'Data integrity: No fabricated official accident statistics are used. "Inferred" entries reflect submitted report categories, sensor thresholds, or severity scoring.',
        reportsHeading: 'Hazard-Relevant Persisted Reports',
        noReports: 'No hazard reports match the selected filters.',
        sensorsHeading: 'Road Vibration, Traffic Density & Visibility Sensors',
        noSensors: 'No road hazard sensors registered yet.',
        originReportedBadge: 'Reported Hazard Category',
        originInferredBadge: 'Inferred from Report / Severity',
        thresholdsTitle: 'Sensor Thresholds: Vibration ≥ 7 mm/s | Traffic ≥ 50 veh/min | Visibility ≤ 300 m',
      },
      alerts: {
        bellLabel: 'System Alerts & Notifications',
        drawerTitle: 'Priority Alert Center',
        drawerSubtitle: 'Automated alerts for new reports, high-priority triage, and sensor threshold triggers.',
        unreadSuffix: 'unread',
        emptyTitle: 'No Alerts Yet',
        emptyBody: 'Alerts appear automatically when new reports, high/critical severity assessments, or threshold triggers occur.',
        nonRecipientNote:
          'Operational alerts are routed to Municipal Authority, Traffic & Safety Authority, and Administrator accounts.',
        markReadBtn: 'Mark Read',
        markUnreadBtn: 'Mark Unread',
        markAllReadBtn: 'Mark All Read',
        viewOnMapBtn: 'View on Smart Map',
        openAlertsCenterBtn: 'Open Alert Center',
        evaluateTitle: 'Sync / Evaluate Alerts for Existing Report',
        selectReportLabel: 'Select Persisted Report',
        evaluateBtn: 'Run Alert Check',
        evaluatingBtn: 'Evaluating...',
        evaluateSuccess: 'Applicable alerts created.',
        evaluateNoNew: 'All applicable alerts already exist for this report (duplicate prevention active).',
        filterAll: 'All Alerts',
        filterUnread: 'Unread Only',
        simulatedTag: 'SIMULATED TELEMETRY',
        alertTypes: {
          new_issue: 'New Issue',
          high_priority: 'High Priority',
          waterlogging_warning: 'Waterlogging Warning',
          hazard_zone: 'Hazard Zone',
        },
        workflowEvents: {
          assignment_created: 'Task Assigned',
          maintenance_progress: 'Field Progress',
          completion_requested: 'Completion Requested',
          report_resolved: 'Resolution Verified',
          rework_requested: 'Rework Requested',
          authority_status_update: 'Authority Update',
        },
      },
    },
    authorityReview: {
      pageTitle: 'Authority Review, Dispatch & Verification',
      pageSubtitle:
        'Inspect submitted road issues, review AI severity & evidence, assign registered Maintenance Teams, and verify completed repairs.',
      metrics: {
        totalReports: 'Total Reports',
        awaitingAssignment: 'Awaiting Assignment',
        inMaintenance: 'In Maintenance',
        awaitingVerification: 'Pending Verification',
        resolvedTotal: 'Resolved',
      },
      filters: {
        statusLabel: 'Status',
        categoryLabel: 'Category',
        searchPlaceholder: 'Search Report ID, title, or area...',
        allOption: 'All',
        resetBtn: 'Reset Filters',
      },
      readOnlyBanner:
        'Traffic & Safety Inspection Mode: You can inspect reports, AI assessments, evidence, and history. Editing report details, dispatching teams, and approving resolutions are reserved for Municipal Authority and Administrator.',
      privacyBanner:
        'Privacy Guard: Reporter email and phone contact fields are omitted from operational review views.',
      queueHeading: 'Submitted Reports Review Queue',
      emptyList: 'No persisted reports match the selected filters.',
      selectPrompt: 'Select a report from the queue to inspect evidence, update details, assign maintenance, or verify resolution.',
      openMapBtn: 'View on Smart Map',
      verificationRequiredBadge: 'Needs Resolution Verification',
      reportSummaryHeading: 'Report Details Summary',
      submittedByLabel: 'Submitted By',
      aiSectionHeading: 'AI Severity & Priority Analysis',
      noAiYet: 'No AI analysis record has been generated for this report yet.',
      evidenceHeading: 'Supporting Evidence',
      noEvidence: 'No supporting evidence files attached.',
      editSectionHeading: 'Update Report Details',
      titleLabel: 'Problem Title',
      categoryLabel: 'Category',
      areaLabel: 'Area / City',
      addressLabel: 'Address / Corridor',
      descriptionLabel: 'Detailed Description',
      editRemarksLabel: 'Update Audit Remarks',
      editRemarksPlaceholder: 'e.g., Clarified exact intersection corridor after authority inspection',
      saveDetailsBtn: 'Save Report Details',
      savingDetailsBtn: 'Saving...',
      detailsSavedMsg: 'Report details updated and logged to report history.',
      statusSectionHeading: 'Update Review Status',
      newStatusLabel: 'Target Status',
      statusRemarksLabel: 'Transition Remarks',
      statusRemarksPlaceholder: 'e.g., Initial review completed; ready for dispatch',
      saveStatusBtn: 'Update Status',
      savingStatusBtn: 'Updating...',
      statusSavedMsg: 'Report status transition recorded in history.',
      assignSectionHeading: 'Assign Maintenance Team',
      assigneeLabel: 'Select Registered Active Maintenance Team',
      noActiveTeams: 'No active Maintenance Team accounts available. Provision one in Access & Audit Log.',
      dueDateLabel: 'Target Due Date',
      assignRemarksLabel: 'Dispatch Instructions (Optional)',
      assignRemarksPlaceholder: 'e.g., Prioritize asphalt patching and drain grate clearing',
      assignBtn: 'Assign Maintenance Team',
      assigningBtn: 'Assigning...',
      assignedMsg: 'Maintenance team assigned and alerted.',
      activeAssignmentNotice:
        'This report already has an active or verification-pending maintenance assignment.',
      verifySectionHeading: 'Verify Completed Maintenance & Resolve',
      verifyPrompt:
        'The Maintenance Team submitted a completion request. Review field progress and evidence before marking resolved or returning for rework.',
      verifyRemarksLabel: 'Verification Remarks',
      verifyRemarksPlaceholder: 'e.g., Post-repair evidence confirmed; road surface restored',
      approveResolvedBtn: 'Verify & Mark Resolved',
      returnWorkBtn: 'Return to In Progress',
      verifyingBtn: 'Processing...',
      approvedMsg: 'Report verified and officially marked Resolved.',
      returnedMsg: 'Report returned to Maintenance Team for additional work.',
      assignmentsHistoryHeading: 'Maintenance Assignments & Field Updates',
      noAssignmentsYet: 'No maintenance assignments have been dispatched for this report yet.',
      historyHeading: 'Report Status History',
      errors: {
        COMPLETION_VERIFICATION_REQUIRED:
          'A report cannot be marked resolved until a Maintenance Team submits completion and authority verifies it.',
        ACTIVE_ASSIGNMENT_EXISTS: 'An active maintenance assignment already exists for this report.',
        AWAITING_RESOLUTION_VERIFICATION: 'This report has a completion request awaiting verification.',
        NO_CHANGES_DETECTED: 'Modify at least one report field before saving an update.',
        DEFAULT: 'Unable to complete action. Check inputs and try again.',
      },
    },
    maintenanceQueue: {
      pageTitle: 'Maintenance Field Queue & Progress Updates',
      pageSubtitle:
        'Review assigned tasks, log field inspection and repair progress, attach repair evidence, and submit completion requests.',
      metrics: {
        totalAssigned: 'Total Tasks',
        pendingAccept: 'Pending / Inspection',
        inProgress: 'In Progress',
        awaitingVerification: 'Pending Verification',
      },
      filterStatusLabel: 'Filter by Assignment Status',
      allAssignmentsOption: 'All Assignments',
      assignmentStatuses: {
        pending: 'Pending',
        accepted: 'Inspected / Accepted',
        in_progress: 'In Progress',
        completed: 'Completion Requested',
      },
      updateTypes: {
        inspection: 'Field Inspection (Accept Task)',
        progress: 'Repair Progress Update',
        resolution: 'Submit Completion Request',
      },
      authorityOversightBanner:
        'Authority Oversight View: Viewing all maintenance assignments across teams. Field progress and completion requests are submitted exclusively by the assigned Maintenance Team.',
      emptyQueue: 'No maintenance assignments found in this queue.',
      selectPrompt: 'Select an assigned task from the list to inspect details and log field updates.',
      assignedByLabel: 'Assigned By',
      assignedToLabel: 'Assigned Team',
      dueDateLabel: 'Due Date',
      locationLabel: 'Location & Coordinates',
      openMapBtn: 'View on Smart Map',
      severityLabel: 'AI Severity & Priority',
      unclassifiedBadge: 'Awaiting Triage',
      evidenceHeading: 'Supporting Evidence',
      addFieldEvidenceLabel: 'Attach Field Evidence Photo / PDF (Before or After Repair)',
      uploadEvidenceBtn: 'Upload Field Evidence',
      uploadingEvidenceBtn: 'Uploading...',
      evidenceSavedMsg: 'Field evidence attached successfully.',
      submitUpdateHeading: 'Record Field Progress or Completion Request',
      updateTypeLabel: 'Update Type',
      remarksLabel: 'Field Inspection / Work Remarks',
      remarksPlaceholder: 'e.g., Inspected sub-base, drained standing water, and compacted aggregate',
      submitUpdateBtn: 'Save Field Update',
      submitCompletionBtn: 'Submit Completion Request',
      submittingBtn: 'Submitting...',
      updateSavedMsg: 'Field update recorded and authority notified.',
      completionRequestedBanner:
        'Completion request submitted. Municipal Authority verification is required before the report transitions to Resolved.',
      resolvedClosedBanner: 'This assignment has been verified and officially marked Resolved.',
      updatesTimelineHeading: 'Chronological Field Updates',
      noUpdatesYet: 'No field updates logged for this assignment yet.',
      reportHistoryHeading: 'Report Status Timeline',
      errors: {
        ASSIGNMENT_ACCESS_DENIED: 'You can only update maintenance assignments assigned to your own account.',
        ASSIGNMENT_ALREADY_COMPLETED: 'A completion request has already been submitted and is awaiting verification.',
        DEFAULT: 'Failed to submit maintenance update.',
      },
    },
    analyticsPage: {
      pageTitle: 'Operational Analytics & Maintenance Planning',
      pageSubtitle:
        'Real-time database aggregations across persisted road reports, AI severity & priority distributions, affected areas, waterlogging/hazard telemetry, and team performance.',
      filters: {
        dateFromLabel: 'Date From',
        dateToLabel: 'Date To',
        categoryLabel: 'Category',
        statusLabel: 'Status',
        areaLabel: 'Area / Corridor',
        granularityLabel: 'Trend Granularity',
        allOption: 'All',
        resetBtn: 'Reset Filters',
      },
      granularities: {
        daily: 'Daily',
        weekly: 'Weekly',
        monthly: 'Monthly',
      },
      kpis: {
        totalReports: 'Total Reports',
        openQueue: 'Open / Under Review',
        assignedActive: 'Assigned & In Progress',
        resolvedReports: 'Verified Resolved',
        resolutionRate: 'Resolution Rate',
        avgPriority: 'Avg Priority Score',
      },
      categoryBreakdownTitle: 'Road Problem Categories',
      severityBreakdownTitle: 'Severity Breakdown (AI)',
      priorityBreakdownTitle: 'Priority Breakdown (AI)',
      waterloggingHazardTitle: 'Waterlogging & Hazard Summary',
      waterloggingReportsLabel: 'Waterlogging Reports',
      hazardReportsLabel: 'Hazard Reports',
      highCriticalLabel: 'High / Critical AI Triaged',
      waterReadingsLabel: 'Water Depth Readings (≥15 cm Alert)',
      hazardReadingsLabel: 'Vibration / Traffic / Visibility Readings',
      simulatedDisclosure:
        'Transparency: Sensor metrics include clearly tagged simulated telemetry readings where simulated nodes are active.',
      workloadTitle: 'Maintenance Team Workload & Completion Performance',
      noMaintenanceTeams: 'No Maintenance Team accounts are registered yet.',
      workloadHeaders: {
        teamMember: 'Team Member',
        status: 'Status',
        pending: 'Pending',
        inProgress: 'In Progress',
        awaitingVerify: 'Awaiting Verify',
        resolved: 'Verified Resolved',
        total: 'Total Tasks',
      },
      trendsTitle: 'Reports Received vs Reports Resolved',
      trendsSubtitle: 'Submitted reports compared against verified resolved dates by selected granularity',
      submittedLegend: 'Reports Received',
      resolvedLegend: 'Reports Resolved',
      emptyData: 'No persisted reports match the selected analytics filters.',
      resolvedSuffix: 'resolved',
      unclassifiedLabel: 'Unclassified (Pending Triage)',
      charts: {
        statusChartTitle: 'Current Report Status Distribution',
        statusChartSubtitle: 'Proportion across submitted, review, active field work, resolved, and rejected',
        areaChartTitle: 'Most Affected Areas',
        areaChartSubtitle: 'Top road corridors ranked by matched report volume',
        categoryChartSubtitle: 'Total submitted vs resolved count per category',
        severityChartSubtitle: 'Distribution across AI-triaged severity levels and unclassified reports',
        priorityChartSubtitle: 'Operational urgency spread from P1 Urgent to P4 Low',
        maintenanceChartTitle: 'Maintenance Performance Comparison',
        maintenanceChartSubtitle: 'Assigned workload vs completion requests and verified resolutions',
        iotChartTitle: 'IoT Sensor Network & Reading Summary',
        iotChartSubtitle: 'Registered sensor health, telemetry origins, and threshold alert volume',
        iotVolumeTrendTitle: 'Daily Sensor Readings & Elevated Alert Trend',
        loading: 'Loading real database chart data...',
        error: 'Unable to load chart metrics.',
        retry: 'Retry',
        empty: 'Not enough persisted data to plot this chart.',
        totalLabel: 'Total',
        resolvedLabel: 'Resolved',
        assignedLabel: 'Assigned',
        completedLabel: 'Completed',
        verifiedLabel: 'Verified Resolved',
        onlineLabel: 'Online',
        intermittentLabel: 'Intermittent',
        offlineLabel: 'Offline',
        readingsLabel: 'Total Readings',
        elevatedLabel: 'Elevated Alerts',
        simulatedSensorsLabel: 'Simulated Sensors',
        realSensorsLabel: 'Physical/API Sensors',
        noTelemetry: 'No IoT sensors or readings recorded yet.',
        rateLabel: 'Resolution Rate',
      },
    },
    footer: {
      academicNote: 'PothSheba — Smart Road Assistance & Municipal Hazard Monitoring Platform',
      versionNote: 'Bangla / English Bilingual System',
    },
  },
};

export function pickText(text: BilingualText, lang: 'bn' | 'en'): string {
  return text[lang];
}
