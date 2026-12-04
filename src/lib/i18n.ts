import type {CropCode, Lang, LinkedRelation, ModuleKey} from '../types/mandi';

interface Dictionary {
  appName: string;
  appSubtitle: string;
  crops: Record<CropCode, string>;
  nav: Record<ModuleKey, string>;
  more: string;
  firms: string;
  switchFirm: string;
  addFirm: string;
  editFirm: string;
  firmName: string;
  firmAddress: string;
  firmMobile: string;
  firmLicense: string;
  firmLogo: string;
  uploadLogo: string;
  save: string;
  cancel: string;
  saving: string;
  saved: string;
  seasonYear: string;
  defaultInterest: string;
  udhaarAllocationMode: string;
  interestFirst: string;
  principalFirst: string;
  udhaarFreeDays: string;
  showPhotoOnSlipsLabel: string;
  showPhotoOnSlipsDesc: string;
  cropCommissionTitle: string;
  commissionPerQuintal: string;
  bagWeightKgLabel: string;
  bagWeightPlaceholder: string;
  bagWeightHint: string;
  active: string;
  inactive: string;
  dashboardOverview: string;
  todayDate: string;
  emptyCardSubtitle: string;
  kpi: {
    aamad: string;
    boli: string;
    payment: string;
    udhaar: string;
    lifting: string;
    roker: string;
  };
  moduleEmptyTitle: string;
  moduleEmptyDesc: string;
  firmsDirectory: string;
  searchFirmsPlaceholder: string;
  noFirmsFound: string;
  createdDate: string;
  actions: string;
  installApp: string;
  installIos: string;
  iosGuideTitle: string;
  iosGuideStep1: string;
  iosGuideStep2: string;
  close: string;
  offlineBanner: string;
  backupTitle: string;
  exportBackup: string;
  importBackup: string;
  backupImported: string;
  kisan: {
    title: string;
    add: string;
    edit: string;
    code: string;
    name: string;
    fatherName: string;
    village: string;
    mobile: string;
    aadhaarNo: string;
    aadhaarInvalidErr: string;
    aadhaarPartialNoteHint: string;
    aadhaarClearNoteBtn: string;
    aadhaarLabelShort: string;
    bankAccount: string;
    ifsc: string;
    bankName: string;
    branch: string;
    bankCity: string;
    ifscLookingUp: string;
    ifscInvalidFormat: string;
    ifscNotFound: string;
    ifscOfflineManual: string;
    ifscAutoFilledHint: string;
    interestMonthly: string;
    creditLimit: string;
    openingBalance: string;
    status: string;
    activate: string;
    deactivate: string;
    deleteLabel: string;
    searchPlaceholder: string;
    all: string;
    activeOnly: string;
    inactiveOnly: string;
    emptyTitle: string;
    emptyDesc: string;
    countLabel: string;
    linkedParties: string;
    addLinkedParty: string;
    editLinkedParty: string;
    unlinkParty: string;
    unlinkConfirmTitle: string;
    unlinkConfirmHasRecords: string;
    unlinkConfirmPlain: string;
    confirmUnlinkBtn: string;
    relation: string;
    remarks: string;
    noLinkedParties: string;
    mainKisanLabel: string;
    relations: Record<LinkedRelation | 'self', string>;
    photoLabel: string;
    takePhoto: string;
    uploadPhoto: string;
    captureBtn: string;
    retakeBtn: string;
    replacePhoto: string;
    removePhoto: string;
    cameraStarting: string;
    cameraPermissionDenied: string;
    cameraUnavailableFallback: string;
    fallbackCameraBtn: string;
    invalidImageErr: string;
    enlargeTitle: string;
    photoHelpText: string;
  };
  aamad: {
    title: string;
    add: string;
    edit: string;
    slipNo: string;
    date: string;
    kisan: string;
    searchKisan: string;
    crop: string;
    bags: string;
    oldBags: string;
    newBags: string;
    totalBags: string;
    oldShort: string;
    newShort: string;
    weightQtl: string;
    autoWeightHint: string;
    manualWeightHint: string;
    moisturePct: string;
    vehicleNo: string;
    qualityNote: string;
    status: string;
    pending: string;
    sold: string;
    overSold: string;
    deleteBlockedHasBoli: string;
    todayBags: string;
    todayWeight: string;
    fromDate: string;
    toDate: string;
    allCrops: string;
    allKisans: string;
    allStatus: string;
    clearFilters: string;
    emptyTitle: string;
    emptyDesc: string;
    noKisansWarning: string;
    linkedParties: string;
    soldQtyTotal: string;
    ghataWadha: string;
    excessLabel: string;
    shortageLabel: string;
  };
  bardana: {
    title: string;
    add: string;
    edit: string;
    date: string;
    kisan: string;
    type: string;
    issue: string;
    return: string;
    bagType: string;
    bagTypeOld: string;
    bagTypeNew: string;
    allBagTypes: string;
    bags: string;
    remarks: string;
    balance: string;
    oldBalance: string;
    newBalance: string;
    totalIssued: string;
    totalReturned: string;
    netBalance: string;
    kisanBalances: string;
    ledgerEntries: string;
    allTypes: string;
    emptyTitle: string;
    emptyDesc: string;
  };
  labour: {
    title: string;
    todayCost: string;
    totalWork: string;
    totalPaid: string;
    netBalance: string;
    tabLedger: string;
    tabWork: string;
    tabPayment: string;
    tabMaster: string;
    addGroup: string;
    editGroup: string;
    groupName: string;
    groupMobile: string;
    groupsTitle: string;
    ratesTitle: string;
    saveRates: string;
    ratesSaved: string;
    workTypes: {
      bharai: string;
      tulai: string;
      safai: string;
      palledari: string;
    };
    unitBag: string;
    unitQtl: string;
    perBag: string;
    perQtl: string;
    rateLabel: string;
    unitLabel: string;
    addWork: string;
    editWork: string;
    date: string;
    group: string;
    workType: string;
    crop: string;
    aamadSlip: string;
    noSlip: string;
    quantity: string;
    rate: string;
    amount: string;
    addPayment: string;
    editPayment: string;
    mode: string;
    cash: string;
    upi: string;
    remarks: string;
    allGroups: string;
    fromDate: string;
    toDate: string;
    clearFilters: string;
    groupLedgerTitle: string;
    emptyGroups: string;
    emptyWork: string;
    emptyPayments: string;
    needGroupWarning: string;
    balanceDue: string;
  };
  boli: {
    title: string;
    tabBoli: string;
    tabJform: string;
    tabBuyers: string;
    todayQtl: string;
    todayAmount: string;
    todayCommission: string;
    addBoli: string;
    editBoli: string;
    addBuyer: string;
    editBuyer: string;
    buyerName: string;
    buyerType: string;
    govtAgency: string;
    privateBuyer: string;
    buyerMobile: string;
    date: string;
    aamadSlip: string;
    searchSlip: string;
    remaining: string;
    buyer: string;
    crop: string;
    kisan: string;
    ratePerQtl: string;
    weightQtl: string;
    bags: string;
    totalAmount: string;
    commission: string;
    netForKisan: string;
    fromDate: string;
    toDate: string;
    allCrops: string;
    allBuyers: string;
    allKisans: string;
    clearFilters: string;
    jformNo: string;
    editJform: string;
    amount: string;
    remarks: string;
    needSlipWarning: string;
    needBuyerWarning: string;
    emptyBoli: string;
    emptyJforms: string;
    emptyBuyers: string;
    buyerInUseError: string;
    buyerInUseBadge: string;
    allBuyerTypes: string;
    partlySold: string;
    party: string;
    purchaseRows: string;
    addPurchaseRow: string;
    removeRow: string;
    weighedQtl: string;
    totalPurchasedQtl: string;
    excessQtlWarningTitle: string;
    excessQtlWarningDesc: string;
    confirmExcessSave: string;
    exceedsAamadBagsErr: string;
    boliDateBeforeAamadErr: string;
  };
  payment: {
    title: string;
    add: string;
    edit: string;
    tabPending: string;
    tabHistory: string;
    totalPendingCard: string;
    todayPaymentsCard: string;
    date: string;
    kisan: string;
    boli: string;
    searchBoli: string;
    jformNo: string;
    netForKisan: string;
    alreadyPaid: string;
    balance: string;
    mode: string;
    modes: {
      portal: string;
      bank_transfer: string;
      cash: string;
      upi: string;
      cheque: string;
    };
    amount: string;
    referenceNo: string;
    remarks: string;
    status: string;
    unpaid: string;
    partlyPaid: string;
    paid: string;
    allStatus: string;
    allAgencies: string;
    kisanWisePending: string;
    jformWisePending: string;
    payNow: string;
    emptyPending: string;
    emptyHistory: string;
    noBoliWarning: string;
    payeeParty: string;
    bankDetails: string;
    mainKisanRollup: string;
  };
  udhaar: {
    title: string;
    tabDueList: string;
    tabLedger: string;
    tabUdhaar: string;
    tabWapsi: string;
    totalUdhaarCard: string;
    totalWapsiCard: string;
    totalInterestCard: string;
    totalDueCard: string;
    addUdhaar: string;
    editUdhaar: string;
    addWapsi: string;
    editWapsi: string;
    date: string;
    kisan: string;
    searchKisan: string;
    type: string;
    types: {
      cash: string;
      upi: string;
      bank: string;
      khad: string;
      beej: string;
      dawai: string;
      other: string;
    };
    itemName: string;
    itemQty: string;
    amount: string;
    interestRate: string;
    remarks: string;
    creditLimitWarning: string;
    receiptNo: string;
    mode: string;
    modes: {
      cash: string;
      upi: string;
      bank: string;
      cheque: string;
      fasal_adjust: string;
    };
    upiRef: string;
    asOnDate: string;
    minDue: string;
    principalDue: string;
    interestDue: string;
    totalDue: string;
    runningPrincipal: string;
    openingBalance: string;
    ledgerTitle: string;
    breakdownTitle: string;
    from: string;
    to: string;
    principal: string;
    months: string;
    days: string;
    interest: string;
    viewLedger: string;
    emptyDueList: string;
    emptyUdhaar: string;
    emptyWapsi: string;
    emptySegments: string;
    partyBreakdownTitle: string;
    partyCol: string;
    relationCol: string;
    jformNoCol: string;
    qtlCol: string;
    amountCol: string;
    paidCol: string;
    balanceCol: string;
    cropSaleSummaryTitle: string;
    grossCropNetLabel: string;
    aamadLabourLine: string;
    alreadyPaidLine: string;
    netPayableAfterLabour: string;
  };
  lifting: {
    title: string;
    addLifting: string;
    editLifting: string;
    tabPending: string;
    tabHistory: string;
    tabTransporters: string;
    totalPendingCard: string;
    todayLiftingCard: string;
    todayTrucks: string;
    todayBags: string;
    todayQtl: string;
    date: string;
    boli: string;
    searchBoli: string;
    jformNo: string;
    agency: string;
    crop: string;
    kisan: string;
    soldQty: string;
    alreadyLifted: string;
    balance: string;
    truckNo: string;
    driverName: string;
    driverMobile: string;
    bags: string;
    weightQtl: string;
    destination: string;
    gatePassNo: string;
    shortageQtl: string;
    remarks: string;
    transportSection: string;
    transporter: string;
    selectTransporter: string;
    transporterName: string;
    transportAmount: string;
    paidBy: string;
    paidByFirm: string;
    paidByBuyer: string;
    paymentStatus: string;
    transportUnpaid: string;
    transportPaid: string;
    status: string;
    notLifted: string;
    partlyLifted: string;
    lifted: string;
    allStatus: string;
    allAgencies: string;
    allCrops: string;
    fromDate: string;
    toDate: string;
    clearFilters: string;
    agencyWisePending: string;
    boliWisePending: string;
    liftNow: string;
    addTransporter: string;
    editTransporter: string;
    transporterMobile: string;
    emptyPending: string;
    emptyHistory: string;
    emptyTransporters: string;
    noBoliWarning: string;
    exceedWarning: string;
  };
  hisaab: {
    title: string;
    tabCalculator: string;
    tabList: string;
    newHisaab: string;
    hisaabNo: string;
    kisan: string;
    searchKisan: string;
    season: string;
    cropFilter: string;
    allCrops: string;
    settlementDate: string;
    remarks: string;
    status: string;
    draft: string;
    final: string;
    allStatus: string;
    allSeasons: string;
    allKisans: string;
    clearFilters: string;
    boliRowsTitle: string;
    noBoliRows: string;
    jformNo: string;
    date: string;
    crop: string;
    agency: string;
    qtl: string;
    rate: string;
    grossAmount: string;
    commission: string;
    netAmount: string;
    paidAmount: string;
    calcTitle: string;
    lineGrossSale: string;
    lineMinusCommission: string;
    lineNetAfterCommission: string;
    lineLabourDeduction: string;
    lineOtherDeductions: string;
    addDeduction: string;
    deductionLabel: string;
    deductionAmount: string;
    deductionPlaceholder: string;
    lineMinusPayments: string;
    lineAvailable: string;
    lineUdhaarPrincipal: string;
    lineUdhaarInterest: string;
    lineUdhaarTotalDue: string;
    lineAdjusted: string;
    lineRemainingPayable: string;
    lineRemainingUdhaarDue: string;
    interestBreakdownTitle: string;
    saveDraft: string;
    finalizeBtn: string;
    reopenBtn: string;
    payNowBtn: string;
    printBtn: string;
    lockedNotice: string;
    wapsiCreatedNote: string;
    totalPayableCard: string;
    totalAdjustedCard: string;
    totalDueCard: string;
    emptyList: string;
    printTitle: string;
    kisanDetails: string;
    fatherName: string;
    village: string;
    mobile: string;
    arhtiyaSign: string;
    kisanSign: string;
    needKisanWarning: string;
    partyBreakdownTitle: string;
    partyCol: string;
    relationCol: string;
    balanceCol: string;
  };
  roker: {
    title: string;
    accountsTitle: string;
    accountName: string;
    accountType: string;
    cashAccount: string;
    bankUpiAccount: string;
    accountOpeningBalance: string;
    addAccount: string;
    editAccount: string;
    tabCashBook: string;
    tabExpenseSummary: string;
    addVoucher: string;
    editVoucher: string;
    voucherNo: string;
    date: string;
    fromDate: string;
    toDate: string;
    viewModeDay: string;
    viewModeRange: string;
    allAccounts: string;
    account: string;
    type: string;
    receipt: string;
    payment: string;
    partyName: string;
    head: string;
    customHead: string;
    customHeadPlaceholder: string;
    heads: {
      expense: string;
      rent: string;
      salary: string;
      chai_pani: string;
      other: string;
    };
    amount: string;
    narration: string;
    openingBalanceCard: string;
    receiptsCard: string;
    paymentsCard: string;
    closingBalanceCard: string;
    runningBalance: string;
    source: string;
    manualVoucherSource: string;
    sources: {
      kisan_payment: string;
      labour_payment: string;
      wapsi: string;
      udhaar: string;
      transport: string;
    };
    dayCloseTitle: string;
    expectedCash: string;
    physicalCash: string;
    difference: string;
    lockDayBtn: string;
    reopenDayBtn: string;
    dayLockedBadge: string;
    dayLockedWarning: string;
    dayCloseRemarks: string;
    expenseSummaryTitle: string;
    voucherHeadsTitle: string;
    allOutflowsTitle: string;
    entriesCount: string;
    sharePct: string;
    totalExpense: string;
    printDayBook: string;
    printTitle: string;
    emptyEntries: string;
    emptyExpenses: string;
    openModuleLink: string;
  };
  dashboard: {
    todayHeading: string;
    todayAamad: string;
    todayBoli: string;
    todayCommission: string;
    todayPaymentsDone: string;
    paymentPending: string;
    todayUdhaarGiven: string;
    todayWapsiReceived: string;
    interestDue: string;
    liftingPending: string;
    cashBankBalance: string;
    cashLabel: string;
    bankLabel: string;
    seasonTotalsTitle: string;
    seasonAamad: string;
    seasonBoliSale: string;
    seasonCommission: string;
    seasonPaymentsDone: string;
    seasonUdhaarTotalDue: string;
    seasonExpenses: string;
    chartTitle: string;
    chartAamad: string;
    chartBoli: string;
    quickActionsTitle: string;
    qaAamad: string;
    qaBoli: string;
    qaPayment: string;
    qaUdhaar: string;
    qaWapsi: string;
    bags: string;
    qtl: string;
    balanceBags: string;
  };
  reports: {
    title: string;
    selectReport: string;
    fromDate: string;
    toDate: string;
    season: string;
    crop: string;
    kisan: string;
    agency: string;
    allCrops: string;
    allKisans: string;
    allAgencies: string;
    clearFilters: string;
    exportExcel: string;
    printA4: string;
    totalsRow: string;
    noRows: string;
    filtersApplied: string;
    reportNames: {
      daily_aamad_kharid: string;
      crop_summary: string;
      kisan_ledger: string;
      udhaar_due_long_pending: string;
      agency_boli_lifting: string;
      bardana_stock: string;
      labour_hisaab: string;
      jform_payment_pending: string;
      commission_summary: string;
      interest_report: string;
      season_summary: string;
    };
    col: {
      date: string;
      slips: string;
      bags: string;
      oldBags: string;
      newBags: string;
      totalBags: string;
      qtl: string;
      boliCount: string;
      kharidQtl: string;
      grossAmount: string;
      commission: string;
      netForKisan: string;
      crop: string;
      soldQtl: string;
      unsoldQtl: string;
      avgRate: string;
      liftedQtl: string;
      liftedBags: string;
      pendingQtl: string;
      pendingBags: string;
      code: string;
      kisan: string;
      village: string;
      mobile: string;
      aadhaar: string;
      totalUdhaar: string;
      totalWapsi: string;
      principalDue: string;
      interestDue: string;
      totalDue: string;
      lastWapsiDate: string;
      daysSinceWapsi: string;
      agency: string;
      agencyType: string;
      issuedBags: string;
      returnedBags: string;
      balanceBags: string;
      oldBalance: string;
      newBalance: string;
      labourGroup: string;
      workCount: string;
      totalWork: string;
      totalPaid: string;
      balanceDue: string;
      jformNo: string;
      rate: string;
      paidAmount: string;
      pendingAmount: string;
      status: string;
      commRate: string;
      interestAccrued: string;
      interestRecovered: string;
      month: string;
      particulars: string;
      countQty: string;
      amount: string;
      eventType: string;
      details: string;
      udhaarIn: string;
      wapsiOut: string;
      runningPrincipal: string;
      paidToInterest: string;
      paidToPrincipal: string;
      party: string;
      relation: string;
      saleAmount: string;
      balance: string;
    };
    partyBreakdownTitle: string;
    interestKisanTitle: string;
    interestMonthTitle: string;
    seasonMetrics: {
      grossSale: string;
      commissionEarned: string;
      udhaarGiven: string;
      udhaarRecovered: string;
      interestAccrued: string;
      interestRecovered: string;
      voucherExpenses: string;
      labourCost: string;
      transportFirmPaid: string;
      totalOperatingExpenses: string;
      estimatedProfit: string;
    };
  };
  pdfShare: {
    downloadPdf: string;
    shareWhatsApp: string;
    generatingPdf: string;
    templatesTitle: string;
    templatesSubtitle: string;
    placeholdersLabel: string;
    resetDefaults: string;
    docLabels: {
      aamad: string;
      boli: string;
      payment: string;
      wapsi: string;
      hisaab: string;
      ledger: string;
      report: string;
      reminder: string;
    };
    aamadSlipTitle: string;
    boliSlipTitle: string;
    jformSlipTitle: string;
    paymentSlipTitle: string;
    wapsiReceiptTitle: string;
    ledgerStatementTitle: string;
    generatedOn: string;
  };
  reminders: {
    title: string;
    subtitle: string;
    minDueLabel: string;
    asOnDateLabel: string;
    searchPlaceholder: string;
    totalKisansCard: string;
    totalPrincipalCard: string;
    totalInterestCard: string;
    totalDueCard: string;
    sendWhatsApp: string;
    downloadLedgerPdf: string;
    noMobileWarning: string;
    emptyTitle: string;
    emptyDesc: string;
    templatePreviewTitle: string;
    daysPending: string;
    lastWapsi: string;
  };
  seasonUi: {
    seasonLabel: string;
    activeBadge: string;
    closedBadge: string;
    closedBanner: string;
    switchToActive: string;
    readOnlyBlocked: string;
  };
  backupPage: {
    title: string;
    subtitle: string;
    tabBackup: string;
    tabSeasonClose: string;
    tabAndroidInstall: string;
    lastBackupLabel: string;
    neverBackedUp: string;
    daysAgo: string;
    staleBannerNoBackup: string;
    staleBannerOverdue: string;
    backupNowBtn: string;
    exportCardTitle: string;
    exportCardDesc: string;
    exportBtn: string;
    exportSuccess: string;
    importCardTitle: string;
    importCardDesc: string;
    chooseJsonFile: string;
    validatingFile: string;
    validationSuccess: string;
    validationFailed: string;
    firmsCountLabel: string;
    totalRecordsLabel: string;
    exportedAtLabel: string;
    importModeLabel: string;
    mergeTitle: string;
    mergeDesc: string;
    replaceTitle: string;
    replaceDesc: string;
    confirmImportBtn: string;
    importingBtn: string;
    importDoneSuccess: string;
    clearSelectedFile: string;
    includePhotosExportLabel: string;
    includePhotosImportLabel: string;
    photoStorageTitle: string;
    photoStorageCount: string;
    photosInBackupLabel: string;
    ownerOnlyBadge: string;
    ownerConfirmLabel: string;
    ownerRequiredMsg: string;
    seasonsListTitle: string;
    checklistTitle: string;
    checklistSubtitle: string;
    chkHisaab: string;
    chkHisaabDetail: string;
    chkPayments: string;
    chkPaymentsDetail: string;
    chkLifting: string;
    chkLiftingDetail: string;
    chkDayClose: string;
    chkDayCloseDetail: string;
    statusClear: string;
    statusWarn: string;
    warnProceedNote: string;
    closeDateLabel: string;
    nextSeasonLabel: string;
    nextStartDateLabel: string;
    carryForwardTitle: string;
    carryForwardEmpty: string;
    openingInterestCol: string;
    noInterestNote: string;
    closeSeasonBtn: string;
    closingBtn: string;
    seasonClosedSuccess: string;
    reopenSeasonBtn: string;
    reopeningBtn: string;
    seasonReopenedSuccess: string;
    androidTitle: string;
    androidSubtitle: string;
    alreadyInstalledBadge: string;
    installedDesc: string;
    installNowBtn: string;
    chromeManualTitle: string;
    chromeManualSteps: string[];
    iosManualTitle: string;
    iosManualSteps: string[];
    httpsGuideTitle: string;
    httpsGuideSteps: string[];
    manifestCheckTitle: string;
  };
  quickAamad: {
    title: string;
    subtitle: string;
    dateLabel: string;
    addRow: string;
    clearGrid: string;
    saveAll: string;
    savingAll: string;
    draftSavedBadge: string;
    kisanCol: string;
    cropCol: string;
    bagsCol: string;
    oldBagsCol: string;
    newBagsCol: string;
    totalBagsCol: string;
    weightCol: string;
    rateCol: string;
    amountCol: string;
    totalAmountLabel: string;
    autoTag: string;
    qualityCol: string;
    searchKisanPlaceholder: string;
    noMatchText: string;
    newKisanBtn: string;
    newKisanTitle: string;
    newKisanSave: string;
    totalRowsLabel: string;
    invalidRowsWarn: string;
    missingKisanErr: string;
    missingQtyErr: string;
    fixInvalidRowsErr: string;
    noValidRowsErr: string;
    savedBatchTitle: string;
    savedBatchSubtitle: string;
    printSlip: string;
    pdfSlip: string;
    whatsappSlip: string;
    printAllSlips: string;
    dismissResults: string;
    keyboardHint: string;
  };
  quickBoli: {
    title: string;
    subtitle: string;
    dateLabel: string;
    topBuyerLabel: string;
    selectBuyerPlaceholder: string;
    addRow: string;
    clearGrid: string;
    saveAll: string;
    savingAll: string;
    draftSavedBadge: string;
    kisanCol: string;
    slipCol: string;
    partyCol: string;
    buyerCol: string;
    oldBagsCol: string;
    newBagsCol: string;
    totalBagsCol: string;
    weightCol: string;
    rateCol: string;
    amountCol: string;
    commissionCol: string;
    totalAmountLabel: string;
    totalCommissionLabel: string;
    autoTag: string;
    searchKisanPlaceholder: string;
    noMatchText: string;
    noPendingSlipOpt: string;
    noPendingSlipErr: string;
    missingKisanErr: string;
    missingSlipErr: string;
    missingPartyErr: string;
    missingBuyerErr: string;
    missingQtyRateErr: string;
    exceedsRemainingErr: string;
    dateBeforeAamadErr: string;
    fixInvalidRowsErr: string;
    noValidRowsErr: string;
    noBuyersWarn: string;
    totalRowsLabel: string;
    invalidRowsWarn: string;
    savedBatchTitle: string;
    savedBatchSubtitle: string;
    printSlip: string;
    pdfSlip: string;
    whatsappSlip: string;
    printAllSlips: string;
    dismissResults: string;
    keyboardHint: string;
    pendingSlipsCount: string;
    noSlipsHint: string;
    remainingShort: string;
  };
  balanceBags: {
    title: string;
    subtitle: string;
    asOnDate: string;
    onlyBalancePositive: string;
    searchPlaceholder: string;
    backToList: string;
    fromDate: string;
    toDate: string;
    closingAsOn: string;
    exportExcel: string;
    printA4: string;
    checkBadge: string;
    checkMismatchWarn: string;
    totalsRow: string;
    emptyList: string;
    emptySlips: string;
    emptyAamadRange: string;
    emptyBoliRange: string;
    emptyLedger: string;
    col: {
      code: string;
      name: string;
      village: string;
      aadhaar: string;
      aamadBags: string;
      soldBags: string;
      balanceBags: string;
      balanceQtl: string;
      status: string;
      party: string;
      relation: string;
      bagsSold: string;
      qtl: string;
      amount: string;
      date: string;
      slipNo: string;
      crop: string;
      oldBags: string;
      newBags: string;
      totalBags: string;
      jformNo: string;
      agency: string;
      rate: string;
      particulars: string;
      plusAamad: string;
      minusBoli: string;
      balanceAfter: string;
    };
    sec: {
      partyWise: string;
      slipWise: string;
      aamadInRange: string;
      boliInRange: string;
      runningLedger: string;
      openingBalance: string;
      closingBalance: string;
      openingBefore: string;
    };
  };
  labourGroups: {
    title: string;
    subtitle: string;
    addBtn: string;
    addTitle: string;
    editTitle: string;
    groupName: string;
    ratePerBag: string;
    defaultFlag: string;
    setDefaultBtn: string;
    defaultBadge: string;
    empty: string;
    exampleHint: string;
  };
  cropSelector: {
    label: string;
    allCrops: string;
    lockedHint: string;
    debtCommonBadge: string;
    headingCropPrefix: string;
  };
}

export const TEXT: Record<Lang, Dictionary> = {
  pa: {
    appName: 'ਮੰਡੀ ਖਾਤਾ',
    appSubtitle: 'ਪੰਜਾਬ ਆੜ੍ਹਤੀਆ ਪ੍ਰਬੰਧਨ',
    crops: {
      kanak: 'ਕਣਕ',
      jhona: 'ਝੋਨਾ',
      makki: 'ਮੱਕੀ',
    },
    nav: {
      dashboard: 'ਡੈਸ਼ਬੋਰਡ',
      kisan: 'ਕਿਸਾਨ',
      aamad: 'ਆਮਦ',
      quick_aamad: 'ਤੇਜ਼ ਆਮਦ',
      bardana: 'ਬਾਰਦਾਨਾ',
      labour: 'ਮਜ਼ਦੂਰੀ',
      boli: 'ਬੋਲੀ',
      quick_boli: 'ਤੇਜ਼ ਬੋਲੀ',
      balance_bags: 'ਬਕਾਇਆ ਬੋਰੀਆਂ',
      jform: 'ਜੇ-ਫਾਰਮ',
      payment: 'ਭੁਗਤਾਨ',
      udhaar: 'ਉਧਾਰ',
      lifting: 'ਲਿਫਟਿੰਗ',
      hisaab: 'ਹਿਸਾਬ',
      roker: 'ਰੋਕੜ',
      reminders: 'ਉਧਾਰ ਯਾਦ-ਦਹਾਨੀ',
      reports: 'ਰਿਪੋਰਟਾਂ',
      backup: 'ਬੈਕਅੱਪ / ਸੀਜ਼ਨ',
      settings: 'ਫਰਮ ਸੈਟਿੰਗਾਂ',
    },
    more: 'ਹੋਰ',
    firms: 'ਫਰਮਾਂ',
    switchFirm: 'ਫਰਮ ਬਦਲੋ',
    addFirm: 'ਨਵੀਂ ਫਰਮ ਸ਼ਾਮਲ ਕਰੋ',
    editFirm: 'ਫਰਮ ਸੋਧੋ',
    firmName: 'ਫਰਮ ਦਾ ਨਾਮ',
    firmAddress: 'ਪਤਾ (ਮੰਡੀ / ਸ਼ਹਿਰ)',
    firmMobile: 'ਮੋਬਾਈਲ ਨੰਬਰ',
    firmLicense: 'ਮੰਡੀ ਲਾਇਸੈਂਸ ਨੰਬਰ',
    firmLogo: 'ਫਰਮ ਲੋਗੋ',
    uploadLogo: 'ਲੋਗੋ ਚੁਣੋ',
    save: 'ਸੰਭਾਲੋ',
    cancel: 'ਰੱਦ ਕਰੋ',
    saving: 'ਸੰਭਾਲਿਆ ਜਾ ਰਿਹਾ ਹੈ...',
    saved: 'ਸਫਲਤਾਪੂਰਵਕ ਸੰਭਾਲਿਆ ਗਿਆ',
    seasonYear: 'ਸੀਜ਼ਨ ਸਾਲ',
    defaultInterest: 'ਡਿਫਾਲਟ ਵਿਆਜ (% ਪ੍ਰਤੀ ਮਹੀਨਾ)',
    udhaarAllocationMode: 'ਵਾਪਸੀ ਕਟੌਤੀ ਤਰਤੀਬ',
    interestFirst: 'ਪਹਿਲਾਂ ਵਿਆਜ, ਫਿਰ ਮੂਲ (ਡਿਫਾਲਟ)',
    principalFirst: 'ਪਹਿਲਾਂ ਮੂਲ, ਫਿਰ ਵਿਆਜ',
    udhaarFreeDays: 'ਵਿਆਜ ਮੁਫ਼ਤ ਦਿਨ (Free Days)',
    showPhotoOnSlipsLabel: 'ਪਰਚੀਆਂ (A4) ਅਤੇ ਹਿਸਾਬ ਉੱਤੇ ਕਿਸਾਨ ਦੀ ਫੋਟੋ ਦਿਖਾਓ',
    showPhotoOnSlipsDesc: 'ਚਾਲੂ ਹੋਣ ਤੇ ਆਮਦ, ਬੋਲੀ, ਜੇ-ਫਾਰਮ, ਭੁਗਤਾਨ, ਵਾਪਸੀ, ਖਾਤਾ ਅਤੇ ਹਿਸਾਬ ਦੇ ਪ੍ਰਿੰਟ/PDF ਵਿੱਚ ਛੋਟੀ ਫੋਟੋ ਦਿਖੇਗੀ।',
    cropCommissionTitle: 'ਫਸਲ ਅਨੁਸਾਰ ਆੜ੍ਹਤ ਦਰ ਅਤੇ ਬੋਰੀ ਦਾ ਵਜ਼ਨ',
    commissionPerQuintal: 'ਕਮਿਸ਼ਨ (₹ / ਕੁਇੰਟਲ)',
    bagWeightKgLabel: 'ਬੋਰੀ ਵਜ਼ਨ (ਕਿਲੋ)',
    bagWeightPlaceholder: 'ਖਾਲੀ = ਹੱਥੀਂ',
    bagWeightHint: 'ਡਿਫਾਲਟ: ਝੋਨਾ 37.5 ਕਿਲੋ, ਕਣਕ 50 ਕਿਲੋ, ਮੱਕੀ ਖਾਲੀ (ਬਦਲ ਸਕਦੇ ਹੋ)। ਖਾਲੀ ਛੱਡਣ ਤੇ ਵਜ਼ਨ ਹੱਥੀਂ ਭਰਿਆ ਜਾਵੇਗਾ।',
    active: 'ਚਾਲੂ',
    inactive: 'ਬੰਦ',
    dashboardOverview: 'ਮੁੱਖ ਡੈਸ਼ਬੋਰਡ',
    todayDate: 'ਅੱਜ ਦੀ ਮਿਤੀ',
    emptyCardSubtitle: 'ਅਗਲੇ ਪੜਾਅ ਵਿੱਚ ਡੇਟਾ ਦਿਖੇਗਾ',
    kpi: {
      aamad: 'ਕੁੱਲ ਆਮਦ (ਕੁਇੰਟਲ)',
      boli: 'ਅੱਜ ਦੀ ਬੋਲੀ',
      payment: 'ਬਕਾਇਆ ਭੁਗਤਾਨ',
      udhaar: 'ਕੁੱਲ ਉਧਾਰ',
      lifting: 'ਲਿਫਟਿੰਗ ਬਕਾਇਆ',
      roker: 'ਰੋਕੜ ਬਕਾਇਆ',
    },
    moduleEmptyTitle: 'ਇਹ ਭਾਗ ਤਿਆਰ ਹੈ',
    moduleEmptyDesc: 'ਇਸ ਮਾਡਿਊਲ ਦੀਆਂ ਐਂਟਰੀਆਂ ਅਗਲੇ ਕਦਮ ਵਿੱਚ ਜੋੜੀਆਂ ਜਾਣਗੀਆਂ।',
    firmsDirectory: 'ਮੇਰੀਆਂ ਫਰਮਾਂ ਦੀ ਸੂਚੀ',
    searchFirmsPlaceholder: 'ਫਰਮ, ਲਾਇਸੈਂਸ ਜਾਂ ਮੋਬਾਈਲ ਖੋਜੋ...',
    noFirmsFound: 'ਕੋਈ ਫਰਮ ਨਹੀਂ ਮਿਲੀ',
    createdDate: 'ਬਣਾਈ ਮਿਤੀ',
    actions: 'ਕਾਰਵਾਈ',
    installApp: 'ਐਪ ਇੰਸਟਾਲ ਕਰੋ',
    installIos: 'iPhone ਤੇ ਇੰਸਟਾਲ ਕਰੋ',
    iosGuideTitle: 'iPhone / iPad ਤੇ ਇੰਸਟਾਲ ਕਰੋ',
    iosGuideStep1: '1. Safari ਵਿੱਚ ਹੇਠਾਂ Share ਬਟਨ ਦਬਾਓ।',
    iosGuideStep2: '2. ਹੇਠਾਂ ਜਾ ਕੇ "Add to Home Screen" ਚੁਣੋ।',
    close: 'ਬੰਦ ਕਰੋ',
    offlineBanner: 'ਆਫਲਾਈਨ ਮੋਡ — ਡੇਟਾ ਫ਼ੋਨ ਵਿੱਚ ਸੁਰੱਖਿਅਤ ਹੈ',
    backupTitle: 'ਡੇਟਾ ਬੈਕਅੱਪ (JSON)',
    exportBackup: 'ਬੈਕਅੱਪ ਡਾਊਨਲੋਡ ਕਰੋ',
    importBackup: 'ਬੈਕਅੱਪ ਰੀਸਟੋਰ ਕਰੋ',
    backupImported: 'ਬੈਕਅੱਪ ਸਫਲਤਾਪੂਰਵਕ ਰੀਸਟੋਰ ਹੋ ਗਿਆ',
    kisan: {
      title: 'ਕਿਸਾਨ ਰਜਿਸਟ੍ਰੇਸ਼ਨ',
      add: 'ਨਵਾਂ ਕਿਸਾਨ ਜੋੜੋ',
      edit: 'ਕਿਸਾਨ ਸੋਧੋ',
      code: 'ਕੋਡ',
      name: 'ਕਿਸਾਨ ਦਾ ਨਾਮ',
      fatherName: 'ਪਿਤਾ ਦਾ ਨਾਮ',
      village: 'ਪਿੰਡ',
      mobile: 'ਮੋਬਾਈਲ ਨੰਬਰ',
      aadhaarNo: 'ਆਧਾਰ ਨੰਬਰ (12 ਅੰਕ)',
      aadhaarInvalidErr: 'ਆਧਾਰ ਨੰਬਰ ਪੂਰੇ 12 ਅੰਕਾਂ ਦਾ ਹੋਣਾ ਚਾਹੀਦਾ ਹੈ (ਜਿਵੇਂ: 1234 5678 9012)।',
      aadhaarPartialNoteHint: 'ਪੁਰਾਣਾ ਆਧਾਰ ਨੋਟ (ਵੈਧ 12-ਅੰਕੀ ਨੰਬਰ ਨਹੀਂ):',
      aadhaarClearNoteBtn: 'ਨੋਟ ਹਟਾਓ',
      aadhaarLabelShort: 'ਆਧਾਰ',
      bankAccount: 'ਬੈਂਕ ਖਾਤਾ ਨੰਬਰ',
      ifsc: 'IFSC ਕੋਡ',
      bankName: 'ਬੈਂਕ ਦਾ ਨਾਮ',
      branch: 'ਬ੍ਰਾਂਚ (Branch)',
      bankCity: 'ਸ਼ਹਿਰ',
      ifscLookingUp: 'IFSC ਵੇਰਵੇ ਲੱਭੇ ਜਾ ਰਹੇ ਹਨ...',
      ifscInvalidFormat: 'ਗਲਤ IFSC ਫਾਰਮੈਟ (ਉਦਾਹਰਨ: SBIN0001234 — 4 ਅੱਖਰ, 0, 6 ਅੰਕ/ਅੱਖਰ)।',
      ifscNotFound: 'ਇਹ IFSC ਕੋਡ ਨਹੀਂ ਮਿਲਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ IFSC ਦਰਜ ਕਰੋ।',
      ifscOfflineManual: 'ਆਫਲਾਈਨ ਜਾਂ API ਅਸਫਲ — ਤੁਸੀਂ ਬੈਂਕ ਦਾ ਨਾਮ ਅਤੇ ਬ੍ਰਾਂਚ ਖੁਦ ਲਿਖ ਸਕਦੇ ਹੋ।',
      ifscAutoFilledHint: 'IFSC ਤੋਂ ਆਪਣੇ-ਆਪ ਭਰਿਆ ਗਿਆ (Read-only)',
      interestMonthly: 'ਵਿਆਜ (% / ਮਹੀਨਾ)',
      creditLimit: 'ਉਧਾਰ ਹੱਦ (₹)',
      openingBalance: 'ਸ਼ੁਰੂਆਤੀ ਬਕਾਇਆ (₹)',
      status: 'ਸਥਿਤੀ',
      activate: 'ਚਾਲੂ ਕਰੋ',
      deactivate: 'ਬੰਦ ਕਰੋ',
      deleteLabel: 'ਹਟਾਓ',
      searchPlaceholder: 'ਨਾਮ, ਪਿੰਡ, ਮੋਬਾਈਲ ਜਾਂ ਕੋਡ ਖੋਜੋ...',
      all: 'ਸਾਰੇ',
      activeOnly: 'ਚਾਲੂ',
      inactiveOnly: 'ਬੰਦ',
      emptyTitle: 'ਕੋਈ ਕਿਸਾਨ ਦਰਜ ਨਹੀਂ ਹੈ',
      emptyDesc: 'ਪਹਿਲਾ ਕਿਸਾਨ ਜੋੜਨ ਲਈ "ਨਵਾਂ ਕਿਸਾਨ ਜੋੜੋ" ਬਟਨ ਦਬਾਓ।',
      countLabel: 'ਕੁੱਲ ਕਿਸਾਨ',
      linkedParties: 'ਜੁੜੀਆਂ ਪਾਰਟੀਆਂ (ਪਰਿਵਾਰ / ਠੇਕੇਦਾਰ)',
      addLinkedParty: '+ ਜੁੜੀ ਪਾਰਟੀ ਜੋੜੋ',
      editLinkedParty: 'ਜੁੜੀ ਪਾਰਟੀ ਸੋਧੋ',
      unlinkParty: 'ਵੱਖ ਕਰੋ',
      unlinkConfirmTitle: 'ਜੁੜੀ ਪਾਰਟੀ ਹਟਾਉਣ ਦੀ ਪੁਸ਼ਟੀ',
      unlinkConfirmHasRecords: 'ਚੇਤਾਵਨੀ: ਇਸ ਪਾਰਟੀ ਦੇ ਨਾਮ ਤੇ ਬੋਲੀ, ਜੇ-ਫਾਰਮ ਜਾਂ ਭੁਗਤਾਨ ਰਿਕਾਰਡ ਮੌਜੂਦ ਹਨ। ਪੁਰਾਣੇ ਰਿਕਾਰਡ ਖਾਤੇ ਵਿੱਚ ਰਹਿਣਗੇ, ਪਰ ਅੱਗੇ ਤੋਂ ਇਹ ਸੂਚੀ ਵਿੱਚ ਨਹੀਂ ਦਿਖੇਗੀ।',
      unlinkConfirmPlain: 'ਕੀ ਤੁਸੀਂ ਇਸ ਜੁੜੀ ਪਾਰਟੀ ਨੂੰ ਮੁੱਖ ਕਿਸਾਨ ਤੋਂ ਵੱਖ (ਹਟਾਉਣਾ) ਚਾਹੁੰਦੇ ਹੋ?',
      confirmUnlinkBtn: 'ਹਾਂ, ਵੱਖ ਕਰੋ',
      relation: 'ਰਿਸ਼ਤਾ',
      remarks: 'ਟਿੱਪਣੀ',
      noLinkedParties: 'ਅਜੇ ਕੋਈ ਜੁੜੀ ਪਾਰਟੀ ਨਹੀਂ ਹੈ',
      mainKisanLabel: 'ਮੁੱਖ ਕਿਸਾਨ',
      relations: {
        self: 'ਖੁਦ (ਮੁੱਖ)',
        brother: 'ਭਰਾ',
        sister: 'ਭੈਣ',
        mother: 'ਮਾਤਾ',
        father: 'ਪਿਤਾ',
        wife: 'ਪਤਨੀ',
        son: 'ਪੁੱਤਰ',
        thekedar: 'ਠੇਕੇਦਾਰ',
        other: 'ਹੋਰ',
      },
      photoLabel: 'ਕਿਸਾਨ ਦੀ ਫੋਟੋ (ਵਿਕਲਪਿਕ)',
      takePhoto: 'ਫੋਟੋ ਖਿੱਚੋ',
      uploadPhoto: 'ਅੱਪਲੋਡ ਕਰੋ',
      captureBtn: 'ਕਲਿੱਕ ਕਰੋ (Capture)',
      retakeBtn: 'ਦੁਬਾਰਾ ਖਿੱਚੋ (Retake)',
      replacePhoto: 'ਬਦਲੋ',
      removePhoto: 'ਫੋਟੋ ਹਟਾਓ',
      cameraStarting: 'ਕੈਮਰਾ ਸ਼ੁਰੂ ਹੋ ਰਿਹਾ ਹੈ...',
      cameraPermissionDenied: 'ਕੈਮਰੇ ਦੀ ਇਜਾਜ਼ਤ (Permission) ਨਹੀਂ ਮਿਲੀ। ਬ੍ਰਾਊਜ਼ਰ ਸੈਟਿੰਗ ਵਿੱਚ ਕੈਮਰਾ Allow ਕਰੋ ਜਾਂ ਹੇਠਾਂ ਦਿੱਤੇ ਬਟਨ ਤੋਂ ਫ਼ੋਨ ਕੈਮਰੇ ਰਾਹੀਂ ਫੋਟੋ ਚੁਣੋ।',
      cameraUnavailableFallback: 'ਲਾਈਵ ਕੈਮਰਾ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਤੁਸੀਂ ਫ਼ੋਨ ਦੇ ਕੈਮਰਾ ਇਨਪੁੱਟ ਜਾਂ ਅੱਪਲੋਡ ਤੋਂ ਫੋਟੋ ਚੁਣ ਸਕਦੇ ਹੋ।',
      fallbackCameraBtn: 'ਫ਼ੋਨ ਕੈਮਰਾ ਖੋਲ੍ਹੋ',
      invalidImageErr: 'ਫੋਟੋ ਪੜ੍ਹੀ ਨਹੀਂ ਜਾ ਸਕੀ। ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ ਤਸਵੀਰ ਚੁਣੋ।',
      enlargeTitle: 'ਕਿਸਾਨ ਦੀ ਫੋਟੋ',
      photoHelpText: 'ਆਪਣੇ-ਆਪ ਚੌਰਸ ਕੱਟ ਕੇ 400px JPEG ਵਿੱਚ ਸੰਭਾਲੀ ਜਾਵੇਗੀ (~30-50 KB)।',
    },
    aamad: {
      title: 'ਆਮਦ ਰਜਿਸਟਰ',
      add: 'ਨਵੀਂ ਆਮਦ',
      edit: 'ਆਮਦ ਸੋਧੋ',
      slipNo: 'ਪਰਚੀ ਨੰ.',
      date: 'ਮਿਤੀ',
      kisan: 'ਕਿਸਾਨ',
      searchKisan: 'ਕਿਸਾਨ ਖੋਜੋ (ਨਾਮ / ਕੋਡ)...',
      crop: 'ਫਸਲ',
      bags: 'ਬੋਰੀਆਂ',
      oldBags: 'ਪੁਰਾਣੀਆਂ ਬੋਰੀਆਂ',
      newBags: 'ਨਵੀਆਂ ਬੋਰੀਆਂ (ਜੂਟ)',
      totalBags: 'ਕੁੱਲ ਬੋਰੀਆਂ',
      oldShort: 'ਪੁਰ.',
      newShort: 'ਨਵ.',
      weightQtl: 'ਵਜ਼ਨ (ਕੁਇੰਟਲ)',
      autoWeightHint: 'ਆਪਣੇ-ਆਪ ਗਿਣਿਆ (ਕੁੱਲ ਬੋਰੀਆਂ × ਬੋਰੀ ਵਜ਼ਨ / 100)',
      manualWeightHint: 'ਇਸ ਫਸਲ ਲਈ ਬੋਰੀ ਵਜ਼ਨ ਸੈੱਟ ਨਹੀਂ — ਵਜ਼ਨ ਹੱਥੀਂ ਭਰੋ',
      moisturePct: 'ਨਮੀ (%)',
      vehicleNo: 'ਗੱਡੀ ਨੰ.',
      qualityNote: 'ਗੁਣਵੱਤਾ ਨੋਟ',
      status: 'ਸਥਿਤੀ',
      pending: 'ਬਕਾਇਆ',
      sold: 'ਵਿਕੀ ਹੋਈ',
      overSold: 'ਵੱਧ ਵਿਕੀ (OVER-SOLD)',
      deleteBlockedHasBoli: 'ਇਸ ਆਮਦ ਪਰਚੀ ਤੇ ਚਾਲੂ ਬੋਲੀ ਦਰਜ ਹੈ — ਪਹਿਲਾਂ ਬੋਲੀ ਹਟਾਓ, ਫਿਰ ਆਮਦ ਮਿਟਾਈ ਜਾ ਸਕਦੀ ਹੈ।',
      todayBags: 'ਅੱਜ ਦੀਆਂ ਬੋਰੀਆਂ',
      todayWeight: 'ਅੱਜ ਦਾ ਵਜ਼ਨ (ਕੁਇੰ.)',
      fromDate: 'ਤੋਂ',
      toDate: 'ਤੱਕ',
      allCrops: 'ਸਾਰੀਆਂ ਫਸਲਾਂ',
      allKisans: 'ਸਾਰੇ ਕਿਸਾਨ',
      allStatus: 'ਸਾਰੀ ਸਥਿਤੀ',
      clearFilters: 'ਫਿਲਟਰ ਹਟਾਓ',
      emptyTitle: 'ਕੋਈ ਆਮਦ ਦਰਜ ਨਹੀਂ ਹੈ',
      emptyDesc: 'ਪਹਿਲੀ ਆਮਦ ਪਰਚੀ ਜੋੜਨ ਲਈ "ਨਵੀਂ ਆਮਦ" ਬਟਨ ਦਬਾਓ।',
      noKisansWarning: 'ਪਹਿਲਾਂ ਕਿਸਾਨ ਰਜਿਸਟਰ ਵਿੱਚ ਘੱਟੋ-ਘੱਟ ਇੱਕ ਕਿਸਾਨ ਜੋੜੋ।',
      linkedParties: 'ਜੁੜੀਆਂ ਪਾਰਟੀਆਂ',
      soldQtyTotal: 'ਵਿਕੀ ਮਾਤਰਾ',
      ghataWadha: 'ਘਾਟਾ / ਵਾਧਾ',
      excessLabel: 'ਵਾਧਾ',
      shortageLabel: 'ਘਾਟਾ',
    },
    bardana: {
      title: 'ਬਾਰਦਾਨਾ ਖਾਤਾ',
      add: 'ਨਵੀਂ ਐਂਟਰੀ',
      edit: 'ਐਂਟਰੀ ਸੋਧੋ',
      date: 'ਮਿਤੀ',
      kisan: 'ਕਿਸਾਨ',
      type: 'ਕਿਸਮ',
      issue: 'ਜਾਰੀ (ਦਿੱਤੀਆਂ)',
      return: 'ਵਾਪਸੀ (ਮਿਲੀਆਂ)',
      bagType: 'ਬੋਰੀ ਕਿਸਮ',
      bagTypeOld: 'ਪੁਰਾਣੀ ਬੋਰੀ',
      bagTypeNew: 'ਨਵੀਂ ਬੋਰੀ (ਜੂਟ)',
      allBagTypes: 'ਸਾਰੀਆਂ ਬੋਰੀਆਂ',
      bags: 'ਬੋਰੀਆਂ',
      remarks: 'ਟਿੱਪਣੀ',
      balance: 'ਕੁੱਲ ਬਕਾਇਆ',
      oldBalance: 'ਪੁਰਾਣਾ ਬਕਾਇਆ',
      newBalance: 'ਨਵਾਂ ਬਕਾਇਆ',
      totalIssued: 'ਕੁੱਲ ਜਾਰੀ',
      totalReturned: 'ਕੁੱਲ ਵਾਪਸੀ',
      netBalance: 'ਕੁੱਲ ਬਕਾਇਆ',
      kisanBalances: 'ਕਿਸਾਨ ਅਨੁਸਾਰ ਬਾਰਦਾਨਾ ਬਕਾਇਆ',
      ledgerEntries: 'ਬਾਰਦਾਨਾ ਐਂਟਰੀਆਂ',
      allTypes: 'ਸਾਰੀਆਂ ਕਿਸਮਾਂ',
      emptyTitle: 'ਕੋਈ ਬਾਰਦਾਨਾ ਐਂਟਰੀ ਨਹੀਂ ਹੈ',
      emptyDesc: 'ਖਾਲੀ ਬੋਰੀਆਂ ਜਾਰੀ ਜਾਂ ਵਾਪਸੀ ਦਰਜ ਕਰਨ ਲਈ "ਨਵੀਂ ਐਂਟਰੀ" ਦਬਾਓ।',
    },
    labour: {
      title: 'ਮਜ਼ਦੂਰੀ ਪ੍ਰਬੰਧਨ',
      todayCost: 'ਅੱਜ ਦਾ ਮਜ਼ਦੂਰੀ ਖਰਚ',
      totalWork: 'ਕੁੱਲ ਕੰਮ ਰਕਮ',
      totalPaid: 'ਕੁੱਲ ਭੁਗਤਾਨ',
      netBalance: 'ਕੁੱਲ ਬਕਾਇਆ',
      tabLedger: 'ਗਰੁੱਪ ਖਾਤਾ',
      tabWork: 'ਕੰਮ ਐਂਟਰੀ',
      tabPayment: 'ਭੁਗਤਾਨ',
      tabMaster: 'ਗਰੁੱਪ ਤੇ ਦਰਾਂ',
      addGroup: 'ਨਵਾਂ ਗਰੁੱਪ / ਮਜ਼ਦੂਰ',
      editGroup: 'ਗਰੁੱਪ ਸੋਧੋ',
      groupName: 'ਗਰੁੱਪ / ਮਜ਼ਦੂਰ ਦਾ ਨਾਮ',
      groupMobile: 'ਮੋਬਾਈਲ ਨੰਬਰ',
      groupsTitle: 'ਲੇਬਰ ਗਰੁੱਪ / ਮਜ਼ਦੂਰ',
      ratesTitle: 'ਕੰਮ ਅਤੇ ਫਸਲ ਅਨੁਸਾਰ ਦਰਾਂ (₹)',
      saveRates: 'ਦਰਾਂ ਸੰਭਾਲੋ',
      ratesSaved: 'ਦਰਾਂ ਸਫਲਤਾਪੂਰਵਕ ਸੰਭਾਲੀਆਂ ਗਈਆਂ',
      workTypes: {
        bharai: 'ਭਰਾਈ',
        tulai: 'ਤੁਲਾਈ',
        safai: 'ਸਫਾਈ',
        palledari: 'ਪੱਲੇਦਾਰੀ',
      },
      unitBag: 'ਬੋਰੀਆਂ',
      unitQtl: 'ਕੁਇੰਟਲ',
      perBag: 'ਪ੍ਰਤੀ ਬੋਰੀ',
      perQtl: 'ਪ੍ਰਤੀ ਕੁਇੰਟਲ',
      rateLabel: 'ਦਰ (₹)',
      unitLabel: 'ਇਕਾਈ',
      addWork: 'ਨਵਾਂ ਕੰਮ ਦਰਜ ਕਰੋ',
      editWork: 'ਕੰਮ ਸੋਧੋ',
      date: 'ਮਿਤੀ',
      group: 'ਗਰੁੱਪ / ਮਜ਼ਦੂਰ',
      workType: 'ਕੰਮ ਦੀ ਕਿਸਮ',
      crop: 'ਫਸਲ',
      aamadSlip: 'ਆਮਦ ਪਰਚੀ (ਵਿਕਲਪਿਕ)',
      noSlip: 'ਕੋਈ ਪਰਚੀ ਨਹੀਂ',
      quantity: 'ਮਾਤਰਾ',
      rate: 'ਦਰ (₹)',
      amount: 'ਰਕਮ (₹)',
      addPayment: 'ਮਜ਼ਦੂਰੀ ਭੁਗਤਾਨ',
      editPayment: 'ਭੁਗਤਾਨ ਸੋਧੋ',
      mode: 'ਤਰੀਕਾ',
      cash: 'ਨਕਦ (Cash)',
      upi: 'UPI / ਬੈਂਕ',
      remarks: 'ਟਿੱਪਣੀ',
      allGroups: 'ਸਾਰੇ ਗਰੁੱਪ',
      fromDate: 'ਤੋਂ',
      toDate: 'ਤੱਕ',
      clearFilters: 'ਫਿਲਟਰ ਹਟਾਓ',
      groupLedgerTitle: 'ਗਰੁੱਪ ਅਨੁਸਾਰ ਮਜ਼ਦੂਰੀ ਖਾਤਾ',
      emptyGroups: 'ਕੋਈ ਲੇਬਰ ਗਰੁੱਪ ਦਰਜ ਨਹੀਂ ਹੈ',
      emptyWork: 'ਕੋਈ ਕੰਮ ਐਂਟਰੀ ਦਰਜ ਨਹੀਂ ਹੈ',
      emptyPayments: 'ਕੋਈ ਮਜ਼ਦੂਰੀ ਭੁਗਤਾਨ ਦਰਜ ਨਹੀਂ ਹੈ',
      needGroupWarning: 'ਪਹਿਲਾਂ "ਗਰੁੱਪ ਤੇ ਦਰਾਂ" ਵਿੱਚ ਘੱਟੋ-ਘੱਟ ਇੱਕ ਲੇਬਰ ਗਰੁੱਪ ਜੋੜੋ।',
      balanceDue: 'ਬਕਾਇਆ',
    },
    boli: {
      title: 'ਬੋਲੀ ਅਤੇ ਜੇ-ਫਾਰਮ',
      tabBoli: 'ਬੋਲੀ ਸੂਚੀ',
      tabJform: 'ਜੇ-ਫਾਰਮ',
      tabBuyers: 'ਖਰੀਦਦਾਰ / ਏਜੰਸੀ',
      todayQtl: 'ਅੱਜ ਦਾ ਵਜ਼ਨ (ਕੁਇੰ.)',
      todayAmount: 'ਅੱਜ ਦੀ ਰਕਮ',
      todayCommission: 'ਅੱਜ ਦੀ ਆੜ੍ਹਤ',
      addBoli: 'ਨਵੀਂ ਬੋਲੀ',
      editBoli: 'ਬੋਲੀ ਸੋਧੋ',
      addBuyer: 'ਨਵਾਂ ਖਰੀਦਦਾਰ / ਏਜੰਸੀ',
      editBuyer: 'ਖਰੀਦਦਾਰ ਸੋਧੋ',
      buyerName: 'ਖਰੀਦਦਾਰ / ਏਜੰਸੀ ਦਾ ਨਾਮ',
      buyerType: 'ਕਿਸਮ',
      govtAgency: 'ਸਰਕਾਰੀ ਏਜੰਸੀ',
      privateBuyer: 'ਪ੍ਰਾਈਵੇਟ ਖਰੀਦਦਾਰ',
      buyerMobile: 'ਮੋਬਾਈਲ ਨੰਬਰ',
      date: 'ਮਿਤੀ',
      aamadSlip: 'ਆਮਦ ਪਰਚੀ',
      searchSlip: 'ਪਰਚੀ ਨੰ., ਕਿਸਾਨ ਜਾਂ ਫਸਲ ਖੋਜੋ...',
      remaining: 'ਬਕਾਇਆ',
      buyer: 'ਖਰੀਦਦਾਰ / ਏਜੰਸੀ',
      crop: 'ਫਸਲ',
      kisan: 'ਕਿਸਾਨ',
      ratePerQtl: 'ਰੇਟ (₹ / ਕੁਇੰ.)',
      weightQtl: 'ਵਜ਼ਨ (ਕੁਇੰਟਲ)',
      bags: 'ਬੋਰੀਆਂ',
      totalAmount: 'ਕੁੱਲ ਰਕਮ',
      commission: 'ਆੜ੍ਹਤ (ਕਮਿਸ਼ਨ)',
      netForKisan: 'ਕਿਸਾਨ ਲਈ ਸ਼ੁੱਧ ਰਕਮ',
      fromDate: 'ਤੋਂ',
      toDate: 'ਤੱਕ',
      allCrops: 'ਸਾਰੀਆਂ ਫਸਲਾਂ',
      allBuyers: 'ਸਾਰੇ ਖਰੀਦਦਾਰ',
      allKisans: 'ਸਾਰੇ ਕਿਸਾਨ',
      clearFilters: 'ਫਿਲਟਰ ਹਟਾਓ',
      jformNo: 'ਜੇ-ਫਾਰਮ ਨੰ.',
      editJform: 'ਜੇ-ਫਾਰਮ ਸੋਧੋ',
      amount: 'ਰਕਮ (₹)',
      remarks: 'ਟਿੱਪਣੀ',
      needSlipWarning: 'ਕੋਈ ਬਕਾਇਆ ਆਮਦ ਪਰਚੀ ਨਹੀਂ ਮਿਲੀ। ਪਹਿਲਾਂ ਆਮਦ ਦਰਜ ਕਰੋ।',
      needBuyerWarning: 'ਪਹਿਲਾਂ "ਖਰੀਦਦਾਰ / ਏਜੰਸੀ" ਟੈਬ ਵਿੱਚ ਘੱਟੋ-ਘੱਟ ਇੱਕ ਖਰੀਦਦਾਰ ਜੋੜੋ।',
      emptyBoli: 'ਕੋਈ ਬੋਲੀ ਦਰਜ ਨਹੀਂ ਹੈ',
      emptyJforms: 'ਕੋਈ ਜੇ-ਫਾਰਮ ਦਰਜ ਨਹੀਂ ਹੈ',
      emptyBuyers: 'ਕੋਈ ਖਰੀਦਦਾਰ ਜਾਂ ਏਜੰਸੀ ਦਰਜ ਨਹੀਂ ਹੈ',
      buyerInUseError: 'ਵਰਤਿਆ ਗਿਆ ਖਰੀਦਦਾਰ/ਏਜੰਸੀ ਮਿਟਾਇਆ ਨਹੀਂ ਜਾ ਸਕਦਾ (ਬੋਲੀ ਜਾਂ ਲਿਫਟਿੰਗ ਵਿੱਚ ਦਰਜ ਹੈ)। ਤੁਸੀਂ ਇਸਨੂੰ ਬੰਦ (Deactivate) ਕਰ ਸਕਦੇ ਹੋ।',
      buyerInUseBadge: 'ਵਰਤਿਆ ਗਿਆ (ਮਿਟਾਉਣਾ ਬੰਦ)',
      allBuyerTypes: 'ਸਭ ਕਿਸਮਾਂ',
      partlySold: 'ਅੱਧੀ ਵਿਕੀ',
      party: 'ਪਾਰਟੀ (ਖਾਤਾ ਨਾਮ)',
      purchaseRows: 'ਖਰੀਦ ਕਤਾਰਾਂ (ਇੱਕੋ ਪਰਚੀ ਤੇ ਵੱਖ-ਵੱਖ ਪਾਰਟੀਆਂ)',
      addPurchaseRow: '+ ਹੋਰ ਪਾਰਟੀ ਕਤਾਰ ਜੋੜੋ',
      removeRow: 'ਹਟਾਓ',
      weighedQtl: 'ਤੁਲਿਆ ਵਜ਼ਨ (ਆਮਦ)',
      totalPurchasedQtl: 'ਕੁੱਲ ਖਰੀਦ ਵਜ਼ਨ',
      excessQtlWarningTitle: 'ਚੇਤਾਵਨੀ: ਖਰੀਦ ਵਜ਼ਨ ਤੁਲੇ ਵਜ਼ਨ ਤੋਂ ਵੱਧ ਹੈ!',
      excessQtlWarningDesc: 'ਇਸ ਆਮਦ ਪਰਚੀ ਦਾ ਕੁੱਲ ਖਰੀਦ ਵਜ਼ਨ ਤੁਲੇ ਹੋਏ ਵਜ਼ਨ ਤੋਂ ਵੱਧ ਹੈ। ਸਿਰਫ਼ ਪੁਸ਼ਟੀ ਕਰਨ ਤੇ ਹੀ ਸੰਭਾਲਿਆ ਜਾਵੇਗਾ।',
      confirmExcessSave: 'ਮੈਂ ਵਾਧੂ ਵਜ਼ਨ ਦੀ ਜਾਂਚ ਕਰ ਲਈ ਹੈ, ਫਿਰ ਵੀ ਸੰਭਾਲੋ',
      exceedsAamadBagsErr: 'ਕੁੱਲ ਵਿਕੀਆਂ ਬੋਰੀਆਂ ਆਮਦ ਬੋਰੀਆਂ ਤੋਂ ਵੱਧ ਨਹੀਂ ਹੋ ਸਕਦੀਆਂ।',
      boliDateBeforeAamadErr: 'ਬੋਲੀ ਦੀ ਮਿਤੀ ਆਮਦ ਪਰਚੀ ਦੀ ਮਿਤੀ ਤੋਂ ਪਹਿਲਾਂ ਦੀ ਨਹੀਂ ਹੋ ਸਕਦੀ।',
    },
    payment: {
      title: 'ਕਿਸਾਨ ਭੁਗਤਾਨ',
      add: 'ਨਵਾਂ ਭੁਗਤਾਨ',
      edit: 'ਭੁਗਤਾਨ ਸੋਧੋ',
      tabPending: 'ਬਕਾਇਆ ਸੂਚੀ',
      tabHistory: 'ਭੁਗਤਾਨ ਰਜਿਸਟਰ',
      totalPendingCard: 'ਕੁੱਲ ਬਕਾਇਆ ਭੁਗਤਾਨ',
      todayPaymentsCard: 'ਅੱਜ ਦੇ ਭੁਗਤਾਨ',
      date: 'ਮਿਤੀ',
      kisan: 'ਕਿਸਾਨ',
      boli: 'ਬੋਲੀ / ਜੇ-ਫਾਰਮ',
      searchBoli: 'ਜੇ-ਫਾਰਮ ਨੰ., ਪਰਚੀ ਨੰ. ਜਾਂ ਫਸਲ ਖੋਜੋ...',
      jformNo: 'ਜੇ-ਫਾਰਮ ਨੰ.',
      netForKisan: 'ਸ਼ੁੱਧ ਰਕਮ',
      alreadyPaid: 'ਭੁਗਤਾਨ ਹੋਇਆ',
      balance: 'ਬਕਾਇਆ',
      mode: 'ਭੁਗਤਾਨ ਤਰੀਕਾ',
      modes: {
        portal: 'ਪੋਰਟਲ',
        bank_transfer: 'ਬੈਂਕ ਟ੍ਰਾਂਸਫਰ',
        cash: 'ਨਕਦ',
        upi: 'UPI',
        cheque: 'ਚੈੱਕ',
      },
      amount: 'ਰਕਮ (₹)',
      referenceNo: 'ਰੈਫਰੈਂਸ / UTR ਨੰ.',
      remarks: 'ਟਿੱਪਣੀ',
      status: 'ਸਥਿਤੀ',
      unpaid: 'ਬਕਾਇਆ',
      partlyPaid: 'ਅੱਧਾ ਭੁਗਤਾਨ',
      paid: 'ਭੁਗਤਾਨ ਪੂਰਾ',
      allStatus: 'ਸਾਰੀ ਸਥਿਤੀ',
      allAgencies: 'ਸਾਰੇ ਖਰੀਦਦਾਰ / ਏਜੰਸੀ',
      kisanWisePending: 'ਕਿਸਾਨ ਅਨੁਸਾਰ ਬਕਾਇਆ',
      jformWisePending: 'ਜੇ-ਫਾਰਮ / ਬੋਲੀ ਅਨੁਸਾਰ ਬਕਾਇਆ',
      payNow: 'ਭੁਗਤਾਨ ਕਰੋ',
      emptyPending: 'ਕੋਈ ਬੋਲੀ / ਜੇ-ਫਾਰਮ ਭੁਗਤਾਨ ਲਈ ਨਹੀਂ ਮਿਲਿਆ',
      emptyHistory: 'ਕੋਈ ਭੁਗਤਾਨ ਦਰਜ ਨਹੀਂ ਹੈ',
      noBoliWarning: 'ਭੁਗਤਾਨ ਲਈ ਕੋਈ ਬਕਾਇਆ ਬੋਲੀ ਨਹੀਂ ਮਿਲੀ।',
      payeeParty: 'ਭੁਗਤਾਨ ਪ੍ਰਾਪਤ ਪਾਰਟੀ',
      bankDetails: 'ਬੈਂਕ ਖਾਤਾ ਵੇਰਵਾ',
      mainKisanRollup: 'ਮੁੱਖ ਕਿਸਾਨ ਦੇ ਖਾਤੇ ਵਿੱਚ ਜੁੜਿਆ',
    },
    udhaar: {
      title: 'ਉਧਾਰ, ਵਾਪਸੀ ਤੇ ਵਿਆਜ',
      tabDueList: 'ਬਕਾਇਆ ਸੂਚੀ',
      tabLedger: 'ਕਿਸਾਨ ਖਾਤਾ',
      tabUdhaar: 'ਉਧਾਰ ਐਂਟਰੀਆਂ',
      tabWapsi: 'ਵਾਪਸੀ ਐਂਟਰੀਆਂ',
      totalUdhaarCard: 'ਕੁੱਲ ਉਧਾਰ',
      totalWapsiCard: 'ਕੁੱਲ ਵਾਪਸੀ',
      totalInterestCard: 'ਕੁੱਲ ਵਿਆਜ',
      totalDueCard: 'ਕੁੱਲ ਬਕਾਇਆ',
      addUdhaar: 'ਨਵਾਂ ਉਧਾਰ',
      editUdhaar: 'ਉਧਾਰ ਸੋਧੋ',
      addWapsi: 'ਨਵੀਂ ਵਾਪਸੀ',
      editWapsi: 'ਵਾਪਸੀ ਸੋਧੋ',
      date: 'ਮਿਤੀ',
      kisan: 'ਕਿਸਾਨ',
      searchKisan: 'ਕਿਸਾਨ ਖੋਜੋ (ਨਾਮ / ਕੋਡ)...',
      type: 'ਕਿਸਮ',
      types: {
        cash: 'ਨਕਦ',
        upi: 'UPI',
        bank: 'ਬੈਂਕ',
        khad: 'ਖਾਦ',
        beej: 'ਬੀਜ',
        dawai: 'ਦਵਾਈ',
        other: 'ਹੋਰ',
      },
      itemName: 'ਸਮਾਨ ਦਾ ਨਾਮ',
      itemQty: 'ਮਾਤਰਾ',
      amount: 'ਰਕਮ (₹)',
      interestRate: 'ਵਿਆਜ ਦਰ (% / ਮਹੀਨਾ)',
      remarks: 'ਟਿੱਪਣੀ',
      creditLimitWarning: 'ਚੇਤਾਵਨੀ: ਕਿਸਾਨ ਦਾ ਕੁੱਲ ਬਕਾਇਆ ਉਧਾਰ ਹੱਦ ਤੋਂ ਵੱਧ ਹੋ ਰਿਹਾ ਹੈ',
      receiptNo: 'ਰਸੀਦ ਨੰ.',
      mode: 'ਤਰੀਕਾ',
      modes: {
        cash: 'ਨਕਦ',
        upi: 'UPI',
        bank: 'ਬੈਂਕ',
        cheque: 'ਚੈੱਕ',
        fasal_adjust: 'ਫਸਲ ਐਡਜਸਟ',
      },
      upiRef: 'UPI / ਰੈਫਰੈਂਸ ਨੰ.',
      asOnDate: 'ਮਿਤੀ ਤੱਕ ਹਿਸਾਬ',
      minDue: 'ਘੱਟੋ-ਘੱਟ ਬਕਾਇਆ (₹)',
      principalDue: 'ਮੂਲ ਬਕਾਇਆ',
      interestDue: 'ਵਿਆਜ ਬਕਾਇਆ',
      totalDue: 'ਕੁੱਲ ਬਕਾਇਆ',
      runningPrincipal: 'ਬਾਕੀ ਮੂਲ',
      openingBalance: 'ਸ਼ੁਰੂਆਤੀ ਬਕਾਇਆ',
      ledgerTitle: 'ਉਧਾਰ ਅਤੇ ਵਾਪਸੀ ਖਾਤਾ',
      breakdownTitle: 'ਵਿਆਜ ਦਾ ਵੇਰਵਾ (ਹਿੱਸਿਆਂ ਅਨੁਸਾਰ)',
      from: 'ਤੋਂ',
      to: 'ਤੱਕ',
      principal: 'ਮੂਲ',
      months: 'ਮਹੀਨੇ',
      days: 'ਦਿਨ',
      interest: 'ਵਿਆਜ',
      viewLedger: 'ਖਾਤਾ ਵੇਖੋ',
      emptyDueList: 'ਕੋਈ ਬਕਾਇਆ ਉਧਾਰ ਨਹੀਂ ਮਿਲਿਆ',
      emptyUdhaar: 'ਕੋਈ ਉਧਾਰ ਐਂਟਰੀ ਦਰਜ ਨਹੀਂ ਹੈ',
      emptyWapsi: 'ਕੋਈ ਵਾਪਸੀ ਐਂਟਰੀ ਦਰਜ ਨਹੀਂ ਹੈ',
      emptySegments: 'ਇਸ ਮਿਤੀ ਤੱਕ ਕੋਈ ਵਿਆਜ ਨਹੀਂ ਬਣਦਾ',
      partyBreakdownTitle: 'ਪਾਰਟੀ ਅਨੁਸਾਰ ਫਸਲ ਵਿਕਰੀ ਤੇ ਭੁਗਤਾਨ ਵੇਰਵਾ',
      partyCol: 'ਪਾਰਟੀ',
      relationCol: 'ਰਿਸ਼ਤਾ',
      jformNoCol: 'ਜੇ-ਫਾਰਮ ਨੰ.',
      qtlCol: 'ਕੁਇੰ.',
      amountCol: 'ਸ਼ੁੱਧ ਰਕਮ',
      paidCol: 'ਭੁਗਤਾਨ',
      balanceCol: 'ਬਕਾਇਆ',
      cropSaleSummaryTitle: 'ਫਸਲ ਵਿਕਰੀ ਅਤੇ ਲੇਬਰ ਕਟੌਤੀ ਸਾਰ',
      grossCropNetLabel: 'ਕੁੱਲ ਸ਼ੁੱਧ ਫਸਲ ਵਿਕਰੀ',
      aamadLabourLine: 'ਘਟਾਓ ਲੇਬਰ (ਆਮਦ ਪਰਚੀਆਂ)',
      alreadyPaidLine: 'ਘਟਾਓ ਪਹਿਲਾਂ ਭੁਗਤਾਨ',
      netPayableAfterLabour: 'ਬਾਕੀ ਫਸਲ ਦੇਣਯੋਗ (ਲੇਬਰ ਤੋਂ ਬਾਅਦ)',
    },
    lifting: {
      title: 'ਲਿਫਟਿੰਗ ਅਤੇ ਟਰਾਂਸਪੋਰਟ',
      addLifting: 'ਨਵੀਂ ਲਿਫਟਿੰਗ',
      editLifting: 'ਲਿਫਟਿੰਗ ਸੋਧੋ',
      tabPending: 'ਬਕਾਇਆ ਲਿਫਟਿੰਗ',
      tabHistory: 'ਲਿਫਟਿੰਗ ਰਜਿਸਟਰ',
      tabTransporters: 'ਟਰਾਂਸਪੋਰਟਰ',
      totalPendingCard: 'ਕੁੱਲ ਬਕਾਇਆ ਲਿਫਟਿੰਗ',
      todayLiftingCard: 'ਅੱਜ ਦੀ ਲਿਫਟਿੰਗ',
      todayTrucks: 'ਟਰੱਕ',
      todayBags: 'ਬੋਰੀਆਂ',
      todayQtl: 'ਕੁਇੰਟਲ',
      date: 'ਮਿਤੀ',
      boli: 'ਬੋਲੀ / ਜੇ-ਫਾਰਮ',
      searchBoli: 'ਜੇ-ਫਾਰਮ, ਏਜੰਸੀ, ਕਿਸਾਨ ਜਾਂ ਫਸਲ ਖੋਜੋ...',
      jformNo: 'ਜੇ-ਫਾਰਮ ਨੰ.',
      agency: 'ਏਜੰਸੀ / ਖਰੀਦਦਾਰ',
      crop: 'ਫਸਲ',
      kisan: 'ਕਿਸਾਨ',
      soldQty: 'ਵਿਕਿਆ ਮਾਲ',
      alreadyLifted: 'ਲਿਫਟ ਹੋਇਆ',
      balance: 'ਬਕਾਇਆ',
      truckNo: 'ਟਰੱਕ ਨੰ.',
      driverName: 'ਡਰਾਈਵਰ ਦਾ ਨਾਮ',
      driverMobile: 'ਡਰਾਈਵਰ ਮੋਬਾਈਲ',
      bags: 'ਬੋਰੀਆਂ',
      weightQtl: 'ਵਜ਼ਨ (ਕੁਇੰਟਲ)',
      destination: 'ਮੰਜ਼ਿਲ / ਗੋਦਾਮ',
      gatePassNo: 'ਗੇਟ ਪਾਸ ਨੰ.',
      shortageQtl: 'ਘਾਟਾ (ਕੁਇੰਟਲ)',
      remarks: 'ਟਿੱਪਣੀ',
      transportSection: 'ਟਰਾਂਸਪੋਰਟ ਖਰਚਾ (ਵਿਕਲਪਿਕ)',
      transporter: 'ਟਰਾਂਸਪੋਰਟਰ',
      selectTransporter: 'ਟਰਾਂਸਪੋਰਟਰ ਚੁਣੋ (ਵਿਕਲਪਿਕ)',
      transporterName: 'ਟਰਾਂਸਪੋਰਟਰ ਦਾ ਨਾਮ',
      transportAmount: 'ਭਾੜਾ / ਰਕਮ (₹)',
      paidBy: 'ਖਰਚਾ ਕਿਸ ਵੱਲੋਂ',
      paidByFirm: 'ਫਰਮ ਵੱਲੋਂ',
      paidByBuyer: 'ਖਰੀਦਦਾਰ / ਏਜੰਸੀ ਵੱਲੋਂ',
      paymentStatus: 'ਭੁਗਤਾਨ ਸਥਿਤੀ',
      transportUnpaid: 'ਬਕਾਇਆ',
      transportPaid: 'ਭੁਗਤਾਨ ਹੋਇਆ',
      status: 'ਲਿਫਟਿੰਗ ਸਥਿਤੀ',
      notLifted: 'ਲਿਫਟ ਨਹੀਂ ਹੋਈ',
      partlyLifted: 'ਅੱਧੀ ਲਿਫਟ ਹੋਈ',
      lifted: 'ਪੂਰੀ ਲਿਫਟ ਹੋਈ',
      allStatus: 'ਸਾਰੀ ਸਥਿਤੀ',
      allAgencies: 'ਸਾਰੀਆਂ ਏਜੰਸੀਆਂ / ਖਰੀਦਦਾਰ',
      allCrops: 'ਸਾਰੀਆਂ ਫਸਲਾਂ',
      fromDate: 'ਤੋਂ',
      toDate: 'ਤੱਕ',
      clearFilters: 'ਫਿਲਟਰ ਹਟਾਓ',
      agencyWisePending: 'ਏਜੰਸੀ ਅਨੁਸਾਰ ਬਕਾਇਆ ਲਿਫਟਿੰਗ',
      boliWisePending: 'ਬੋਲੀ / ਜੇ-ਫਾਰਮ ਅਨੁਸਾਰ ਬਕਾਇਆ',
      liftNow: 'ਲਿਫਟ ਕਰੋ',
      addTransporter: 'ਨਵਾਂ ਟਰਾਂਸਪੋਰਟਰ',
      editTransporter: 'ਟਰਾਂਸਪੋਰਟਰ ਸੋਧੋ',
      transporterMobile: 'ਮੋਬਾਈਲ ਨੰਬਰ',
      emptyPending: 'ਕੋਈ ਬਕਾਇਆ ਬੋਲੀ ਨਹੀਂ ਮਿਲੀ',
      emptyHistory: 'ਕੋਈ ਲਿਫਟਿੰਗ ਐਂਟਰੀ ਦਰਜ ਨਹੀਂ ਹੈ',
      emptyTransporters: 'ਕੋਈ ਟਰਾਂਸਪੋਰਟਰ ਦਰਜ ਨਹੀਂ ਹੈ',
      noBoliWarning: 'ਲਿਫਟਿੰਗ ਲਈ ਪਹਿਲਾਂ ਬੋਲੀ ਦਰਜ ਹੋਣੀ ਜ਼ਰੂਰੀ ਹੈ।',
      exceedWarning: 'ਧਿਆਨ ਦਿਓ: ਵਜ਼ਨ ਬਕਾਇਆ ਵਜ਼ਨ ਤੋਂ ਵੱਧ ਹੈ',
    },
    hisaab: {
      title: 'ਕਿਸਾਨ ਫਾਈਨਲ ਹਿਸਾਬ',
      tabCalculator: 'ਹਿਸਾਬ ਤਿਆਰ ਕਰੋ',
      tabList: 'ਹਿਸਾਬ ਰਜਿਸਟਰ',
      newHisaab: 'ਨਵਾਂ ਹਿਸਾਬ',
      hisaabNo: 'ਹਿਸਾਬ ਨੰ.',
      kisan: 'ਕਿਸਾਨ',
      searchKisan: 'ਕਿਸਾਨ ਖੋਜੋ (ਨਾਮ / ਕੋਡ / ਪਿੰਡ)...',
      season: 'ਸੀਜ਼ਨ',
      cropFilter: 'ਫਸਲ',
      allCrops: 'ਸਾਰੀਆਂ ਫਸਲਾਂ',
      settlementDate: 'ਹਿਸਾਬ ਮਿਤੀ',
      remarks: 'ਟਿੱਪਣੀ',
      status: 'ਸਥਿਤੀ',
      draft: 'ਡਰਾਫਟ',
      final: 'ਫਾਈਨਲ',
      allStatus: 'ਸਾਰੀ ਸਥਿਤੀ',
      allSeasons: 'ਸਾਰੇ ਸੀਜ਼ਨ',
      allKisans: 'ਸਾਰੇ ਕਿਸਾਨ',
      clearFilters: 'ਫਿਲਟਰ ਹਟਾਓ',
      boliRowsTitle: 'ਸ਼ਾਮਲ ਬੋਲੀ / ਜੇ-ਫਾਰਮ ਐਂਟਰੀਆਂ',
      noBoliRows: 'ਚੁਣੇ ਗਏ ਕਿਸਾਨ ਤੇ ਫਸਲ ਲਈ ਕੋਈ ਬੋਲੀ ਨਹੀਂ ਮਿਲੀ।',
      jformNo: 'ਜੇ-ਫਾਰਮ ਨੰ.',
      date: 'ਮਿਤੀ',
      crop: 'ਫਸਲ',
      agency: 'ਏਜੰਸੀ / ਖਰੀਦਦਾਰ',
      qtl: 'ਕੁਇੰਟਲ',
      rate: 'ਰੇਟ',
      grossAmount: 'ਕੁੱਲ ਵਿਕਰੀ',
      commission: 'ਆੜ੍ਹਤ',
      netAmount: 'ਸ਼ੁੱਧ ਰਕਮ',
      paidAmount: 'ਪਹਿਲਾਂ ਭੁਗਤਾਨ',
      calcTitle: 'ਫਾਈਨਲ ਹਿਸਾਬ ਵੇਰਵਾ',
      lineGrossSale: 'a. ਕੁੱਲ ਵਿਕਰੀ ਰਕਮ (ਬੋਲੀ ਜੋੜ)',
      lineMinusCommission: 'b. ਘਟਾਓ ਆੜ੍ਹਤ (ਕਮਿਸ਼ਨ)',
      lineNetAfterCommission: 'ਆੜ੍ਹਤ ਤੋਂ ਬਾਅਦ ਰਕਮ',
      lineLabourDeduction: 'ਲੇਬਰ (ਆਮਦ ਪਰਚੀਆਂ ਤੋਂ ਆਟੋ)',
      lineOtherDeductions: 'c. ਘਟਾਓ ਹੋਰ ਕਟੌਤੀਆਂ (ਭਾੜਾ, ਹੋਰ ਆਦਿ)',
      addDeduction: 'ਕਟੌਤੀ ਜੋੜੋ',
      deductionLabel: 'ਵੇਰਵਾ (ਜਿਵੇਂ ਮਜ਼ਦੂਰੀ, ਟਰਾਂਸਪੋਰਟ)',
      deductionAmount: 'ਰਕਮ (₹)',
      deductionPlaceholder: 'ਮਜ਼ਦੂਰੀ / ਭਾੜਾ / ਹੋਰ...',
      lineMinusPayments: 'd. ਘਟਾਓ ਪਹਿਲਾਂ ਕੀਤਾ ਭੁਗਤਾਨ',
      lineAvailable: 'ਉਪਲਬਧ ਬਕਾਇਆ ਰਕਮ (Available)',
      lineUdhaarPrincipal: 'ਉਧਾਰ ਮੂਲ ਬਕਾਇਆ',
      lineUdhaarInterest: 'ਉਧਾਰ ਵਿਆਜ (ਹਿਸਾਬ ਮਿਤੀ ਤੱਕ)',
      lineUdhaarTotalDue: 'e. ਕੁੱਲ ਉਧਾਰ ਬਕਾਇਆ (ਮੂਲ + ਵਿਆਜ)',
      lineAdjusted: 'f. ਫਸਲ ਵਿੱਚੋਂ ਉਧਾਰ ਕਟੌਤੀ (Fasal Adjust)',
      lineRemainingPayable: 'ਕਿਸਾਨ ਨੂੰ ਦੇਣਯੋਗ ਬਕਾਇਆ (Payable)',
      lineRemainingUdhaarDue: 'ਖਾਤੇ ਵਿੱਚ ਬਾਕੀ ਰਹਿੰਦਾ ਉਧਾਰ (Due)',
      interestBreakdownTitle: 'ਵਿਆਜ ਦਾ ਵੇਰਵਾ (ਹਿੱਸਿਆਂ ਅਨੁਸਾਰ)',
      saveDraft: 'ਡਰਾਫਟ ਸੰਭਾਲੋ',
      finalizeBtn: 'ਫਾਈਨਲ ਕਰੋ (Finalize)',
      reopenBtn: 'ਮੁੜ ਖੋਲ੍ਹੋ (Reopen)',
      payNowBtn: 'ਹੁਣੇ ਭੁਗਤਾਨ ਕਰੋ',
      printBtn: 'ਪ੍ਰਿੰਟ (A4)',
      lockedNotice: 'ਇਹ ਹਿਸਾਬ ਫਾਈਨਲ (ਲਾਕ) ਹੈ। ਸੋਧਣ ਲਈ "ਮੁੜ ਖੋਲ੍ਹੋ" ਦਬਾਓ।',
      wapsiCreatedNote: 'ਫਸਲ ਐਡਜਸਟ ਵਾਪਸੀ ਰਸੀਦ ਬਣੀ',
      totalPayableCard: 'ਕੁੱਲ ਦੇਣਯੋਗ (Payable)',
      totalAdjustedCard: 'ਕੁੱਲ ਉਧਾਰ ਐਡਜਸਟ',
      totalDueCard: 'ਕੁੱਲ ਬਾਕੀ ਉਧਾਰ (Due)',
      emptyList: 'ਕੋਈ ਹਿਸਾਬ ਰਿਕਾਰਡ ਦਰਜ ਨਹੀਂ ਹੈ',
      printTitle: 'ਕਿਸਾਨ ਫਾਈਨਲ ਹਿਸਾਬ ਪਰਚਾ',
      kisanDetails: 'ਕਿਸਾਨ ਵੇਰਵਾ',
      fatherName: 'ਪਿਤਾ ਦਾ ਨਾਮ',
      village: 'ਪਿੰਡ',
      mobile: 'ਮੋਬਾਈਲ',
      arhtiyaSign: 'ਦਸਤਖ਼ਤ ਆੜ੍ਹਤੀਆ',
      kisanSign: 'ਦਸਤਖ਼ਤ ਕਿਸਾਨ',
      needKisanWarning: 'ਪਹਿਲਾਂ ਕਿਸਾਨ ਚੁਣੋ।',
      partyBreakdownTitle: 'ਪਾਰਟੀ ਅਨੁਸਾਰ ਵੇਰਵਾ (ਮੁੱਖ ਤੇ ਜੁੜੀਆਂ ਪਾਰਟੀਆਂ)',
      partyCol: 'ਪਾਰਟੀ',
      relationCol: 'ਰਿਸ਼ਤਾ',
      balanceCol: 'ਬਕਾਇਆ',
    },
    roker: {
      title: 'ਰੋਕੜ ਅਤੇ ਕੈਸ਼ ਬੁੱਕ',
      accountsTitle: 'ਨਕਦ ਅਤੇ ਬੈਂਕ / UPI ਖਾਤੇ',
      accountName: 'ਖਾਤੇ ਦਾ ਨਾਮ',
      accountType: 'ਖਾਤੇ ਦੀ ਕਿਸਮ',
      cashAccount: 'ਨਕਦ (Cash)',
      bankUpiAccount: 'ਬੈਂਕ / UPI',
      accountOpeningBalance: 'ਸ਼ੁਰੂਆਤੀ ਬਕਾਇਆ (₹)',
      addAccount: 'ਨਵਾਂ ਬੈਂਕ / UPI ਖਾਤਾ',
      editAccount: 'ਖਾਤਾ ਸੋਧੋ',
      tabCashBook: 'ਰੋਕੜ / ਕੈਸ਼ ਬੁੱਕ',
      tabExpenseSummary: 'ਖਰਚਾ ਸਾਰ (Head-wise)',
      addVoucher: 'ਨਵਾਂ ਵਾਊਚਰ',
      editVoucher: 'ਵਾਊਚਰ ਸੋਧੋ',
      voucherNo: 'ਵਾਊਚਰ ਨੰ.',
      date: 'ਮਿਤੀ',
      fromDate: 'ਤੋਂ',
      toDate: 'ਤੱਕ',
      viewModeDay: 'ਦਿਨ ਅਨੁਸਾਰ',
      viewModeRange: 'ਮਿਤੀ ਰੇਂਜ',
      allAccounts: 'ਸਾਰੇ ਖਾਤੇ',
      account: 'ਖਾਤਾ',
      type: 'ਕਿਸਮ',
      receipt: 'ਜਮ੍ਹਾਂ (Receipt)',
      payment: 'ਖਰਚ / ਭੁਗਤਾਨ (Payment)',
      partyName: 'ਪਾਰਟੀ / ਵਿਅਕਤੀ ਦਾ ਨਾਮ',
      head: 'ਖਾਤਾ ਮੱਦ (Head)',
      customHead: 'ਹੋਰ ਨਵੀਂ ਮੱਦ (Custom)',
      customHeadPlaceholder: 'ਮੱਦ ਦਾ ਨਾਮ ਲਿਖੋ...',
      heads: {
        expense: 'ਆਮ ਖਰਚਾ',
        rent: 'ਕਿਰਾਇਆ',
        salary: 'ਤਨਖ਼ਾਹ',
        chai_pani: 'ਚਾਹ-ਪਾਣੀ',
        other: 'ਹੋਰ',
      },
      amount: 'ਰਕਮ (₹)',
      narration: 'ਵੇਰਵਾ (Narration)',
      openingBalanceCard: 'ਸ਼ੁਰੂਆਤੀ ਬਕਾਇਆ',
      receiptsCard: 'ਕੁੱਲ ਜਮ੍ਹਾਂ (Receipts)',
      paymentsCard: 'ਕੁੱਲ ਭੁਗਤਾਨ (Payments)',
      closingBalanceCard: 'ਆਖਰੀ ਬਕਾਇਆ (Closing)',
      runningBalance: 'ਚੱਲਦਾ ਬਕਾਇਆ',
      source: 'ਸਰੋਤ',
      manualVoucherSource: 'ਰੋਕੜ ਵਾਊਚਰ',
      sources: {
        kisan_payment: 'ਕਿਸਾਨ ਭੁਗਤਾਨ',
        labour_payment: 'ਮਜ਼ਦੂਰੀ ਭੁਗਤਾਨ',
        wapsi: 'ਉਧਾਰ ਵਾਪਸੀ',
        udhaar: 'ਉਧਾਰ ਦਿੱਤਾ',
        transport: 'ਟਰਾਂਸਪੋਰਟ (ਫਰਮ ਵੱਲੋਂ)',
      },
      dayCloseTitle: 'ਦਿਨ ਬੰਦ (Day Close)',
      expectedCash: 'ਕਿਤਾਬ ਮੁਤਾਬਕ ਨਕਦ',
      physicalCash: 'ਗੱਲੇ ਵਿੱਚ ਨਕਦ ਗਿਣਤੀ (₹)',
      difference: 'ਫ਼ਰਕ',
      lockDayBtn: 'ਦਿਨ ਬੰਦ ਤੇ ਲਾਕ ਕਰੋ',
      reopenDayBtn: 'ਦਿਨ ਮੁੜ ਖੋਲ੍ਹੋ',
      dayLockedBadge: 'ਦਿਨ ਲਾਕ ਹੈ',
      dayLockedWarning: 'ਇਹ ਮਿਤੀ ਡੇ-ਕਲੋਜ਼ ਰਾਹੀਂ ਲਾਕ ਹੈ। ਵਾਊਚਰ ਬਦਲਣ ਲਈ ਪਹਿਲਾਂ ਦਿਨ ਮੁੜ ਖੋਲ੍ਹੋ।',
      dayCloseRemarks: 'ਟਿੱਪਣੀ (ਵਿਕਲਪਿਕ)',
      expenseSummaryTitle: 'ਮੱਦ ਅਨੁਸਾਰ ਖਰਚਾ ਸਾਰ',
      voucherHeadsTitle: 'ਵਾਊਚਰ ਖਰਚਾ ਮੱਦ ਅਨੁਸਾਰ',
      allOutflowsTitle: 'ਕੁੱਲ ਨਕਦ / ਬੈਂਕ ਭੁਗਤਾਨ ਵੇਰਵਾ',
      entriesCount: 'ਐਂਟਰੀਆਂ',
      sharePct: 'ਹਿੱਸਾ %',
      totalExpense: 'ਕੁੱਲ ਖਰਚਾ',
      printDayBook: 'ਪ੍ਰਿੰਟ ਰੋਕੜ (A4)',
      printTitle: 'ਰੋਕੜ / ਕੈਸ਼ ਬੁੱਕ ਰਜਿਸਟਰ',
      emptyEntries: 'ਚੁਣੀ ਗਈ ਮਿਤੀ ਜਾਂ ਖਾਤੇ ਵਿੱਚ ਕੋਈ ਐਂਟਰੀ ਨਹੀਂ ਹੈ',
      emptyExpenses: 'ਇਸ ਮਿਤੀ ਰੇਂਜ ਵਿੱਚ ਕੋਈ ਖਰਚਾ ਦਰਜ ਨਹੀਂ ਹੈ',
      openModuleLink: 'ਮਾਡਿਊਲ ਖੋਲ੍ਹੋ',
    },
    dashboard: {
      todayHeading: 'ਅੱਜ ਦਾ ਹਾਲ',
      todayAamad: 'ਅੱਜ ਦੀ ਆਮਦ',
      todayBoli: 'ਅੱਜ ਦੀ ਬੋਲੀ',
      todayCommission: 'ਅੱਜ ਦੀ ਆੜ੍ਹਤ',
      todayPaymentsDone: 'ਅੱਜ ਕੀਤੇ ਭੁਗਤਾਨ',
      paymentPending: 'ਬਕਾਇਆ ਭੁਗਤਾਨ',
      todayUdhaarGiven: 'ਅੱਜ ਦਿੱਤਾ ਉਧਾਰ',
      todayWapsiReceived: 'ਅੱਜ ਮਿਲੀ ਵਾਪਸੀ',
      interestDue: 'ਬਕਾਇਆ ਵਿਆਜ',
      liftingPending: 'ਬਕਾਇਆ ਲਿਫਟਿੰਗ',
      cashBankBalance: 'ਨਕਦ / ਬੈਂਕ ਬਕਾਇਆ',
      cashLabel: 'ਨਕਦ',
      bankLabel: 'ਬੈਂਕ/UPI',
      seasonTotalsTitle: 'ਸੀਜ਼ਨ ਦੇ ਕੁੱਲ ਅੰਕੜੇ',
      seasonAamad: 'ਕੁੱਲ ਆਮਦ',
      seasonBoliSale: 'ਕੁੱਲ ਵਿਕਰੀ',
      seasonCommission: 'ਕੁੱਲ ਆੜ੍ਹਤ',
      seasonPaymentsDone: 'ਕੁੱਲ ਭੁਗਤਾਨ',
      seasonUdhaarTotalDue: 'ਕੁੱਲ ਉਧਾਰ + ਵਿਆਜ ਬਕਾਇਆ',
      seasonExpenses: 'ਕੁੱਲ ਖਰਚੇ',
      chartTitle: 'ਪਿਛਲੇ 7 ਦਿਨ: ਆਮਦ ਬਨਾਮ ਬੋਲੀ (ਕੁਇੰਟਲ)',
      chartAamad: 'ਆਮਦ (ਕੁਇੰ.)',
      chartBoli: 'ਬੋਲੀ (ਕੁਇੰ.)',
      quickActionsTitle: 'ਤੁਰੰਤ ਕਾਰਵਾਈਆਂ',
      qaAamad: '+ ਨਵੀਂ ਆਮਦ',
      qaBoli: '+ ਨਵੀਂ ਬੋਲੀ',
      qaPayment: '+ ਨਵਾਂ ਭੁਗਤਾਨ',
      qaUdhaar: '+ ਨਵਾਂ ਉਧਾਰ',
      qaWapsi: '+ ਨਵੀਂ ਵਾਪਸੀ',
      bags: 'ਬੋਰੀਆਂ',
      qtl: 'ਕੁਇੰ.',
      balanceBags: 'ਬਕਾਇਆ ਬੋਰੀਆਂ',
    },
    reports: {
      title: 'ਰਿਪੋਰਟਾਂ ਅਤੇ ਐਕਸਪੋਰਟ',
      selectReport: 'ਰਿਪੋਰਟ ਚੁਣੋ',
      fromDate: 'ਤੋਂ',
      toDate: 'ਤੱਕ',
      season: 'ਸੀਜ਼ਨ',
      crop: 'ਫਸਲ',
      kisan: 'ਕਿਸਾਨ',
      agency: 'ਏਜੰਸੀ / ਖਰੀਦਦਾਰ',
      allCrops: 'ਸਾਰੀਆਂ ਫਸਲਾਂ',
      allKisans: 'ਸਾਰੇ ਕਿਸਾਨ',
      allAgencies: 'ਸਾਰੀਆਂ ਏਜੰਸੀਆਂ',
      clearFilters: 'ਫਿਲਟਰ ਹਟਾਓ',
      exportExcel: 'Excel (.xlsx)',
      printA4: 'ਪ੍ਰਿੰਟ (A4)',
      totalsRow: 'ਕੁੱਲ ਜੋੜ',
      noRows: 'ਚੁਣੇ ਗਏ ਫਿਲਟਰਾਂ ਅਨੁਸਾਰ ਕੋਈ ਡੇਟਾ ਨਹੀਂ ਮਿਲਿਆ',
      filtersApplied: 'ਲਾਗੂ ਫਿਲਟਰ',
      reportNames: {
        daily_aamad_kharid: 'a. ਰੋਜ਼ਾਨਾ ਆਮਦ ਅਤੇ ਖਰੀਦ',
        crop_summary: 'b. ਫਸਲ ਅਨੁਸਾਰ ਸਾਰ',
        kisan_ledger: 'c. ਕਿਸਾਨ ਖਾਤਾ (ਉਧਾਰ, ਵਾਪਸੀ, ਵਿਆਜ)',
        udhaar_due_long_pending: 'd. ਉਧਾਰ ਬਕਾਇਆ ਤੇ ਲੰਬੇ ਸਮੇਂ ਤੋਂ ਬਕਾਇਆ ਕਿਸਾਨ',
        agency_boli_lifting: 'e. ਏਜੰਸੀ ਅਨੁਸਾਰ ਬੋਲੀ ਤੇ ਲਿਫਟਿੰਗ ਬਕਾਇਆ',
        bardana_stock: 'f. ਬਾਰਦਾਨਾ ਸਟਾਕ (ਕਿਸਾਨ ਅਨੁਸਾਰ)',
        labour_hisaab: 'g. ਮਜ਼ਦੂਰੀ ਹਿਸਾਬ (ਗਰੁੱਪ ਅਨੁਸਾਰ)',
        jform_payment_pending: 'h. ਜੇ-ਫਾਰਮ ਰਜਿਸਟਰ ਤੇ ਭੁਗਤਾਨ ਬਕਾਇਆ',
        commission_summary: 'i. ਆੜ੍ਹਤ (ਕਮਿਸ਼ਨ) ਸਾਰ',
        interest_report: 'j. ਵਿਆਜ ਰਿਪੋਰਟ (ਕਿਸਾਨ, ਮਹੀਨਾ, ਵਸੂਲੀ)',
        season_summary: 'k. ਸੀਜ਼ਨ ਅੰਤ ਸਾਰ (ਵਿਕਰੀ, ਆੜ੍ਹਤ, ਮੁਨਾਫ਼ਾ)',
      },
      col: {
        date: 'ਮਿਤੀ',
        slips: 'ਪਰਚੀਆਂ',
        bags: 'ਬੋਰੀਆਂ',
        oldBags: 'ਪੁਰਾਣੀਆਂ ਬੋਰੀਆਂ',
        newBags: 'ਨਵੀਆਂ ਬੋਰੀਆਂ',
        totalBags: 'ਕੁੱਲ ਬੋਰੀਆਂ',
        qtl: 'ਕੁਇੰਟਲ',
        boliCount: 'ਬੋਲੀਆਂ',
        kharidQtl: 'ਖਰੀਦ (ਕੁਇੰ.)',
        grossAmount: 'ਕੁੱਲ ਵਿਕਰੀ',
        commission: 'ਆੜ੍ਹਤ',
        netForKisan: 'ਸ਼ੁੱਧ ਰਕਮ',
        crop: 'ਫਸਲ',
        soldQtl: 'ਵਿਕੀ (ਕੁਇੰ.)',
        unsoldQtl: 'ਅਣਵਿਕੀ (ਕੁਇੰ.)',
        avgRate: 'ਔਸਤ ਰੇਟ',
        liftedQtl: 'ਲਿਫਟ (ਕੁਇੰ.)',
        liftedBags: 'ਲਿਫਟ ਬੋਰੀਆਂ',
        pendingQtl: 'ਬਕਾਇਆ (ਕੁਇੰ.)',
        pendingBags: 'ਬਕਾਇਆ ਬੋਰੀਆਂ',
        code: 'ਕੋਡ',
        kisan: 'ਕਿਸਾਨ',
        village: 'ਪਿੰਡ',
        mobile: 'ਮੋਬਾਈਲ',
        aadhaar: 'ਆਧਾਰ ਨੰ.',
        totalUdhaar: 'ਕੁੱਲ ਉਧਾਰ',
        totalWapsi: 'ਕੁੱਲ ਵਾਪਸੀ',
        principalDue: 'ਮੂਲ ਬਕਾਇਆ',
        interestDue: 'ਵਿਆਜ ਬਕਾਇਆ',
        totalDue: 'ਕੁੱਲ ਬਕਾਇਆ',
        lastWapsiDate: 'ਆਖਰੀ ਵਾਪਸੀ',
        daysSinceWapsi: 'ਬਕਾਇਆ ਦਿਨ',
        agency: 'ਏਜੰਸੀ / ਖਰੀਦਦਾਰ',
        agencyType: 'ਕਿਸਮ',
        issuedBags: 'ਜਾਰੀ ਬੋਰੀਆਂ',
        returnedBags: 'ਵਾਪਸੀ ਬੋਰੀਆਂ',
        balanceBags: 'ਕੁੱਲ ਬਕਾਇਆ',
        oldBalance: 'ਪੁਰਾਣਾ ਬਕਾਇਆ',
        newBalance: 'ਨਵਾਂ ਬਕਾਇਆ',
        labourGroup: 'ਲੇਬਰ ਗਰੁੱਪ',
        workCount: 'ਕੰਮ ਐਂਟਰੀਆਂ',
        totalWork: 'ਕੁੱਲ ਕੰਮ ਰਕਮ',
        totalPaid: 'ਕੁੱਲ ਭੁਗਤਾਨ',
        balanceDue: 'ਬਕਾਇਆ',
        jformNo: 'ਜੇ-ਫਾਰਮ ਨੰ.',
        rate: 'ਰੇਟ',
        paidAmount: 'ਭੁਗਤਾਨ ਹੋਇਆ',
        pendingAmount: 'ਬਕਾਇਆ ਭੁਗਤਾਨ',
        status: 'ਸਥਿਤੀ',
        commRate: 'ਆੜ੍ਹਤ ਦਰ',
        interestAccrued: 'ਕੁੱਲ ਬਣਿਆ ਵਿਆਜ',
        interestRecovered: 'ਵਸੂਲ ਵਿਆਜ',
        month: 'ਮਹੀਨਾ',
        particulars: 'ਵੇਰਵਾ',
        countQty: 'ਗਿਣਤੀ / ਮਾਤਰਾ',
        amount: 'ਰਕਮ (₹)',
        eventType: 'ਕਿਸਮ',
        details: 'ਵੇਰਵਾ',
        udhaarIn: 'ਉਧਾਰ (+)',
        wapsiOut: 'ਵਾਪਸੀ (-)',
        runningPrincipal: 'ਬਾਕੀ ਮੂਲ',
        paidToInterest: 'ਵਿਆਜ ਕੱਟਿਆ',
        paidToPrincipal: 'ਮੂਲ ਕੱਟਿਆ',
        party: 'ਪਾਰਟੀ',
        relation: 'ਰਿਸ਼ਤਾ',
        saleAmount: 'ਸ਼ੁੱਧ ਰਕਮ',
        balance: 'ਬਕਾਇਆ',
      },
      partyBreakdownTitle: 'ਪਾਰਟੀ ਅਨੁਸਾਰ ਵਿਕਰੀ ਤੇ ਭੁਗਤਾਨ ਵੇਰਵਾ',
      interestKisanTitle: 'ਕਿਸਾਨ ਅਨੁਸਾਰ ਵਿਆਜ ਵੇਰਵਾ',
      interestMonthTitle: 'ਮਹੀਨਾਵਾਰ ਵਿਆਜ ਵੇਰਵਾ',
      seasonMetrics: {
        grossSale: 'ਕੁੱਲ ਫਸਲ ਵਿਕਰੀ (Gross Sale)',
        commissionEarned: 'ਕੁੱਲ ਆੜ੍ਹਤ ਕਮਾਈ (Commission)',
        udhaarGiven: 'ਉਧਾਰ ਦਿੱਤਾ ਗਿਆ (ਮਿਆਦ ਦੌਰਾਨ)',
        udhaarRecovered: 'ਵਾਪਸੀ ਪ੍ਰਾਪਤ (ਮਿਆਦ ਦੌਰਾਨ)',
        interestAccrued: 'ਕੁੱਲ ਬਣਿਆ ਵਿਆਜ',
        interestRecovered: 'ਵਸੂਲ ਹੋਇਆ ਵਿਆਜ',
        voucherExpenses: 'ਰੋਕੜ ਵਾਊਚਰ ਖਰਚੇ',
        labourCost: 'ਮਜ਼ਦੂਰੀ ਖਰਚ (Work)',
        transportFirmPaid: 'ਟਰਾਂਸਪੋਰਟ ਖਰਚ (ਫਰਮ ਵੱਲੋਂ)',
        totalOperatingExpenses: 'ਕੁੱਲ ਖਰਚੇ (ਵਾਊਚਰ + ਟਰਾਂਸਪੋਰਟ)',
        estimatedProfit: 'ਅੰਦਾਜ਼ਨ ਸ਼ੁੱਧ ਮੁਨਾਫ਼ਾ (ਆੜ੍ਹਤ + ਵਿਆਜ - ਖਰਚੇ)',
      },
    },
    pdfShare: {
      downloadPdf: 'PDF',
      shareWhatsApp: 'WhatsApp',
      generatingPdf: 'PDF ਬਣ ਰਿਹਾ ਹੈ...',
      templatesTitle: 'WhatsApp ਸੁਨੇਹਾ ਟੈਂਪਲੇਟ (ਗੁਰਮੁਖੀ)',
      templatesSubtitle: 'ਹਰ ਪਰਚੀ ਜਾਂ ਰਸੀਦ ਨਾਲ ਭੇਜੇ ਜਾਣ ਵਾਲੇ ਸੁਨੇਹੇ ਨੂੰ ਆਪਣੀ ਮਰਜ਼ੀ ਅਨੁਸਾਰ ਬਦਲੋ।',
      placeholdersLabel: 'ਉਪਲਬਧ ਕੋਡ',
      resetDefaults: 'ਡਿਫਾਲਟ ਵਾਪਸ ਕਰੋ',
      docLabels: {
        aamad: 'ਆਮਦ ਪਰਚੀ',
        boli: 'ਬੋਲੀ / ਜੇ-ਫਾਰਮ',
        payment: 'ਕਿਸਾਨ ਭੁਗਤਾਨ',
        wapsi: 'ਉਧਾਰ ਵਾਪਸੀ ਰਸੀਦ',
        hisaab: 'ਕਿਸਾਨ ਫਾਈਨਲ ਹਿਸਾਬ',
        ledger: 'ਕਿਸਾਨ ਖਾਤਾ ਸਟੇਟਮੈਂਟ',
        report: 'ਰਿਪੋਰਟ',
        reminder: 'ਉਧਾਰ ਯਾਦ-ਦਹਾਨੀ',
      },
      aamadSlipTitle: 'ਆਮਦ ਪਰਚੀ (Aamad Slip)',
      boliSlipTitle: 'ਬੋਲੀ ਪਰਚੀ (Boli Slip)',
      jformSlipTitle: 'ਜੇ-ਫਾਰਮ ਪਰਚੀ (J-Form)',
      paymentSlipTitle: 'ਕਿਸਾਨ ਭੁਗਤਾਨ ਰਸੀਦ (Payment Slip)',
      wapsiReceiptTitle: 'ਉਧਾਰ ਵਾਪਸੀ ਰਸੀਦ (Wapsi Receipt)',
      ledgerStatementTitle: 'ਕਿਸਾਨ ਉਧਾਰ ਖਾਤਾ ਸਟੇਟਮੈਂਟ',
      generatedOn: 'ਤਿਆਰ ਮਿਤੀ',
    },
    reminders: {
      title: 'ਉਧਾਰ ਯਾਦ-ਦਹਾਨੀ (WhatsApp)',
      subtitle: 'ਘੱਟੋ-ਘੱਟ ਬਕਾਏ ਤੋਂ ਵੱਧ ਵਾਲੇ ਕਿਸਾਨਾਂ ਨੂੰ ਇੱਕ ਕਲਿੱਕ ਨਾਲ ਖਾਤਾ PDF ਤੇ ਸੁਨੇਹਾ ਭੇਜੋ।',
      minDueLabel: 'ਘੱਟੋ-ਘੱਟ ਬਕਾਇਆ (₹)',
      asOnDateLabel: 'ਮਿਤੀ ਤੱਕ ਹਿਸਾਬ',
      searchPlaceholder: 'ਕਿਸਾਨ, ਕੋਡ, ਪਿੰਡ ਜਾਂ ਮੋਬਾਈਲ ਖੋਜੋ...',
      totalKisansCard: 'ਕੁੱਲ ਕਿਸਾਨ',
      totalPrincipalCard: 'ਮੂਲ ਬਕਾਇਆ',
      totalInterestCard: 'ਵਿਆਜ ਬਕਾਇਆ',
      totalDueCard: 'ਕੁੱਲ ਬਕਾਇਆ',
      sendWhatsApp: 'WhatsApp ਭੇਜੋ',
      downloadLedgerPdf: 'ਖਾਤਾ PDF',
      noMobileWarning: 'ਮੋਬਾਈਲ ਨੰਬਰ ਦਰਜ ਨਹੀਂ',
      emptyTitle: 'ਕੋਈ ਬਕਾਇਆ ਕਿਸਾਨ ਨਹੀਂ ਮਿਲਿਆ',
      emptyDesc: 'ਚੁਣੇ ਗਏ ਘੱਟੋ-ਘੱਟ ਬਕਾਏ ਤੋਂ ਉੱਪਰ ਕੋਈ ਕਿਸਾਨ ਨਹੀਂ ਹੈ।',
      templatePreviewTitle: 'ਵਰਤਿਆ ਜਾਣ ਵਾਲਾ ਯਾਦ-ਦਹਾਨੀ ਟੈਂਪਲੇਟ (ਫਰਮ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਬਦਲੋ)',
      daysPending: 'ਦਿਨ ਬਕਾਇਆ',
      lastWapsi: 'ਆਖਰੀ ਵਾਪਸੀ',
    },
    seasonUi: {
      seasonLabel: 'ਸੀਜ਼ਨ',
      activeBadge: 'ਚਾਲੂ',
      closedBadge: 'ਬੰਦ',
      closedBanner: 'ਇਹ ਸੀਜ਼ਨ ਬੰਦ ਹੈ (ਸਿਰਫ਼ ਪੜ੍ਹਨ ਅਤੇ ਰਿਪੋਰਟਾਂ ਲਈ) — ਨਵੀਂ ਐਂਟਰੀ ਜਾਂ ਬਦਲਾਅ ਨਹੀਂ ਹੋ ਸਕਦਾ।',
      switchToActive: 'ਚਾਲੂ ਸੀਜ਼ਨ ਖੋਲ੍ਹੋ',
      readOnlyBlocked: 'ਬੰਦ ਸੀਜ਼ਨ ਵਿੱਚ ਬਦਲਾਅ ਦੀ ਇਜਾਜ਼ਤ ਨਹੀਂ ਹੈ। ਪਹਿਲਾਂ ਚਾਲੂ ਸੀਜ਼ਨ ਚੁਣੋ ਜਾਂ ਮਾਲਕ ਵੱਲੋਂ ਸੀਜ਼ਨ ਮੁੜ ਖੋਲ੍ਹੋ।',
    },
    backupPage: {
      title: 'ਬੈਕਅੱਪ, ਸੀਜ਼ਨ ਬੰਦ ਅਤੇ Android ਇੰਸਟਾਲ',
      subtitle: 'ਸਾਰੀਆਂ ਫਰਮਾਂ ਦਾ JSON ਬੈਕਅੱਪ ਲਓ, ਸੀਜ਼ਨ ਬੰਦ ਕਰਕੇ ਅਗਲੇ ਸਾਲ ਬਕਾਏ ਅੱਗੇ ਤੋਰੋ, ਅਤੇ ਫ਼ੋਨ ਵਿੱਚ ਐਪ ਇੰਸਟਾਲ ਕਰੋ।',
      tabBackup: 'ਬੈਕਅੱਪ / ਰੀਸਟੋਰ',
      tabSeasonClose: 'ਸੀਜ਼ਨ ਬੰਦ (Close)',
      tabAndroidInstall: 'Android ਐਪ + HTTPS',
      lastBackupLabel: 'ਆਖਰੀ ਬੈਕਅੱਪ',
      neverBackedUp: 'ਅਜੇ ਤੱਕ ਕੋਈ ਬੈਕਅੱਪ ਨਹੀਂ ਲਿਆ ਗਿਆ',
      daysAgo: 'ਦਿਨ ਪਹਿਲਾਂ',
      staleBannerNoBackup: 'ਸੁਰੱਖਿਆ ਚੇਤਾਵਨੀ: ਅਜੇ ਤੱਕ ਕੋਈ ਬੈਕਅੱਪ ਨਹੀਂ ਲਿਆ ਗਿਆ। ਆਪਣਾ ਡਾਟਾ ਸੁਰੱਖਿਅਤ ਕਰਨ ਲਈ ਹੁਣੇ JSON ਬੈਕਅੱਪ ਡਾਊਨਲੋਡ ਕਰੋ।',
      staleBannerOverdue: 'ਚੇਤਾਵਨੀ: ਆਖਰੀ ਬੈਕਅੱਪ ਲਏ ਨੂੰ 7 ਦਿਨਾਂ ਤੋਂ ਵੱਧ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ। ਹੁਣੇ ਤਾਜ਼ਾ ਬੈਕਅੱਪ ਡਾਊਨਲੋਡ ਕਰੋ।',
      backupNowBtn: 'ਹੁਣੇ ਬੈਕਅੱਪ ਲਓ',
      exportCardTitle: 'ਪੂਰਾ JSON ਬੈਕਅੱਪ ਡਾਊਨਲੋਡ ਕਰੋ (ਸਾਰੀਆਂ ਫਰਮਾਂ)',
      exportCardDesc: 'ਇਹ ਸਾਰੀਆਂ ਫਰਮਾਂ, ਕਿਸਾਨਾਂ, ਬੋਲੀ, ਭੁਗਤਾਨ, ਉਧਾਰ, ਰੋਕੜ ਅਤੇ ਸੀਜ਼ਨ ਡਾਟਾ ਨੂੰ ਇੱਕ ਫਾਈਲ ਵਿੱਚ ਸੰਭਾਲਦਾ ਹੈ।',
      exportBtn: 'JSON ਬੈਕਅੱਪ ਡਾਊਨਲੋਡ ਕਰੋ',
      exportSuccess: 'ਬੈਕਅੱਪ ਫਾਈਲ ਸਫਲਤਾਪੂਰਵਕ ਡਾਊਨਲੋਡ ਹੋ ਗਈ ਹੈ।',
      importCardTitle: 'ਬੈਕਅੱਪ ਫਾਈਲ ਇੰਪੋਰਟ (ਰੀਸਟੋਰ) ਕਰੋ',
      importCardDesc: 'ਪਹਿਲਾਂ ਫਾਈਲ ਦੀ ਜਾਂਚ ਹੋਵੇਗੀ, ਫਿਰ ਤੁਸੀਂ ਮੌਜੂਦਾ ਡਾਟਾ ਵਿੱਚ ਰਲਾਉਣਾ (Merge) ਜਾਂ ਬਦਲਣਾ (Replace) ਚੁਣ ਸਕਦੇ ਹੋ।',
      chooseJsonFile: 'JSON ਬੈਕਅੱਪ ਫਾਈਲ ਚੁਣੋ',
      validatingFile: 'ਫਾਈਲ ਦੀ ਜਾਂਚ ਹੋ ਰਹੀ ਹੈ...',
      validationSuccess: 'ਫਾਈਲ ਬਿਲਕੁਲ ਸਹੀ ਹੈ — ਇੰਪੋਰਟ ਲਈ ਤਿਆਰ।',
      validationFailed: 'ਗਲਤ ਬੈਕਅੱਪ ਫਾਈਲ',
      firmsCountLabel: 'ਫਰਮਾਂ',
      totalRecordsLabel: 'ਕੁੱਲ ਰਿਕਾਰਡ',
      exportedAtLabel: 'ਬੈਕਅੱਪ ਮਿਤੀ',
      importModeLabel: 'ਇੰਪੋਰਟ ਕਰਨ ਦਾ ਤਰੀਕਾ ਚੁਣੋ',
      mergeTitle: 'ਰਲਾਓ (Merge)',
      mergeDesc: 'ਮੌਜੂਦਾ ਡਾਟਾ ਸੁਰੱਖਿਅਤ ਰਹੇਗਾ; ਨਵੇਂ ਤੇ ਤਾਜ਼ਾ ਰਿਕਾਰਡ ਸ਼ਾਮਲ ਹੋਣਗੇ।',
      replaceTitle: 'ਬਦਲੋ (Replace)',
      replaceDesc: 'ਸਾਰਾ ਮੌਜੂਦਾ ਡਾਟਾ ਸਾਫ਼ ਕਰਕੇ ਸਿਰਫ਼ ਬੈਕਅੱਪ ਫਾਈਲ ਵਾਲਾ ਡਾਟਾ ਰੱਖੇਗਾ।',
      confirmImportBtn: 'ਪੱਕਾ ਇੰਪੋਰਟ ਕਰੋ',
      importingBtn: 'ਇੰਪੋਰਟ ਹੋ ਰਿਹਾ ਹੈ...',
      importDoneSuccess: 'ਬੈਕਅੱਪ ਸਫਲਤਾਪੂਰਵਕ ਇੰਪੋਰਟ ਹੋ ਗਿਆ ਹੈ।',
      clearSelectedFile: 'ਫਾਈਲ ਹਟਾਓ',
      includePhotosExportLabel: 'ਕਿਸਾਨਾਂ ਦੀਆਂ ਫੋਟੋਆਂ ਸ਼ਾਮਲ ਕਰੋ',
      includePhotosImportLabel: 'ਫੋਟੋਆਂ ਵੀ ਰੀਸਟੋਰ ਕਰੋ',
      photoStorageTitle: 'ਕਿਸਾਨ ਫੋਟੋ ਸਟੋਰੇਜ (ਸਾਰੀਆਂ ਫਰਮਾਂ)',
      photoStorageCount: 'ਫੋਟੋਆਂ',
      photosInBackupLabel: 'ਬੈਕਅੱਪ ਵਿੱਚ ਫੋਟੋਆਂ',
      ownerOnlyBadge: 'ਸਿਰਫ਼ ਮਾਲਕ ਲਈ (Owner Only)',
      ownerConfirmLabel: 'ਮੈਂ ਫਰਮ ਦਾ ਮਾਲਕ ਹਾਂ ਅਤੇ ਸੀਜ਼ਨ ਬੰਦ / ਮੁੜ-ਖੋਲ੍ਹਣ ਦੀ ਪੁਸ਼ਟੀ ਕਰਦਾ ਹਾਂ।',
      ownerRequiredMsg: 'ਕਿਰਪਾ ਕਰਕੇ ਪਹਿਲਾਂ ਮਾਲਕ ਦੀ ਪੁਸ਼ਟੀ ਵਾਲਾ ਬਕਸਾ ਚੁਣੋ।',
      seasonsListTitle: 'ਫਰਮ ਦੇ ਸੀਜ਼ਨ',
      checklistTitle: 'ਸੀਜ਼ਨ ਬੰਦ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਜਾਂਚ (Checklist)',
      checklistSubtitle: 'ਬਕਾਇਆ ਕੰਮਾਂ ਦੀ ਚੇਤਾਵਨੀ ਦੇਖੋ — ਜੇ ਚਾਹੋ ਤਾਂ ਚੇਤਾਵਨੀ ਦੇ ਬਾਵਜੂਦ ਸੀਜ਼ਨ ਬੰਦ ਕਰ ਸਕਦੇ ਹੋ।',
      chkHisaab: 'ਅਧੂਰੇ / ਬਕਾਇਆ ਕਿਸਾਨ ਹਿਸਾਬ',
      chkHisaabDetail: 'ਡਰਾਫਟ ਹਿਸਾਬ ਜਾਂ ਬਿਨਾਂ ਫਾਈਨਲ ਹਿਸਾਬ ਵਾਲੇ ਕਿਸਾਨ',
      chkPayments: 'ਬਕਾਇਆ ਕਿਸਾਨ ਭੁਗਤਾਨ',
      chkPaymentsDetail: 'ਅਧੂਰੇ ਭੁਗਤਾਨ ਵਾਲੀਆਂ ਬੋਲੀਆਂ',
      chkLifting: 'ਬਕਾਇਆ ਲਿਫਟਿੰਗ',
      chkLiftingDetail: 'ਅਧੂਰੀ ਲਿਫਟਿੰਗ ਵਾਲੀਆਂ ਬੋਲੀਆਂ',
      chkDayClose: 'ਖੁੱਲ੍ਹੇ ਦਿਨ (Day-Close ਬਾਕੀ)',
      chkDayCloseDetail: 'ਰੋਕੜ ਲੈਣ-ਦੇਣ ਵਾਲੀਆਂ ਤਾਰੀਖਾਂ ਜੋ ਬੰਦ ਨਹੀਂ ਹੋਈਆਂ',
      statusClear: 'ਸਭ ਮੁਕੰਮਲ',
      statusWarn: 'ਚੇਤਾਵਨੀ',
      warnProceedNote: 'ਉੱਪਰ ਦਿੱਤੇ ਬਕਾਏ ਹੋਣ ਦੇ ਬਾਵਜੂਦ ਤੁਸੀਂ ਸੀਜ਼ਨ ਬੰਦ ਕਰ ਸਕਦੇ ਹੋ। ਬੰਦ ਕਰਨ ਵੇਲੇ ਆਪਣੇ-ਆਪ JSON ਬੈਕਅੱਪ ਡਾਊਨਲੋਡ ਹੋਵੇਗਾ।',
      closeDateLabel: 'ਸੀਜ਼ਨ ਬੰਦ ਕਰਨ ਦੀ ਮਿਤੀ',
      nextSeasonLabel: 'ਅਗਲਾ ਨਵਾਂ ਸੀਜ਼ਨ',
      nextStartDateLabel: 'ਨਵੇਂ ਸੀਜ਼ਨ ਦੀ ਸ਼ੁਰੂਆਤ ਮਿਤੀ',
      carryForwardTitle: 'ਅਗਲੇ ਸੀਜ਼ਨ ਵਿੱਚ ਅੱਗੇ ਜਾਣ ਵਾਲੇ ਕਿਸਾਨ ਬਕਾਏ (Carry-Forward Preview)',
      carryForwardEmpty: 'ਕਿਸੇ ਕਿਸਾਨ ਦਾ ਕੋਈ ਉਧਾਰ ਬਕਾਇਆ ਨਹੀਂ ਹੈ।',
      openingInterestCol: 'ਪਿਛਲਾ ਬਕਾਇਆ ਵਿਆਜ',
      noInterestNote: 'ਵਿਆਜ ਬਕਾਏ ਉੱਤੇ ਅੱਗੇ ਵਿਆਜ ਨਹੀਂ ਲੱਗੇਗਾ; ਸਿਰਫ਼ ਮੂਲ ਬਕਾਇਆ ਨਵਾਂ ਸ਼ੁਰੂਆਤੀ ਬਕਾਇਆ ਬਣੇਗਾ।',
      closeSeasonBtn: 'ਬੈਕਅੱਪ ਲਓ ਅਤੇ ਸੀਜ਼ਨ ਬੰਦ ਕਰੋ',
      closingBtn: 'ਸੀਜ਼ਨ ਬੰਦ ਹੋ ਰਿਹਾ ਹੈ...',
      seasonClosedSuccess: 'ਸੀਜ਼ਨ ਬੰਦ ਹੋ ਗਿਆ ਹੈ, ਬੈਕਅੱਪ ਡਾਊਨਲੋਡ ਹੋ ਗਿਆ ਹੈ, ਅਤੇ ਨਵਾਂ ਸੀਜ਼ਨ ਸ਼ੁਰੂ ਹੋ ਗਿਆ ਹੈ।',
      reopenSeasonBtn: 'ਸੀਜ਼ਨ ਮੁੜ ਖੋਲ੍ਹੋ (Reopen)',
      reopeningBtn: 'ਖੁੱਲ੍ਹ ਰਿਹਾ ਹੈ...',
      seasonReopenedSuccess: 'ਸੀਜ਼ਨ ਸਫਲਤਾਪੂਰਵਕ ਮੁੜ ਖੋਲ੍ਹਿਆ ਗਿਆ ਹੈ।',
      androidTitle: 'Android ਫ਼ੋਨ ਵਿੱਚ ਮੰਡੀ ਖਾਤਾ ਐਪ ਇੰਸਟਾਲ ਕਰੋ',
      androidSubtitle: 'ਇੰਟਰਨੈੱਟ ਤੋਂ ਬਿਨਾਂ (Offline) ਵਰਤੋਂ ਲਈ ਆਪਣੇ ਫ਼ੋਨ ਦੀ ਹੋਮ ਸਕ੍ਰੀਨ ਤੇ ਸ਼ਾਮਲ ਕਰੋ।',
      alreadyInstalledBadge: 'ਐਪ ਇੰਸਟਾਲ ਹੈ (Standalone)',
      installedDesc: 'ਮੰਡੀ ਖਾਤਾ ਤੁਹਾਡੇ ਡਿਵਾਈਸ ਤੇ ਪੂਰੀ ਤਰ੍ਹਾਂ ਇੰਸਟਾਲ ਹੈ ਅਤੇ ਆਫਲਾਈਨ ਕੰਮ ਕਰਨ ਲਈ ਤਿਆਰ ਹੈ।',
      installNowBtn: 'ਐਪ ਇੰਸਟਾਲ ਕਰੋ (Install App)',
      chromeManualTitle: 'Android Chrome ਵਿੱਚ ਹੱਥੀਂ ਇੰਸਟਾਲ ਕਰਨ ਦਾ ਤਰੀਕਾ:',
      chromeManualSteps: [
        '1. Android ਫ਼ੋਨ ਵਿੱਚ HTTPS ਲਿੰਕ Google Chrome ਵਿੱਚ ਖੋਲ੍ਹੋ।',
        '2. ਉੱਪਰ ਸੱਜੇ ਪਾਸੇ ਤਿੰਨ ਬਿੰਦੀਆਂ (⋮) ਵਾਲੇ ਮੀਨੂ ਤੇ ਟੈਪ ਕਰੋ।',
        '3. "Install app" ਜਾਂ "Add to Home screen" ਚੁਣੋ ਅਤੇ Install ਤੇ ਦਬਾਓ।',
      ],
      iosManualTitle: 'iPhone / iPad Safari ਵਿੱਚ:',
      iosManualSteps: [
        '1. ਹੇਠਾਂ Share ਬਟਨ ਤੇ ਟੈਪ ਕਰੋ।',
        '2. "Add to Home Screen" ਚੁਣੋ।',
      ],
      httpsGuideTitle: 'HTTPS ਉੱਤੇ Deploy ਕਰਨ ਦੇ ਕਦਮ (Android PWA ਲਈ ਜ਼ਰੂਰੀ)',
      httpsGuideSteps: [
        '1. ਪ੍ਰੋਜੈਕਟ ਫੋਲਡਰ ਵਿੱਚ "npm run build" ਚਲਾਓ ਤਾਂ ਜੋ "dist/" ਫੋਲਡਰ ਤਿਆਰ ਹੋ ਜਾਵੇ (ਜਿਸ ਵਿੱਚ manifest, icons ਅਤੇ sw.js ਸ਼ਾਮਲ ਹਨ)।',
        '2. Vercel, Netlify, Cloudflare Pages, ਜਾਂ Firebase Hosting ਤੇ "dist/" ਫੋਲਡਰ (ਜਾਂ Git ਰਿਪੋ) Deploy ਕਰੋ — ਇਹ ਸਾਰੇ ਮੁਫ਼ਤ ਵਿੱਚ HTTPS ਦਿੰਦੇ ਹਨ।',
        '3. ਆਪਣੇ ਖੁਦ ਦੇ ਸਰਵਰ (Nginx/VPS) ਲਈ Let’s Encrypt (Certbot) ਨਾਲ SSL/HTTPS ਸਰਟੀਫਿਕੇਟ ਲਗਾਓ ਅਤੇ "dist/" ਦੀਆਂ ਸਟੈਟਿਕ ਫਾਈਲਾਂ ਸਰਵ ਕਰੋ।',
        '4. ਤਿਆਰ HTTPS URL ਨੂੰ Android Chrome ਵਿੱਚ ਖੋਲ੍ਹੋ, ਇੰਸਟਾਲ ਬਟਨ ਦਬਾਓ — ਸਾਰਾ ਡਾਟਾ ਫ਼ੋਨ ਦੇ IndexedDB ਵਿੱਚ ਸੁਰੱਖਿਅਤ ਰਹੇਗਾ।',
      ],
      manifestCheckTitle: 'PWA ਤਿਆਰੀ ਜਾਂਚ',
    },
    quickAamad: {
      title: 'ਤੇਜ਼ ਆਮਦ (ਬਲਕ ਐਂਟਰੀ)',
      subtitle: 'ਸਪ੍ਰੈੱਡਸ਼ੀਟ ਵਾਂਗ ਕਈ ਕਿਸਾਨਾਂ ਦੀ ਆਮਦ ਇੱਕੋ ਵਾਰ ਦਰਜ ਕਰੋ। Tab / Enter ਨਾਲ ਅਗਲੇ ਖਾਨੇ ਵਿੱਚ ਜਾਓ।',
      dateLabel: 'ਆਮਦ ਮਿਤੀ',
      addRow: '+ ਕਤਾਰ ਸ਼ਾਮਲ ਕਰੋ',
      clearGrid: 'ਸਾਰਾ ਸਾਫ਼ ਕਰੋ',
      saveAll: 'ਸਭ ਸੰਭਾਲੋ',
      savingAll: 'ਸੰਭਾਲਿਆ ਜਾ ਰਿਹਾ ਹੈ...',
      draftSavedBadge: 'ਡਰਾਫਟ ਸੁਰੱਖਿਅਤ ਹੈ',
      kisanCol: 'ਕਿਸਾਨ (ਨਾਮ / ਕੋਡ / ਪਿੰਡ)',
      cropCol: 'ਫਸਲ',
      bagsCol: 'ਬੋਰੀਆਂ',
      oldBagsCol: 'ਪੁਰਾਣੀਆਂ',
      newBagsCol: 'ਨਵੀਆਂ (ਜੂਟ)',
      totalBagsCol: 'ਕੁੱਲ ਬੋਰੀਆਂ',
      weightCol: 'ਵਜ਼ਨ (ਕੁਇੰ.)',
      rateCol: 'ਰੇਟ (₹/ਕੁਇੰ.)',
      amountCol: 'ਰਕਮ (₹)',
      totalAmountLabel: 'ਕੁੱਲ ਰਕਮ',
      autoTag: 'ਆਟੋ',
      qualityCol: 'ਗੁਣਵੱਤਾ ਨੋਟ',
      searchKisanPlaceholder: 'ਕਿਸਾਨ ਖੋਜੋ...',
      noMatchText: 'ਕੋਈ ਕਿਸਾਨ ਨਹੀਂ ਮਿਲਿਆ',
      newKisanBtn: '+ ਨਵਾਂ ਕਿਸਾਨ',
      newKisanTitle: 'ਨਵਾਂ ਕਿਸਾਨ ਤੁਰੰਤ ਸ਼ਾਮਲ ਕਰੋ',
      newKisanSave: 'ਕਿਸਾਨ ਸੰਭਾਲੋ',
      totalRowsLabel: 'ਤਿਆਰ ਕਤਾਰਾਂ',
      invalidRowsWarn: 'ਅਧੂਰੀਆਂ / ਗਲਤ ਕਤਾਰਾਂ',
      missingKisanErr: 'ਕਿਸਾਨ ਚੁਣੋ',
      missingQtyErr: 'ਬੋਰੀਆਂ ਜਾਂ ਵਜ਼ਨ > 0 ਭਰੋ',
      fixInvalidRowsErr: 'ਲਾਲ ਰੰਗ ਵਾਲੀਆਂ ਅਧੂਰੀਆਂ ਕਤਾਰਾਂ ਠੀਕ ਕਰੋ ਜਾਂ ਖਾਲੀ ਕਰੋ।',
      noValidRowsErr: 'ਸੰਭਾਲਣ ਲਈ ਘੱਟੋ-ਘੱਟ 1 ਸਹੀ ਕਤਾਰ ਭਰੋ।',
      savedBatchTitle: 'ਆਮਦ ਪਰਚੀਆਂ ਸਫਲਤਾਪੂਰਵਕ ਬਣ ਗਈਆਂ',
      savedBatchSubtitle: 'ਤੁਸੀਂ ਹੇਠਾਂ ਦਿੱਤੀਆਂ ਪਰਚੀਆਂ ਪ੍ਰਿੰਟ ਜਾਂ WhatsApp ਕਰ ਸਕਦੇ ਹੋ, ਜਾਂ ਅਗਲਾ ਬੈਚ ਸ਼ੁਰੂ ਕਰੋ।',
      printSlip: 'ਪ੍ਰਿੰਟ',
      pdfSlip: 'PDF',
      whatsappSlip: 'WhatsApp',
      printAllSlips: 'ਸਭ ਪਰਚੀਆਂ ਪ੍ਰਿੰਟ ਕਰੋ (A4)',
      dismissResults: 'ਬੰਦ ਕਰੋ',
      keyboardHint: 'ਟਿੱਪ: Tab ਜਾਂ Enter ਨਾਲ ਅਗਲੇ ਖਾਨੇ ਵਿੱਚ ਜਾਓ',
    },
    quickBoli: {
      title: 'ਤੇਜ਼ ਬੋਲੀ (ਬਲਕ ਐਂਟਰੀ)',
      subtitle: 'ਇੱਕੋ ਵਾਰ ਕਈ ਬੋਲੀਆਂ ਅਤੇ ਜੇ-ਫਾਰਮ ਬਣਾਓ — ਤੇਜ਼ ਐਂਟਰੀ ਗ੍ਰਿਡ।',
      dateLabel: 'ਬੋਲੀ ਦੀ ਮਿਤੀ',
      topBuyerLabel: 'ਏਜੰਸੀ / ਖਰੀਦਦਾਰ (ਸਭ ਕਤਾਰਾਂ ਲਈ)',
      selectBuyerPlaceholder: 'ਖਰੀਦਦਾਰ ਚੁਣੋ...',
      addRow: '+ ਕਤਾਰ ਜੋੜੋ',
      clearGrid: 'ਸਾਫ਼ ਕਰੋ',
      saveAll: 'ਸਭ ਸੰਭਾਲੋ',
      savingAll: 'ਸੰਭਾਲਿਆ ਜਾ ਰਿਹਾ...',
      draftSavedBadge: 'ਡਰਾਫਟ ਸੰਭਾਲਿਆ',
      kisanCol: 'ਕਿਸਾਨ',
      slipCol: 'ਆਮਦ ਪਰਚੀ',
      partyCol: 'ਪਾਰਟੀ (ਭੁਗਤਾਨ)',
      buyerCol: 'ਏਜੰਸੀ / ਖਰੀਦਦਾਰ',
      oldBagsCol: 'ਪੁਰਾਣੀਆਂ',
      newBagsCol: 'ਨਵੀਆਂ (ਜੂਟ)',
      totalBagsCol: 'ਕੁੱਲ ਬੋਰੀਆਂ',
      weightCol: 'ਵਜ਼ਨ (ਕੁਇੰ.)',
      rateCol: 'ਰੇਟ (₹/ਕੁਇੰ.)',
      amountCol: 'ਰਕਮ (₹)',
      commissionCol: 'ਆੜ੍ਹਤ (₹)',
      totalAmountLabel: 'ਕੁੱਲ ਰਕਮ',
      totalCommissionLabel: 'ਕੁੱਲ ਆੜ੍ਹਤ',
      autoTag: 'ਆਟੋ',
      searchKisanPlaceholder: 'ਕਿਸਾਨ ਖੋਜੋ...',
      noMatchText: 'ਕੋਈ ਕਿਸਾਨ ਨਹੀਂ ਮਿਲਿਆ',
      noPendingSlipOpt: 'ਕੋਈ ਬਕਾਇਆ ਪਰਚੀ ਨਹੀਂ',
      noPendingSlipErr: 'ਇਸ ਕਿਸਾਨ ਦੀ ਕੋਈ ਬਕਾਇਆ ਆਮਦ ਪਰਚੀ ਨਹੀਂ',
      missingKisanErr: 'ਕਿਸਾਨ ਚੁਣੋ',
      missingSlipErr: 'ਆਮਦ ਪਰਚੀ ਚੁਣੋ',
      missingPartyErr: 'ਪਾਰਟੀ ਚੁਣੋ',
      missingBuyerErr: 'ਖਰੀਦਦਾਰ ਚੁਣੋ',
      missingQtyRateErr: 'ਬੋਰੀਆਂ, ਵਜ਼ਨ ਅਤੇ ਰੇਟ > 0 ਭਰੋ',
      exceedsRemainingErr: 'ਬੋਰੀਆਂ ਪਰਚੀ ਦੇ ਬਕਾਏ ਤੋਂ ਵੱਧ ਹਨ',
      dateBeforeAamadErr: 'ਬੋਲੀ ਮਿਤੀ ਆਮਦ ਮਿਤੀ ਤੋਂ ਪਹਿਲਾਂ ਨਹੀਂ ਹੋ ਸਕਦੀ',
      fixInvalidRowsErr: 'ਲਾਲ ਰੰਗ ਵਾਲੀਆਂ ਅਧੂਰੀਆਂ ਜਾਂ ਵੱਧ ਬੋਰੀਆਂ ਵਾਲੀਆਂ ਕਤਾਰਾਂ ਠੀਕ ਕਰੋ।',
      noValidRowsErr: 'ਸੰਭਾਲਣ ਲਈ ਘੱਟੋ-ਘੱਟ 1 ਸਹੀ ਕਤਾਰ ਭਰੋ।',
      noBuyersWarn: 'ਪਹਿਲਾਂ ਬੋਲੀ ਪੇਜ ਵਿੱਚ ਖਰੀਦਦਾਰ/ਏਜੰਸੀ ਸ਼ਾਮਲ ਕਰੋ।',
      totalRowsLabel: 'ਤਿਆਰ ਕਤਾਰਾਂ',
      invalidRowsWarn: 'ਅਧੂਰੀਆਂ / ਗਲਤ ਕਤਾਰਾਂ',
      savedBatchTitle: 'ਬੋਲੀਆਂ ਅਤੇ ਜੇ-ਫਾਰਮ ਸਫਲਤਾਪੂਰਵਕ ਬਣ ਗਏ',
      savedBatchSubtitle: 'ਹੇਠਾਂ ਦਿੱਤੀਆਂ ਪਰਚੀਆਂ ਪ੍ਰਿੰਟ ਜਾਂ WhatsApp ਕਰੋ, ਜਾਂ ਅਗਲਾ ਬੈਚ ਸ਼ੁਰੂ ਕਰੋ।',
      printSlip: 'ਪ੍ਰਿੰਟ',
      pdfSlip: 'PDF',
      whatsappSlip: 'WhatsApp',
      printAllSlips: 'ਸਭ ਪਰਚੀਆਂ ਪ੍ਰਿੰਟ ਕਰੋ (A4)',
      dismissResults: 'ਬੰਦ ਕਰੋ',
      keyboardHint: 'ਟਿੱਪ: Tab ਜਾਂ Enter ਨਾਲ ਅਗਲੇ ਖਾਨੇ ਵਿੱਚ ਜਾਓ',
      pendingSlipsCount: 'ਬਕਾਇਆ ਪਰਚੀਆਂ',
      noSlipsHint: 'ਕੋਈ ਬਕਾਇਆ ਨਹੀਂ',
      remainingShort: 'ਬਕਾਇਆ',
    },
    balanceBags: {
      title: 'ਬਕਾਇਆ ਬੋਰੀਆਂ (Balance Bags)',
      subtitle: 'ਮੁੱਖ ਕਿਸਾਨ ਅਨੁਸਾਰ ਆਮਦ, ਵਿਕੀ ਅਤੇ ਬਕਾਇਆ ਬੋਰੀਆਂ/ਕੁਇੰਟਲ ਦਾ ਪੂਰਾ ਹਿਸਾਬ।',
      asOnDate: 'ਮਿਤੀ ਤੱਕ (As on)',
      onlyBalancePositive: 'ਸਿਰਫ਼ ਬਕਾਇਆ > 0',
      searchPlaceholder: 'ਕਿਸਾਨ ਨਾਮ, ਕੋਡ, ਪਿੰਡ ਜਾਂ ਮੋਬਾਈਲ ਖੋਜੋ...',
      backToList: '← ਸੂਚੀ ਤੇ ਵਾਪਸ',
      fromDate: 'ਤੋਂ (From)',
      toDate: 'ਤੱਕ (To)',
      closingAsOn: 'ਬੰਦ ਬਕਾਇਆ (As on To)',
      exportExcel: 'Excel (.xlsx)',
      printA4: 'ਪ੍ਰਿੰਟ (A4)',
      checkBadge: 'CHECK · ਜੋੜ ਵਿੱਚ ਫ਼ਰਕ!',
      checkMismatchWarn: 'ਸਾਵਧਾਨ: ਵੱਖ-ਵੱਖ ਭਾਗਾਂ ਦੇ ਜੋੜ ਆਪਸ ਵਿੱਚ ਨਹੀਂ ਮਿਲ ਰਹੇ — ਕਿਰਪਾ ਕਰਕੇ ਰਿਕਾਰਡ ਜਾਂਚੋ।',
      totalsRow: 'ਕੁੱਲ ਜੋੜ',
      emptyList: 'ਚੁਣੇ ਗਏ ਫਿਲਟਰਾਂ ਵਿੱਚ ਕੋਈ ਕਿਸਾਨ ਨਹੀਂ ਮਿਲਿਆ',
      emptySlips: 'ਇਸ ਮਿਤੀ ਤੱਕ ਕੋਈ ਆਮਦ ਪਰਚੀ ਨਹੀਂ ਮਿਲੀ',
      emptyAamadRange: 'ਇਸ ਮਿਆਦ ਵਿੱਚ ਕੋਈ ਆਮਦ ਨਹੀਂ',
      emptyBoliRange: 'ਇਸ ਮਿਆਦ ਵਿੱਚ ਕੋਈ ਬੋਲੀ ਨਹੀਂ',
      emptyLedger: 'ਇਸ ਮਿਆਦ ਵਿੱਚ ਕੋਈ ਲੈਣ-ਦੇਣ ਨਹੀਂ',
      col: {
        code: 'ਕੋਡ',
        name: 'ਕਿਸਾਨ ਦਾ ਨਾਮ',
        village: 'ਪਿੰਡ',
        aadhaar: 'ਆਧਾਰ ਨੰ.',
        aamadBags: 'ਆਮਦ ਬੋਰੀਆਂ',
        soldBags: 'ਵਿਕੀਆਂ ਬੋਰੀਆਂ',
        balanceBags: 'ਬਕਾਇਆ ਬੋਰੀਆਂ',
        balanceQtl: 'ਬਕਾਇਆ ਕੁਇੰ.',
        status: 'ਸਥਿਤੀ',
        party: 'ਪਾਰਟੀ',
        relation: 'ਰਿਸ਼ਤਾ',
        bagsSold: 'ਵਿਕੀਆਂ ਬੋਰੀਆਂ',
        qtl: 'ਵਜ਼ਨ (ਕੁਇੰ.)',
        amount: 'ਰਕਮ (₹)',
        date: 'ਮਿਤੀ',
        slipNo: 'ਪਰਚੀ ਨੰ.',
        crop: 'ਫਸਲ',
        oldBags: 'ਪੁਰਾਣੀਆਂ',
        newBags: 'ਨਵੀਆਂ',
        totalBags: 'ਕੁੱਲ ਬੋਰੀਆਂ',
        jformNo: 'ਜੇ-ਫਾਰਮ ਨੰ.',
        agency: 'ਏਜੰਸੀ / ਖਰੀਦਦਾਰ',
        rate: 'ਰੇਟ (₹)',
        particulars: 'ਵੇਰਵਾ',
        plusAamad: 'ਆਮਦ (+)',
        minusBoli: 'ਬੋਲੀ (-)',
        balanceAfter: 'ਬਾਕੀ ਬਕਾਇਆ',
      },
      sec: {
        partyWise: 'b. ਪਾਰਟੀ ਅਨੁਸਾਰ ਵੇਰਵਾ',
        slipWise: 'c. ਪਰਚੀ ਅਨੁਸਾਰ ਬਕਾਇਆ',
        aamadInRange: 'd. ਮਿਆਦ ਦੌਰਾਨ ਆਮਦ',
        boliInRange: 'e. ਮਿਆਦ ਦੌਰਾਨ ਬੋਲੀ',
        runningLedger: 'f. ਚੱਲਦਾ ਖਾਤਾ (Running Ledger)',
        openingBalance: 'ਸ਼ੁਰੂਆਤੀ ਬਕਾਇਆ (Opening)',
        closingBalance: 'ਬੰਦ ਬਕਾਇਆ (Closing)',
        openingBefore: 'ਤੋਂ ਪਹਿਲਾਂ ਦਾ ਬਕਾਇਆ',
      },
    },
    labourGroups: {
      title: 'ਲੇਬਰ ਗਰੁੱਪ (ਤੇਜ਼ ਆਮਦ ਆਟੋ-ਲੇਬਰ)',
      subtitle: 'ਮੂਲ ਗਰੁੱਪ ਅਤੇ ਪ੍ਰਤੀ ਬੋਰੀ ਰੇਟ ਸੈੱਟ ਕਰੋ। ਤੇਜ਼ ਆਮਦ ਸੰਭਾਲਣ ਤੇ ਲੇਬਰ ਆਪਣੇ-ਆਪ ਜੁੜੇਗੀ।',
      addBtn: 'ਨਵਾਂ ਲੇਬਰ ਗਰੁੱਪ',
      addTitle: 'ਨਵਾਂ ਲੇਬਰ ਗਰੁੱਪ ਸ਼ਾਮਲ ਕਰੋ',
      editTitle: 'ਲੇਬਰ ਗਰੁੱਪ ਸੋਧੋ',
      groupName: 'ਗਰੁੱਪ ਦਾ ਨਾਮ',
      ratePerBag: 'ਰੇਟ ਪ੍ਰਤੀ ਬੋਰੀ (₹)',
      defaultFlag: 'ਡਿਫਾਲਟ ਗਰੁੱਪ (ਤੇਜ਼ ਆਮਦ ਲਈ)',
      setDefaultBtn: 'ਡਿਫਾਲਟ ਬਣਾਓ',
      defaultBadge: 'ਡਿਫਾਲਟ',
      empty: 'ਹਾਲੇ ਕੋਈ ਲੇਬਰ ਗਰੁੱਪ ਦਰਜ ਨਹੀਂ ਹੈ। ਤੇਜ਼ ਆਮਦ ਆਟੋ-ਲੇਬਰ ਲਈ ਗਰੁੱਪ ਸ਼ਾਮਲ ਕਰੋ।',
      exampleHint: 'ਉਦਾਹਰਨ: 100 ਬੋਰੀਆਂ × ₹8 = ₹800',
    },
    cropSelector: {
      label: 'ਫਸਲ',
      allCrops: 'ਸਾਰੀਆਂ ਫਸਲਾਂ',
      lockedHint: 'ਹੈਡਰ ਫਸਲ ਲਾਕ',
      debtCommonBadge: 'ਸਾਰੀਆਂ ਫਸਲਾਂ (ਸਾਂਝਾ ਖਾਤਾ)',
      headingCropPrefix: 'ਫਸਲ',
    },
  },
  en: {
    appName: 'Mandi Khata',
    appSubtitle: 'Punjab Arhtiya Management',
    crops: {
      kanak: 'Kanak (Wheat)',
      jhona: 'Jhona (Paddy)',
      makki: 'Makki (Maize)',
    },
    nav: {
      dashboard: 'Dashboard',
      kisan: 'Kisan',
      aamad: 'Aamad',
      quick_aamad: 'Quick Aamad',
      bardana: 'Bardana',
      labour: 'Labour',
      boli: 'Boli',
      quick_boli: 'Quick Boli',
      balance_bags: 'Balance Bags',
      jform: 'J-Form',
      payment: 'Payment',
      udhaar: 'Udhaar',
      lifting: 'Lifting',
      hisaab: 'Hisaab',
      roker: 'Roker',
      reminders: 'Udhaar Reminders',
      reports: 'Reports',
      backup: 'Backup & Season',
      settings: 'Firm Settings',
    },
    more: 'More',
    firms: 'Firms',
    switchFirm: 'Switch Firm',
    addFirm: 'Add New Firm',
    editFirm: 'Edit Firm',
    firmName: 'Firm Name',
    firmAddress: 'Address (Mandi / City)',
    firmMobile: 'Mobile Number',
    firmLicense: 'Mandi License No.',
    firmLogo: 'Firm Logo',
    uploadLogo: 'Choose Logo',
    save: 'Save Changes',
    cancel: 'Cancel',
    saving: 'Saving...',
    saved: 'Saved successfully',
    seasonYear: 'Season Year',
    defaultInterest: 'Default Interest (% per month)',
    udhaarAllocationMode: 'Wapsi Allocation Order',
    interestFirst: 'Interest first, then Principal (Default)',
    principalFirst: 'Principal first, then Interest',
    udhaarFreeDays: 'Interest-Free Days (Default 0)',
    showPhotoOnSlipsLabel: 'Show farmer photo on A4 slips & Hisaab header',
    showPhotoOnSlipsDesc: 'When enabled, a small farmer photo appears on Aamad, Boli, J-Form, Payment, Wapsi, Ledger, and Hisaab print/PDF headers.',
    cropCommissionTitle: 'Commission Rate & Bag Weight by Crop',
    commissionPerQuintal: 'Commission (₹ / Quintal)',
    bagWeightKgLabel: 'Bag Weight (kg)',
    bagWeightPlaceholder: 'Blank = manual',
    bagWeightHint: 'Defaults: Paddy 37.5 kg, Wheat 50 kg, Maize blank (editable). Leave blank to allow manual weight entry.',
    active: 'Active',
    inactive: 'Inactive',
    dashboardOverview: 'Dashboard Overview',
    todayDate: 'Date',
    emptyCardSubtitle: 'No entries recorded yet',
    kpi: {
      aamad: 'Total Aamad (Qtl)',
      boli: "Today's Boli",
      payment: 'Pending Payments',
      udhaar: 'Active Udhaar',
      lifting: 'Pending Lifting',
      roker: 'Roker Balance',
    },
    moduleEmptyTitle: 'Module Shell Ready',
    moduleEmptyDesc: 'Records for this module will be added in upcoming steps.',
    firmsDirectory: 'Your Firms Directory',
    searchFirmsPlaceholder: 'Search by firm name, license, or mobile...',
    noFirmsFound: 'No matching firms found',
    createdDate: 'Created Date',
    actions: 'Actions',
    installApp: 'Install App',
    installIos: 'Install on iOS',
    iosGuideTitle: 'Install on iPhone / iPad',
    iosGuideStep1: '1. Tap the Share button in Safari.',
    iosGuideStep2: '2. Scroll down and tap "Add to Home Screen".',
    close: 'Close',
    offlineBanner: 'Offline Mode — Saved locally on device',
    backupTitle: 'Data Backup (JSON)',
    exportBackup: 'Export JSON Backup',
    importBackup: 'Import JSON Backup',
    backupImported: 'Backup restored successfully',
    kisan: {
      title: 'Kisan Registration',
      add: 'Add Kisan',
      edit: 'Edit Kisan',
      code: 'Code',
      name: 'Kisan Name',
      fatherName: 'Father Name',
      village: 'Village',
      mobile: 'Mobile Number',
      aadhaarNo: 'Aadhaar Number (12 digits)',
      aadhaarInvalidErr: 'Aadhaar number must be exactly 12 digits (e.g. 1234 5678 9012).',
      aadhaarPartialNoteHint: 'Old partial note (not a valid 12-digit Aadhaar):',
      aadhaarClearNoteBtn: 'Clear note',
      aadhaarLabelShort: 'Aadhaar',
      bankAccount: 'Bank Account No.',
      ifsc: 'IFSC Code',
      bankName: 'Bank Name',
      branch: 'Branch',
      bankCity: 'City',
      ifscLookingUp: 'Looking up IFSC details...',
      ifscInvalidFormat: 'Invalid IFSC format (expected e.g. SBIN0001234: 4 letters, 0, 6 chars).',
      ifscNotFound: 'IFSC code not found. Please check and enter a valid IFSC.',
      ifscOfflineManual: 'Offline or lookup failed — you can type Bank Name and Branch manually.',
      ifscAutoFilledHint: 'Auto-filled from IFSC (read-only)',
      interestMonthly: 'Interest (% / month)',
      creditLimit: 'Credit Limit (₹)',
      openingBalance: 'Opening Balance (₹)',
      status: 'Status',
      activate: 'Activate',
      deactivate: 'Deactivate',
      deleteLabel: 'Delete',
      searchPlaceholder: 'Search by name, village, mobile, or code...',
      all: 'All',
      activeOnly: 'Active',
      inactiveOnly: 'Inactive',
      emptyTitle: 'No Kisans Registered Yet',
      emptyDesc: 'Tap "Add Kisan" to register the first farmer for this firm.',
      countLabel: 'Total Kisans',
      linkedParties: 'Linked Parties (Family / Thekedar)',
      addLinkedParty: '+ Add Linked Party',
      editLinkedParty: 'Edit Linked Party',
      unlinkParty: 'Unlink',
      unlinkConfirmTitle: 'Confirm Unlink Party',
      unlinkConfirmHasRecords: 'Warning: This linked party already has Boli, J-Form, or Payment entries. Historical records will stay under the main Kisan, and this party will be unlinked from future use.',
      unlinkConfirmPlain: 'Are you sure you want to unlink and remove this linked party?',
      confirmUnlinkBtn: 'Yes, Unlink Party',
      relation: 'Relation',
      remarks: 'Remarks',
      noLinkedParties: 'No linked parties added yet',
      mainKisanLabel: 'Main Kisan',
      relations: {
        self: 'Self',
        brother: 'Brother',
        sister: 'Sister',
        mother: 'Mother',
        father: 'Father',
        wife: 'Wife',
        son: 'Son',
        thekedar: 'Thekedar',
        other: 'Other',
      },
      photoLabel: 'Farmer Photo (Optional)',
      takePhoto: 'Take photo',
      uploadPhoto: 'Upload',
      captureBtn: 'Capture',
      retakeBtn: 'Retake',
      replacePhoto: 'Replace',
      removePhoto: 'Remove',
      cameraStarting: 'Starting camera...',
      cameraPermissionDenied: 'Camera permission was denied. Allow camera access in your browser settings or use the device camera button below.',
      cameraUnavailableFallback: 'Live camera preview is unavailable. Use device camera capture or Upload instead.',
      fallbackCameraBtn: 'Open Device Camera',
      invalidImageErr: 'Could not process the selected image file.',
      enlargeTitle: 'Farmer Photo',
      photoHelpText: 'Auto center-cropped square, max 400px JPEG (~30–50 KB).',
    },
    aamad: {
      title: 'Aamad Register',
      add: 'New Aamad',
      edit: 'Edit Aamad',
      slipNo: 'Slip No.',
      date: 'Date',
      kisan: 'Kisan',
      searchKisan: 'Search Kisan (name / code)...',
      crop: 'Crop',
      bags: 'Bags',
      oldBags: 'Old Bags',
      newBags: 'New Bags (Jute)',
      totalBags: 'Total Bags',
      oldShort: 'Old',
      newShort: 'New',
      weightQtl: 'Weight (Qtl)',
      autoWeightHint: 'Auto-calculated (Total Bags × Bag kg / 100)',
      manualWeightHint: 'No fixed bag weight set — enter weight manually',
      moisturePct: 'Moisture (%)',
      vehicleNo: 'Vehicle No.',
      qualityNote: 'Quality Note',
      status: 'Status',
      pending: 'Pending',
      sold: 'Sold',
      overSold: 'OVER-SOLD',
      deleteBlockedHasBoli: 'Cannot delete Aamad slip because it has active Boli entries. Delete those Bolis first.',
      todayBags: "Today's Bags",
      todayWeight: "Today's Weight (Qtl)",
      fromDate: 'From',
      toDate: 'To',
      allCrops: 'All Crops',
      allKisans: 'All Kisans',
      allStatus: 'All Status',
      clearFilters: 'Clear Filters',
      emptyTitle: 'No Aamad Entries Yet',
      emptyDesc: 'Tap "New Aamad" to record the first arrival slip.',
      noKisansWarning: 'Please register at least one Kisan first.',
      linkedParties: 'Linked Parties',
      soldQtyTotal: 'Sold Qty',
      ghataWadha: 'Ghata / Wadha',
      excessLabel: 'Excess',
      shortageLabel: 'Shortage',
    },
    bardana: {
      title: 'Bardana Ledger',
      add: 'New Entry',
      edit: 'Edit Entry',
      date: 'Date',
      kisan: 'Kisan',
      type: 'Type',
      issue: 'Issued',
      return: 'Returned',
      bagType: 'Bag Type',
      bagTypeOld: 'Old Bag',
      bagTypeNew: 'New Bag (Jute)',
      allBagTypes: 'All Bag Types',
      bags: 'Bags',
      remarks: 'Remarks',
      balance: 'Total Balance',
      oldBalance: 'Old Balance',
      newBalance: 'New Balance',
      totalIssued: 'Total Issued',
      totalReturned: 'Total Returned',
      netBalance: 'Net Balance',
      kisanBalances: 'Kisan-wise Bardana Balance',
      ledgerEntries: 'Bardana Entries',
      allTypes: 'All Types',
      emptyTitle: 'No Bardana Entries Yet',
      emptyDesc: 'Tap "New Entry" to record empty bags issued or returned.',
    },
    labour: {
      title: 'Labour Management',
      todayCost: "Today's Labour Cost",
      totalWork: 'Total Work Amount',
      totalPaid: 'Total Paid',
      netBalance: 'Net Balance',
      tabLedger: 'Group Ledger',
      tabWork: 'Work Entries',
      tabPayment: 'Payments',
      tabMaster: 'Groups & Rates',
      addGroup: 'Add Group / Worker',
      editGroup: 'Edit Group',
      groupName: 'Group / Worker Name',
      groupMobile: 'Mobile Number',
      groupsTitle: 'Labour Groups / Workers',
      ratesTitle: 'Rate Settings by Work Type & Crop (₹)',
      saveRates: 'Save Rates',
      ratesSaved: 'Rates saved successfully',
      workTypes: {
        bharai: 'Bharai (Filling)',
        tulai: 'Tulai (Weighing)',
        safai: 'Safai (Cleaning)',
        palledari: 'Palledari (Stacking)',
      },
      unitBag: 'Bags',
      unitQtl: 'Quintal',
      perBag: 'Per Bag',
      perQtl: 'Per Qtl',
      rateLabel: 'Rate (₹)',
      unitLabel: 'Unit',
      addWork: 'Add Work Entry',
      editWork: 'Edit Work Entry',
      date: 'Date',
      group: 'Labour Group',
      workType: 'Work Type',
      crop: 'Crop',
      aamadSlip: 'Aamad Slip (Optional)',
      noSlip: 'No Slip Linked',
      quantity: 'Quantity',
      rate: 'Rate (₹)',
      amount: 'Amount (₹)',
      addPayment: 'Add Payment',
      editPayment: 'Edit Payment',
      mode: 'Mode',
      cash: 'Cash',
      upi: 'UPI',
      remarks: 'Remarks',
      allGroups: 'All Groups',
      fromDate: 'From',
      toDate: 'To',
      clearFilters: 'Clear Filters',
      groupLedgerTitle: 'Labour Ledger per Group',
      emptyGroups: 'No labour groups added yet',
      emptyWork: 'No labour work entries yet',
      emptyPayments: 'No labour payments recorded yet',
      needGroupWarning: 'Please add at least one labour group under "Groups & Rates" first.',
      balanceDue: 'Balance',
    },
    boli: {
      title: 'Boli & J-Form',
      tabBoli: 'Boli Register',
      tabJform: 'J-Forms',
      tabBuyers: 'Buyers / Agencies',
      todayQtl: "Today's Qtl",
      todayAmount: "Today's Amount",
      todayCommission: "Today's Commission",
      addBoli: 'New Boli',
      editBoli: 'Edit Boli',
      addBuyer: 'Add Buyer / Agency',
      editBuyer: 'Edit Buyer / Agency',
      buyerName: 'Buyer / Agency Name',
      buyerType: 'Type',
      govtAgency: 'Govt Agency',
      privateBuyer: 'Private Buyer',
      buyerMobile: 'Mobile Number',
      date: 'Date',
      aamadSlip: 'Aamad Slip',
      searchSlip: 'Search slip no., kisan, or crop...',
      remaining: 'Remaining',
      buyer: 'Buyer / Agency',
      crop: 'Crop',
      kisan: 'Kisan',
      ratePerQtl: 'Rate (₹ / Qtl)',
      weightQtl: 'Weight (Qtl)',
      bags: 'Bags',
      totalAmount: 'Total Amount',
      commission: 'Commission',
      netForKisan: 'Net for Kisan',
      fromDate: 'From',
      toDate: 'To',
      allCrops: 'All Crops',
      allBuyers: 'All Buyers',
      allKisans: 'All Kisans',
      clearFilters: 'Clear Filters',
      jformNo: 'J-Form No.',
      editJform: 'Edit J-Form',
      amount: 'Amount (₹)',
      remarks: 'Remarks',
      needSlipWarning: 'No Aamad slips with remaining weight found. Add an Aamad entry first.',
      needBuyerWarning: 'Please add at least one buyer/agency under "Buyers / Agencies" first.',
      emptyBoli: 'No Boli Entries Yet',
      emptyJforms: 'No J-Forms Created Yet',
      emptyBuyers: 'No Buyers or Agencies Yet',
      buyerInUseError: 'Used buyer/agency cannot be deleted because it has Boli or Lifting records. You can deactivate it instead.',
      buyerInUseBadge: 'In use (cannot delete)',
      allBuyerTypes: 'All Types',
      partlySold: 'Partly Sold',
      party: 'Party',
      purchaseRows: 'Purchase Rows (Split Across Parties / Buyers)',
      addPurchaseRow: '+ Add Purchase Row',
      removeRow: 'Remove',
      weighedQtl: 'Weighed Qtl (Aamad)',
      totalPurchasedQtl: 'Total Purchased Qtl',
      excessQtlWarningTitle: 'Warning: Purchased Qtl Exceeds Weighed Qtl!',
      excessQtlWarningDesc: 'Total purchased quintals on this Aamad slip exceed the weighed quintals. Confirm explicitly to save excess quantity.',
      confirmExcessSave: 'I have verified the excess weight — confirm & save',
      exceedsAamadBagsErr: 'Total sold bags cannot exceed Aamad bags for this slip.',
      boliDateBeforeAamadErr: 'Boli date cannot be earlier than the Aamad slip date.',
    },
    payment: {
      title: 'Kisan Payments',
      add: 'New Payment',
      edit: 'Edit Payment',
      tabPending: 'Pending List',
      tabHistory: 'Payment Register',
      totalPendingCard: 'Total Pending Payment',
      todayPaymentsCard: "Today's Payments",
      date: 'Date',
      kisan: 'Kisan',
      boli: 'Boli / J-Form',
      searchBoli: 'Search J-Form no., slip no., or crop...',
      jformNo: 'J-Form No.',
      netForKisan: 'Net for Kisan',
      alreadyPaid: 'Already Paid',
      balance: 'Balance',
      mode: 'Payment Mode',
      modes: {
        portal: 'Portal',
        bank_transfer: 'Bank Transfer',
        cash: 'Cash',
        upi: 'UPI',
        cheque: 'Cheque',
      },
      amount: 'Amount (₹)',
      referenceNo: 'Reference / UTR No.',
      remarks: 'Remarks',
      status: 'Status',
      unpaid: 'Unpaid',
      partlyPaid: 'Partly Paid',
      paid: 'Paid',
      allStatus: 'All Status',
      allAgencies: 'All Buyers / Agencies',
      kisanWisePending: 'Kisan-wise Balance',
      jformWisePending: 'J-Form / Boli-wise Balance',
      payNow: 'Pay',
      emptyPending: 'No matching Boli / J-Form records found',
      emptyHistory: 'No payments recorded yet',
      noBoliWarning: 'No Boli records with pending balance found.',
      payeeParty: 'Payee Party',
      bankDetails: 'Bank Details',
      mainKisanRollup: 'Rolled up to Main Kisan',
    },
    udhaar: {
      title: 'Udhaar, Wapsi & Interest',
      tabDueList: 'Due List',
      tabLedger: 'Kisan Ledger',
      tabUdhaar: 'Udhaar Entries',
      tabWapsi: 'Wapsi Entries',
      totalUdhaarCard: 'Total Udhaar',
      totalWapsiCard: 'Total Wapsi',
      totalInterestCard: 'Total Interest',
      totalDueCard: 'Total Due',
      addUdhaar: 'New Udhaar',
      editUdhaar: 'Edit Udhaar',
      addWapsi: 'New Wapsi',
      editWapsi: 'Edit Wapsi',
      date: 'Date',
      kisan: 'Kisan',
      searchKisan: 'Search Kisan (name / code)...',
      type: 'Type',
      types: {
        cash: 'Cash',
        upi: 'UPI',
        bank: 'Bank',
        khad: 'Khad (Fertilizer)',
        beej: 'Beej (Seed)',
        dawai: 'Dawai (Pesticide)',
        other: 'Other',
      },
      itemName: 'Item Name',
      itemQty: 'Quantity',
      amount: 'Amount (₹)',
      interestRate: 'Interest Rate (% / month)',
      remarks: 'Remarks',
      creditLimitWarning: "Warning: Kisan's total due exceeds their credit limit",
      receiptNo: 'Receipt No.',
      mode: 'Mode',
      modes: {
        cash: 'Cash',
        upi: 'UPI',
        bank: 'Bank',
        cheque: 'Cheque',
        fasal_adjust: 'Fasal Adjust',
      },
      upiRef: 'UPI / Reference No.',
      asOnDate: 'As on Date',
      minDue: 'Minimum Due (₹)',
      principalDue: 'Principal Due',
      interestDue: 'Interest Due',
      totalDue: 'Total Due',
      runningPrincipal: 'Running Principal',
      openingBalance: 'Opening Balance',
      ledgerTitle: 'Udhaar & Wapsi Ledger',
      breakdownTitle: 'Interest Breakdown Segments',
      from: 'From',
      to: 'To',
      principal: 'Principal',
      months: 'Months',
      days: 'Days',
      interest: 'Interest',
      viewLedger: 'View Ledger',
      emptyDueList: 'No Kisan dues matching filters',
      emptyUdhaar: 'No Udhaar entries yet',
      emptyWapsi: 'No Wapsi entries yet',
      emptySegments: 'No interest accrued up to this date',
      partyBreakdownTitle: 'Party-wise Crop Sale & Payment Breakdown',
      partyCol: 'Party',
      relationCol: 'Relation',
      jformNoCol: 'J-Form No.',
      qtlCol: 'Qtl',
      amountCol: 'Net Amount',
      paidCol: 'Paid',
      balanceCol: 'Balance',
      cropSaleSummaryTitle: 'Crop Sale & Labour Deduction Summary',
      grossCropNetLabel: 'Total Net Crop Sale',
      aamadLabourLine: 'Minus Labour (Aamad)',
      alreadyPaidLine: 'Minus Already Paid',
      netPayableAfterLabour: 'Net Crop Payable (After Labour)',
    },
    lifting: {
      title: 'Lifting & Transport',
      addLifting: 'New Lifting',
      editLifting: 'Edit Lifting',
      tabPending: 'Pending List',
      tabHistory: 'Lifting Register',
      tabTransporters: 'Transporters',
      totalPendingCard: 'Total Pending Lifting',
      todayLiftingCard: "Today's Lifting",
      todayTrucks: 'Trucks',
      todayBags: 'Bags',
      todayQtl: 'Qtl',
      date: 'Date',
      boli: 'Boli / J-Form',
      searchBoli: 'Search J-Form no., agency, kisan, or crop...',
      jformNo: 'J-Form No.',
      agency: 'Agency / Buyer',
      crop: 'Crop',
      kisan: 'Kisan',
      soldQty: 'Sold',
      alreadyLifted: 'Already Lifted',
      balance: 'Balance',
      truckNo: 'Truck No.',
      driverName: 'Driver Name',
      driverMobile: 'Driver Mobile',
      bags: 'Bags',
      weightQtl: 'Weight (Qtl)',
      destination: 'Destination / Godown',
      gatePassNo: 'Gate Pass No.',
      shortageQtl: 'Shortage (Qtl)',
      remarks: 'Remarks',
      transportSection: 'Transport Charges (Optional)',
      transporter: 'Transporter',
      selectTransporter: 'Select Transporter (Optional)',
      transporterName: 'Transporter Name',
      transportAmount: 'Transport Amount (₹)',
      paidBy: 'Paid By',
      paidByFirm: 'Firm',
      paidByBuyer: 'Buyer / Agency',
      paymentStatus: 'Payment Status',
      transportUnpaid: 'Unpaid',
      transportPaid: 'Paid',
      status: 'Lifting Status',
      notLifted: 'Not Lifted',
      partlyLifted: 'Partly Lifted',
      lifted: 'Lifted',
      allStatus: 'All Status',
      allAgencies: 'All Agencies / Buyers',
      allCrops: 'All Crops',
      fromDate: 'From',
      toDate: 'To',
      clearFilters: 'Clear Filters',
      agencyWisePending: 'Agency-wise Pending Balance',
      boliWisePending: 'Boli-wise Pending Balance',
      liftNow: 'Lift',
      addTransporter: 'Add Transporter',
      editTransporter: 'Edit Transporter',
      transporterMobile: 'Mobile Number',
      emptyPending: 'No matching Boli records found',
      emptyHistory: 'No lifting entries recorded yet',
      emptyTransporters: 'No transporters added yet',
      noBoliWarning: 'No Boli records found for lifting.',
      exceedWarning: 'Note: Weight exceeds remaining Boli balance',
    },
    hisaab: {
      title: 'Kisan Final Hisaab',
      tabCalculator: 'Prepare Hisaab',
      tabList: 'Hisaab Register',
      newHisaab: 'New Hisaab',
      hisaabNo: 'Hisaab No.',
      kisan: 'Kisan',
      searchKisan: 'Search Kisan (name / code / village)...',
      season: 'Season',
      cropFilter: 'Crop',
      allCrops: 'All Crops',
      settlementDate: 'Settlement Date',
      remarks: 'Remarks',
      status: 'Status',
      draft: 'Draft',
      final: 'Final',
      allStatus: 'All Status',
      allSeasons: 'All Seasons',
      allKisans: 'All Kisans',
      clearFilters: 'Clear Filters',
      boliRowsTitle: 'Boli / J-Form Rows Included',
      noBoliRows: 'No Boli records found for selected Kisan and crop.',
      jformNo: 'J-Form No.',
      date: 'Date',
      crop: 'Crop',
      agency: 'Agency / Buyer',
      qtl: 'Qtl',
      rate: 'Rate',
      grossAmount: 'Gross Amount',
      commission: 'Commission',
      netAmount: 'Net Amount',
      paidAmount: 'Already Paid',
      calcTitle: 'Settlement Calculation',
      lineGrossSale: 'a. Gross Sale (Sum of Boli Total)',
      lineMinusCommission: 'b. Minus Commission',
      lineNetAfterCommission: 'Net After Commission',
      lineLabourDeduction: 'Labour (Auto from Aamad)',
      lineOtherDeductions: 'c. Minus Other Deductions (Transport, etc.)',
      addDeduction: 'Add Deduction',
      deductionLabel: 'Label (e.g. Labour, Transport)',
      deductionAmount: 'Amount (₹)',
      deductionPlaceholder: 'Labour / Transport / Other...',
      lineMinusPayments: 'd. Minus Payments Already Made',
      lineAvailable: 'Amount Available',
      lineUdhaarPrincipal: 'Udhaar Principal Due',
      lineUdhaarInterest: 'Udhaar Interest Due (as on date)',
      lineUdhaarTotalDue: 'e. Total Udhaar Due (Principal + Interest)',
      lineAdjusted: 'f. Adjusted Against Udhaar (Fasal Adjust)',
      lineRemainingPayable: 'Remaining Payable to Kisan',
      lineRemainingUdhaarDue: 'Remaining Udhaar Due on Ledger',
      interestBreakdownTitle: 'Interest Breakdown Segments',
      saveDraft: 'Save Draft',
      finalizeBtn: 'Finalize Hisaab',
      reopenBtn: 'Reopen (Unlock)',
      payNowBtn: 'Pay Now',
      printBtn: 'Print (A4)',
      lockedNotice: 'This Hisaab is finalized and locked. Reopen to edit or recalculate.',
      wapsiCreatedNote: 'Auto Wapsi (Fasal Adjust) Receipt',
      totalPayableCard: 'Total Payable',
      totalAdjustedCard: 'Total Adjusted',
      totalDueCard: 'Total Remaining Due',
      emptyList: 'No Hisaab records saved yet',
      printTitle: 'Kisan Final Settlement (Hisaab)',
      kisanDetails: 'Kisan Details',
      fatherName: 'Father Name',
      village: 'Village',
      mobile: 'Mobile',
      arhtiyaSign: 'Arhtiya Signature',
      kisanSign: 'Kisan Signature',
      needKisanWarning: 'Please select a Kisan first.',
      partyBreakdownTitle: 'Party-wise Breakdown (Main & Linked Parties)',
      partyCol: 'Party',
      relationCol: 'Relation',
      balanceCol: 'Balance',
    },
    roker: {
      title: 'Roker & Cash Book',
      accountsTitle: 'Cash & Bank / UPI Accounts',
      accountName: 'Account Name',
      accountType: 'Account Type',
      cashAccount: 'Cash',
      bankUpiAccount: 'Bank / UPI',
      accountOpeningBalance: 'Opening Balance (₹)',
      addAccount: 'Add Bank / UPI Account',
      editAccount: 'Edit Account',
      tabCashBook: 'Cash Book',
      tabExpenseSummary: 'Expense Summary',
      addVoucher: 'New Voucher',
      editVoucher: 'Edit Voucher',
      voucherNo: 'Voucher No.',
      date: 'Date',
      fromDate: 'From',
      toDate: 'To',
      viewModeDay: 'Day-wise',
      viewModeRange: 'Date Range',
      allAccounts: 'All Accounts',
      account: 'Account',
      type: 'Type',
      receipt: 'Receipt (In)',
      payment: 'Payment (Out)',
      partyName: 'Party Name',
      head: 'Head',
      customHead: 'Custom Head',
      customHeadPlaceholder: 'Enter custom head...',
      heads: {
        expense: 'Expense',
        rent: 'Rent',
        salary: 'Salary',
        chai_pani: 'Chai-Pani',
        other: 'Other',
      },
      amount: 'Amount (₹)',
      narration: 'Narration',
      openingBalanceCard: 'Opening Balance',
      receiptsCard: 'Receipts',
      paymentsCard: 'Payments',
      closingBalanceCard: 'Closing Balance',
      runningBalance: 'Running Balance',
      source: 'Source',
      manualVoucherSource: 'Manual Voucher',
      sources: {
        kisan_payment: 'Kisan Payment',
        labour_payment: 'Labour Payment',
        wapsi: 'Udhaar Wapsi',
        udhaar: 'Udhaar Given',
        transport: 'Transport (Firm Paid)',
      },
      dayCloseTitle: 'Day Close',
      expectedCash: 'Expected Book Cash',
      physicalCash: 'Physical Cash Count (₹)',
      difference: 'Difference',
      lockDayBtn: 'Close & Lock Day',
      reopenDayBtn: 'Reopen Day',
      dayLockedBadge: 'Day Locked',
      dayLockedWarning: 'This date is locked by Day Close. Reopen the day to modify vouchers.',
      dayCloseRemarks: 'Remarks (Optional)',
      expenseSummaryTitle: 'Expense Summary by Head',
      voucherHeadsTitle: 'Manual Voucher Expenses by Head',
      allOutflowsTitle: 'All Cash & Bank Outflows',
      entriesCount: 'Entries',
      sharePct: 'Share %',
      totalExpense: 'Total Expense',
      printDayBook: 'Print Day Book (A4)',
      printTitle: 'Roker / Cash Book',
      emptyEntries: 'No entries found for selected date or account',
      emptyExpenses: 'No expenses recorded in this date range',
      openModuleLink: 'Open Module',
    },
    dashboard: {
      todayHeading: "Today's Snapshot",
      todayAamad: "Today's Aamad",
      todayBoli: "Today's Boli",
      todayCommission: "Today's Commission",
      todayPaymentsDone: "Today's Payments Done",
      paymentPending: 'Payment Pending',
      todayUdhaarGiven: "Today's Udhaar Given",
      todayWapsiReceived: "Today's Wapsi Received",
      interestDue: 'Interest Due',
      liftingPending: 'Lifting Pending',
      cashBankBalance: 'Cash / Bank Balance',
      cashLabel: 'Cash',
      bankLabel: 'Bank/UPI',
      seasonTotalsTitle: 'Season Totals',
      seasonAamad: 'Total Aamad',
      seasonBoliSale: 'Total Sale',
      seasonCommission: 'Total Commission',
      seasonPaymentsDone: 'Total Paid',
      seasonUdhaarTotalDue: 'Udhaar + Interest Due',
      seasonExpenses: 'Total Expenses',
      chartTitle: 'Last 7 Days: Aamad vs Boli (Qtl)',
      chartAamad: 'Aamad (Qtl)',
      chartBoli: 'Boli (Qtl)',
      quickActionsTitle: 'Quick Actions',
      qaAamad: '+ New Aamad',
      qaBoli: '+ New Boli',
      qaPayment: '+ New Payment',
      qaUdhaar: '+ New Udhaar',
      qaWapsi: '+ New Wapsi',
      bags: 'Bags',
      qtl: 'Qtl',
      balanceBags: 'Balance Bags',
    },
    reports: {
      title: 'Reports & Export',
      selectReport: 'Select Report',
      fromDate: 'From',
      toDate: 'To',
      season: 'Season',
      crop: 'Crop',
      kisan: 'Kisan',
      agency: 'Agency / Buyer',
      allCrops: 'All Crops',
      allKisans: 'All Kisans',
      allAgencies: 'All Agencies',
      clearFilters: 'Clear Filters',
      exportExcel: 'Excel (.xlsx)',
      printA4: 'Print (A4)',
      totalsRow: 'Total',
      noRows: 'No matching records found for selected filters',
      filtersApplied: 'Filters',
      reportNames: {
        daily_aamad_kharid: 'a. Daily Aamad & Kharid',
        crop_summary: 'b. Crop-wise Summary',
        kisan_ledger: 'c. Kisan Ledger (Udhaar, Wapsi, Interest)',
        udhaar_due_long_pending: 'd. Udhaar Due & Long-Pending Kisans',
        agency_boli_lifting: 'e. Agency-wise Boli & Lifting Pending',
        bardana_stock: 'f. Bardana Stock (Kisan-wise Balance)',
        labour_hisaab: 'g. Labour Hisaab (Group-wise)',
        jform_payment_pending: 'h. J-Form Register & Payment Pending',
        commission_summary: 'i. Commission Summary',
        interest_report: 'j. Interest Report (Kisan, Month, Recovered)',
        season_summary: 'k. Season-End Summary (Sale, Profit)',
      },
      col: {
        date: 'Date',
        slips: 'Slips',
        bags: 'Bags',
        oldBags: 'Old Bags',
        newBags: 'New Bags',
        totalBags: 'Total Bags',
        qtl: 'Qtl',
        boliCount: 'Bolis',
        kharidQtl: 'Kharid (Qtl)',
        grossAmount: 'Gross Amount',
        commission: 'Commission',
        netForKisan: 'Net for Kisan',
        crop: 'Crop',
        soldQtl: 'Sold (Qtl)',
        unsoldQtl: 'Unsold (Qtl)',
        avgRate: 'Avg Rate',
        liftedQtl: 'Lifted (Qtl)',
        liftedBags: 'Lifted Bags',
        pendingQtl: 'Pending (Qtl)',
        pendingBags: 'Pending Bags',
        code: 'Code',
        kisan: 'Kisan',
        village: 'Village',
        mobile: 'Mobile',
        aadhaar: 'Aadhaar',
        totalUdhaar: 'Total Udhaar',
        totalWapsi: 'Total Wapsi',
        principalDue: 'Principal Due',
        interestDue: 'Interest Due',
        totalDue: 'Total Due',
        lastWapsiDate: 'Last Wapsi',
        daysSinceWapsi: 'Days Pending',
        agency: 'Agency / Buyer',
        agencyType: 'Type',
        issuedBags: 'Issued Bags',
        returnedBags: 'Returned Bags',
        balanceBags: 'Total Balance',
        oldBalance: 'Old Balance',
        newBalance: 'New Balance',
        labourGroup: 'Labour Group',
        workCount: 'Entries',
        totalWork: 'Work Amount',
        totalPaid: 'Paid Amount',
        balanceDue: 'Balance Due',
        jformNo: 'J-Form No.',
        rate: 'Rate',
        paidAmount: 'Paid',
        pendingAmount: 'Pending',
        status: 'Status',
        commRate: 'Comm. Rate',
        interestAccrued: 'Total Accrued',
        interestRecovered: 'Recovered',
        month: 'Month',
        particulars: 'Particulars',
        countQty: 'Count / Qty',
        amount: 'Amount (₹)',
        eventType: 'Type',
        details: 'Details',
        udhaarIn: 'Udhaar (+)',
        wapsiOut: 'Wapsi (-)',
        runningPrincipal: 'Running Principal',
        paidToInterest: 'To Interest',
        paidToPrincipal: 'To Principal',
        party: 'Party',
        relation: 'Relation',
        saleAmount: 'Net Amount',
        balance: 'Balance',
      },
      partyBreakdownTitle: 'Party-wise Sale & Payment Breakdown',
      interestKisanTitle: 'Kisan-wise Interest Summary',
      interestMonthTitle: 'Month-wise Interest Summary',
      seasonMetrics: {
        grossSale: 'Gross Crop Sale',
        commissionEarned: 'Commission Earned',
        udhaarGiven: 'Udhaar Given (Period)',
        udhaarRecovered: 'Wapsi Received (Period)',
        interestAccrued: 'Total Interest Accrued',
        interestRecovered: 'Interest Recovered',
        voucherExpenses: 'Roker Voucher Expenses',
        labourCost: 'Labour Work Cost',
        transportFirmPaid: 'Transport Paid by Firm',
        totalOperatingExpenses: 'Operating Expenses (Vouchers + Transport)',
        estimatedProfit: 'Estimated Net Profit (Commission + Interest - Expenses)',
      },
    },
    pdfShare: {
      downloadPdf: 'PDF',
      shareWhatsApp: 'WhatsApp',
      generatingPdf: 'Generating PDF...',
      templatesTitle: 'WhatsApp Message Templates (Gurmukhi)',
      templatesSubtitle: 'Customize the WhatsApp message sent with each slip, receipt, or reminder.',
      placeholdersLabel: 'Available Placeholders',
      resetDefaults: 'Reset Defaults',
      docLabels: {
        aamad: 'Aamad Slip',
        boli: 'Boli / J-Form Slip',
        payment: 'Payment Slip',
        wapsi: 'Wapsi Receipt',
        hisaab: 'Kisan Final Hisaab',
        ledger: 'Kisan Ledger Statement',
        report: 'Report',
        reminder: 'Udhaar Reminder',
      },
      aamadSlipTitle: 'Aamad Slip',
      boliSlipTitle: 'Boli Slip',
      jformSlipTitle: 'J-Form Slip',
      paymentSlipTitle: 'Kisan Payment Receipt',
      wapsiReceiptTitle: 'Udhaar Wapsi Receipt',
      ledgerStatementTitle: 'Kisan Udhaar Ledger Statement',
      generatedOn: 'Generated on',
    },
    reminders: {
      title: 'Udhaar Reminders (WhatsApp)',
      subtitle: 'Tap once per Kisan to open WhatsApp with reminder message and ledger PDF.',
      minDueLabel: 'Minimum Due (₹)',
      asOnDateLabel: 'As on Date',
      searchPlaceholder: 'Search Kisan, code, village, or mobile...',
      totalKisansCard: 'Kisans',
      totalPrincipalCard: 'Principal Due',
      totalInterestCard: 'Interest Due',
      totalDueCard: 'Total Due',
      sendWhatsApp: 'Send WhatsApp',
      downloadLedgerPdf: 'Ledger PDF',
      noMobileWarning: 'No mobile number',
      emptyTitle: 'No Kisans Above Minimum Due',
      emptyDesc: 'No Kisans match the selected minimum due threshold or search filter.',
      templatePreviewTitle: 'Active Reminder Template (editable in Firm Settings)',
      daysPending: 'Days Pending',
      lastWapsi: 'Last Wapsi',
    },
    seasonUi: {
      seasonLabel: 'Season',
      activeBadge: 'Active',
      closedBadge: 'Closed',
      closedBanner: 'This season is closed (read-only for reports & viewing) — entries cannot be added or edited.',
      switchToActive: 'Switch to Active Season',
      readOnlyBlocked: 'Changes are blocked because this season is closed. Switch to an active season or reopen as owner.',
    },
    backupPage: {
      title: 'Backup, Season Close & Android Install',
      subtitle: 'Export/import full JSON backups across all firms, close a firm season with Kisan carry-forward, and install on Android.',
      tabBackup: 'Backup & Restore',
      tabSeasonClose: 'Season Close',
      tabAndroidInstall: 'Android App + HTTPS',
      lastBackupLabel: 'Last Backup',
      neverBackedUp: 'No backup taken yet',
      daysAgo: 'days ago',
      staleBannerNoBackup: 'Backup Reminder: You have not downloaded a JSON backup yet. Export a backup now to keep your Mandi data safe.',
      staleBannerOverdue: 'Backup Overdue: Your last backup is older than 7 days. Download a fresh JSON backup now.',
      backupNowBtn: 'Backup Now',
      exportCardTitle: 'Export Full JSON Backup (All Firms)',
      exportCardDesc: 'Saves all firms, Kisans, Boli, Payments, Udhaar, Roker, and Seasons into one portable JSON file.',
      exportBtn: 'Download JSON Backup',
      exportSuccess: 'Backup file downloaded successfully.',
      importCardTitle: 'Import (Restore) Backup File',
      importCardDesc: 'Validates file structure first, then lets you choose Merge or Replace with explicit confirmation.',
      chooseJsonFile: 'Choose JSON Backup File',
      validatingFile: 'Validating backup file...',
      validationSuccess: 'Backup file validated — ready to import.',
      validationFailed: 'Invalid backup file',
      firmsCountLabel: 'Firms',
      totalRecordsLabel: 'Total Records',
      exportedAtLabel: 'Exported At',
      importModeLabel: 'Choose Import Mode',
      mergeTitle: 'Merge',
      mergeDesc: 'Keep existing records and add/update newer records from the backup.',
      replaceTitle: 'Replace',
      replaceDesc: 'Clear all current data and restore everything strictly from the backup file.',
      confirmImportBtn: 'Confirm & Import Backup',
      importingBtn: 'Importing...',
      importDoneSuccess: 'Backup imported successfully.',
      clearSelectedFile: 'Clear File',
      includePhotosExportLabel: 'Include farmer photos in backup',
      includePhotosImportLabel: 'Restore farmer photos from backup',
      photoStorageTitle: 'Photo Storage Size (All Firms)',
      photoStorageCount: 'photos',
      photosInBackupLabel: 'Photos in Backup',
      ownerOnlyBadge: 'Owner Only',
      ownerConfirmLabel: 'I confirm I am the firm owner and authorize closing/reopening this season.',
      ownerRequiredMsg: 'Please check the owner confirmation box first.',
      seasonsListTitle: 'Firm Seasons',
      checklistTitle: 'Season Close Checklist',
      checklistSubtitle: 'Review open items below. Warnings are shown for pending items, and you can still proceed.',
      chkHisaab: 'Unfinalized Hisaabs',
      chkHisaabDetail: 'Draft Hisaabs or Kisans with Boli without a finalized Hisaab',
      chkPayments: 'Pending Kisan Payments',
      chkPaymentsDetail: 'Bolis with unpaid/partly paid balance',
      chkLifting: 'Pending Lifting',
      chkLiftingDetail: 'Bolis not yet fully lifted',
      chkDayClose: 'Open Day-Close Dates',
      chkDayCloseDetail: 'Dates with cash/bank activity not yet locked in Roker',
      statusClear: 'All Clear',
      statusWarn: 'Warning',
      warnProceedNote: 'You can still proceed with closing even if warnings exist. Closing auto-downloads a JSON backup and locks this season.',
      closeDateLabel: 'Season Close Date',
      nextSeasonLabel: 'Next Season Year',
      nextStartDateLabel: 'Next Season Start Date',
      carryForwardTitle: 'Kisan Carry-Forward Preview',
      carryForwardEmpty: 'No Kisans have outstanding Udhaar balances to carry forward.',
      openingInterestCol: 'Opening Interest Due',
      noInterestNote: 'Pending interest is stored separately as Opening Interest Due and does NOT earn further interest; Principal Due becomes Opening Balance dated season start.',
      closeSeasonBtn: 'Download Backup & Close Season',
      closingBtn: 'Closing Season...',
      seasonClosedSuccess: 'Season closed, backup downloaded, and next season created with Kisan carry-forward.',
      reopenSeasonBtn: 'Reopen Season',
      reopeningBtn: 'Reopening...',
      seasonReopenedSuccess: 'Season reopened and original Kisan opening balances restored.',
      androidTitle: 'Install Mandi Khata on Android',
      androidSubtitle: 'Add to your Android home screen for standalone full-screen experience and offline access.',
      alreadyInstalledBadge: 'Installed (Standalone Mode)',
      installedDesc: 'Mandi Khata is installed on this device and cached for offline use.',
      installNowBtn: 'Install App',
      chromeManualTitle: 'Install manually in Android Chrome:',
      chromeManualSteps: [
        '1. Open the HTTPS app URL in Google Chrome on Android.',
        '2. Tap the three-dot menu (⋮) in the top-right corner.',
        '3. Tap "Install app" or "Add to Home screen" and confirm Install.',
      ],
      iosManualTitle: 'On iPhone / iPad Safari:',
      iosManualSteps: [
        '1. Tap the Share button at the bottom.',
        '2. Select "Add to Home Screen".',
      ],
      httpsGuideTitle: 'Steps to Deploy on HTTPS (Required for Android PWA)',
      httpsGuideSteps: [
        '1. Run "npm run build" in the project folder to generate the production bundle in "dist/" (including manifest, 192/512 icons, and service worker sw.js).',
        '2. Deploy "dist/" (or connect the repo) to Vercel, Netlify, Cloudflare Pages, or Firebase Hosting — all provide automatic HTTPS.',
        '3. For self-hosting on Nginx/VPS, issue a free Let’s Encrypt SSL certificate via Certbot and serve "dist/" over port 443 with SPA fallback to index.html.',
        '4. Open the HTTPS link in Android Chrome and tap Install App — all Mandi data remains offline-ready in device IndexedDB.',
      ],
      manifestCheckTitle: 'PWA Readiness',
    },
    quickAamad: {
      title: 'Quick Aamad (Bulk Entry)',
      subtitle: 'Enter multiple Aamad entries in a spreadsheet grid. Use Tab / Enter to jump to the next cell.',
      dateLabel: 'Aamad Date',
      addRow: '+ Add Row',
      clearGrid: 'Clear Grid',
      saveAll: 'Save All',
      savingAll: 'Saving...',
      draftSavedBadge: 'Draft auto-saved',
      kisanCol: 'Kisan (Name / Code / Village)',
      cropCol: 'Crop',
      bagsCol: 'Bags',
      oldBagsCol: 'Old Bags',
      newBagsCol: 'New (Jute)',
      totalBagsCol: 'Total Bags',
      weightCol: 'Weight (Qtl)',
      rateCol: 'Rate (₹/Qtl)',
      amountCol: 'Amount (₹)',
      totalAmountLabel: 'Total Amount',
      autoTag: 'Auto',
      qualityCol: 'Quality Note',
      searchKisanPlaceholder: 'Search Kisan...',
      noMatchText: 'No matching Kisan',
      newKisanBtn: '+ New Kisan',
      newKisanTitle: 'Quick Add New Kisan',
      newKisanSave: 'Create Kisan',
      totalRowsLabel: 'Valid Rows',
      invalidRowsWarn: 'Incomplete / Invalid Rows',
      missingKisanErr: 'Select a Kisan',
      missingQtyErr: 'Enter Bags or Weight > 0',
      fixInvalidRowsErr: 'Fix or clear the rows highlighted in red before saving.',
      noValidRowsErr: 'Enter at least 1 valid row before saving.',
      savedBatchTitle: 'Saved Aamad Slips',
      savedBatchSubtitle: 'Print or share individual slips below, or start entering your next batch.',
      printSlip: 'Print Slip',
      pdfSlip: 'PDF',
      whatsappSlip: 'WhatsApp',
      printAllSlips: 'Print All Slips (1 A4 Each)',
      dismissResults: 'Hide',
      keyboardHint: 'Tip: Press Tab or Enter to move to next cell',
    },
    quickBoli: {
      title: 'Quick Boli (Bulk Sale & J-Form)',
      subtitle: 'Fast spreadsheet entry creating Boli & J-Form per row.',
      dateLabel: 'Boli Date',
      topBuyerLabel: 'Agency / Buyer (All Rows)',
      selectBuyerPlaceholder: 'Select buyer...',
      addRow: '+ Add Row',
      clearGrid: 'Clear',
      saveAll: 'Save All',
      savingAll: 'Saving...',
      draftSavedBadge: 'Draft saved',
      kisanCol: 'Kisan',
      slipCol: 'Aamad Slip',
      partyCol: 'Party (Payee)',
      buyerCol: 'Agency / Buyer',
      oldBagsCol: 'Old Bags',
      newBagsCol: 'New (Jute)',
      totalBagsCol: 'Total Bags',
      weightCol: 'Weight (Qtl)',
      rateCol: 'Rate (₹/Qtl)',
      amountCol: 'Amount (₹)',
      commissionCol: 'Commission (₹)',
      totalAmountLabel: 'Total Amount',
      totalCommissionLabel: 'Total Commission',
      autoTag: 'Auto',
      searchKisanPlaceholder: 'Search Kisan...',
      noMatchText: 'No matching Kisan',
      noPendingSlipOpt: 'No pending slip',
      noPendingSlipErr: 'No pending Aamad slip for this Kisan',
      missingKisanErr: 'Select a Kisan',
      missingSlipErr: 'Select an Aamad slip',
      missingPartyErr: 'Select a Party',
      missingBuyerErr: 'Select Agency / Buyer',
      missingQtyRateErr: 'Enter Bags, Weight & Rate > 0',
      exceedsRemainingErr: 'Bags exceed slip remaining',
      dateBeforeAamadErr: 'Boli date is earlier than Aamad date',
      fixInvalidRowsErr: 'Fix or clear rows highlighted in red (including excess bags) before saving.',
      noValidRowsErr: 'Enter at least 1 valid row before saving.',
      noBuyersWarn: 'Add a Buyer / Agency in the Boli page first.',
      totalRowsLabel: 'Valid Rows',
      invalidRowsWarn: 'Incomplete / Invalid Rows',
      savedBatchTitle: 'Saved Boli & J-Forms',
      savedBatchSubtitle: 'Print or share individual slips below, or start entering your next batch.',
      printSlip: 'Print',
      pdfSlip: 'PDF',
      whatsappSlip: 'WhatsApp',
      printAllSlips: 'Print All Slips (1 A4 Each)',
      dismissResults: 'Hide',
      keyboardHint: 'Tip: Press Tab or Enter to move to next cell',
      pendingSlipsCount: 'pending',
      noSlipsHint: 'No pending',
      remainingShort: 'Rem',
    },
    balanceBags: {
      title: 'Balance Bags',
      subtitle: 'Main Kisan-wise Aamad, Sold, and Balance Bags/Qtl summary & running ledger.',
      asOnDate: 'As on Date',
      onlyBalancePositive: 'Only balance > 0',
      searchPlaceholder: 'Search Kisan name, code, village, or mobile...',
      backToList: '← Back to List',
      fromDate: 'From',
      toDate: 'To',
      closingAsOn: 'Closing as on To',
      exportExcel: 'Excel (.xlsx)',
      printA4: 'Print (A4)',
      checkBadge: 'CHECK · Total Mismatch!',
      checkMismatchWarn: 'Warning: Totals differ between sections — please verify underlying records.',
      totalsRow: 'Totals',
      emptyList: 'No Kisans found for the selected filters',
      emptySlips: 'No Aamad slips recorded up to this date',
      emptyAamadRange: 'No Aamad slips in this date range',
      emptyBoliRange: 'No Boli entries in this date range',
      emptyLedger: 'No transactions in this date range',
      col: {
        code: 'Code',
        name: 'Name',
        village: 'Village',
        aadhaar: 'Aadhaar',
        aamadBags: 'Aamad Bags',
        soldBags: 'Sold Bags',
        balanceBags: 'Balance Bags',
        balanceQtl: 'Balance Qtl',
        status: 'Status',
        party: 'Party',
        relation: 'Relation',
        bagsSold: 'Bags Sold',
        qtl: 'Qtl',
        amount: 'Amount (₹)',
        date: 'Date',
        slipNo: 'Slip No.',
        crop: 'Crop',
        oldBags: 'Old',
        newBags: 'New',
        totalBags: 'Total Bags',
        jformNo: 'J-Form No.',
        agency: 'Agency',
        rate: 'Rate (₹)',
        particulars: 'Particulars',
        plusAamad: 'Aamad (+)',
        minusBoli: 'Boli (-)',
        balanceAfter: 'Balance',
      },
      sec: {
        partyWise: 'b. Party-wise Breakdown',
        slipWise: 'c. Slip-wise Balance (as on To date)',
        aamadInRange: 'd. Aamad in Range',
        boliInRange: 'e. Boli in Range',
        runningLedger: 'f. Running Bag Ledger',
        openingBalance: 'Opening Balance',
        closingBalance: 'Closing Balance',
        openingBefore: 'Before',
      },
    },
    labourGroups: {
      title: 'Labour Groups (Auto Quick Aamad Labour)',
      subtitle: 'Configure per-bag rate and default group. Quick Aamad auto-adds labour using the default group.',
      addBtn: 'Add Labour Group',
      addTitle: 'Add Labour Group',
      editTitle: 'Edit Labour Group',
      groupName: 'Group Name',
      ratePerBag: 'Rate per Bag (₹)',
      defaultFlag: 'Default Group (used for Quick Aamad)',
      setDefaultBtn: 'Set Default',
      defaultBadge: 'Default',
      empty: 'No labour groups added yet. Add a group to enable auto labour on Quick Aamad.',
      exampleHint: 'Example: 100 bags × ₹8 = ₹800',
    },
    cropSelector: {
      label: 'Crop',
      allCrops: 'All crops',
      lockedHint: 'Locked by header crop',
      debtCommonBadge: 'All crops (Common)',
      headingCropPrefix: 'Crop',
    },
  },
};
