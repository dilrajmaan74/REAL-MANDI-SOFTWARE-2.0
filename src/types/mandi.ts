export type Lang = 'pa' | 'en';

export type CropCode = 'kanak' | 'jhona' | 'makki';

export type TabName =
  | 'firms'
  | 'firm_settings'
  | 'firm_crop_settings'
  | 'kisan'
  | 'aamad'
  | 'bardana'
  | 'labour_groups'
  | 'labour_rates'
  | 'labour_work'
  | 'labour_payments'
  | 'buyers'
  | 'boli'
  | 'jforms'
  | 'kisan_payments'
  | 'udhaar'
  | 'wapsi'
  | 'transporters'
  | 'lifting'
  | 'hisaab'
  | 'roker_accounts'
  | 'roker_vouchers'
  | 'roker_day_close'
  | 'seasons';

export type ModuleKey =
  | 'dashboard'
  | 'kisan'
  | 'aamad'
  | 'quick_aamad'
  | 'bardana'
  | 'labour'
  | 'boli'
  | 'quick_boli'
  | 'balance_bags'
  | 'jform'
  | 'payment'
  | 'udhaar'
  | 'lifting'
  | 'hisaab'
  | 'roker'
  | 'reminders'
  | 'reports'
  | 'backup'
  | 'settings';

export interface BaseRecord {
  id: string;
  firm_id: string;
  season_year?: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}

export interface Firm extends BaseRecord {
  name: string;
  address: string;
  mobile: string;
  license_no: string;
  logo_url: string;
}

export type UdhaarAllocationMode = 'interest_first' | 'principal_first';

export type PdfShareDocType =
  | 'aamad'
  | 'boli'
  | 'payment'
  | 'wapsi'
  | 'hisaab'
  | 'ledger'
  | 'report'
  | 'reminder';

export type MessageTemplates = Record<PdfShareDocType, string>;

export interface FirmSettings extends BaseRecord {
  season_year: string;
  default_interest_rate_monthly: number;
  udhaar_allocation_mode?: UdhaarAllocationMode;
  udhaar_free_days?: number;
  show_kisan_photo_on_slips?: boolean;
  message_templates?: Partial<MessageTemplates>;
}

export interface KisanPhotoRecord {
  kisan_id: string;
  firm_id: string;
  data_url: string;
  byte_size: number;
  width: number;
  height: number;
  updated_at: string;
}

export interface FirmCropSetting extends BaseRecord {
  crop_code: CropCode;
  commission_per_quintal: number;
  bag_weight_kg?: number | null;
  is_active: boolean;
}

export type KisanKind = 'main' | 'linked';

export type LinkedRelation =
  | 'brother'
  | 'sister'
  | 'mother'
  | 'father'
  | 'wife'
  | 'son'
  | 'thekedar'
  | 'other';

export interface Kisan extends BaseRecord {
  kind?: KisanKind;
  main_kisan_id?: string;
  relation?: LinkedRelation;
  remarks?: string;
  code: string;
  name: string;
  father_name: string;
  village: string;
  mobile: string;
  aadhaar_no: string;
  bank_account: string;
  ifsc: string;
  bank_name?: string;
  branch?: string;
  bank_city?: string;
  interest_rate_monthly: number;
  credit_limit: number;
  opening_balance: number;
  opening_interest_due?: number;
  opening_balance_date?: string;
  is_active: boolean;
}

export interface IfscDetails {
  ifsc: string;
  bank_name: string;
  branch: string;
  bank_city: string;
  cached_at?: string;
}

export type AamadStatus = 'pending' | 'partly_sold' | 'sold' | 'over_sold';

export interface Aamad extends BaseRecord {
  slip_no: string;
  date: string;
  kisan_id: string;
  crop_code: CropCode;
  old_bags?: number;
  new_bags?: number;
  bags: number;
  weight_qtl: number;
  rate_per_qtl?: number;
  amount?: number;
  labour_group_id?: string;
  labour_group?: string;
  labour_rate?: number;
  labour_amount?: number;
  moisture_pct: number;
  vehicle_no: string;
  quality_note: string;
  status: AamadStatus;
}

export type BardanaType = 'issue' | 'return';

export type BardanaBagType = 'old' | 'new';

export interface Bardana extends BaseRecord {
  date: string;
  kisan_id: string;
  type: BardanaType;
  bag_type?: BardanaBagType;
  bags: number;
  remarks: string;
}

export type LabourWorkType = 'bharai' | 'tulai' | 'safai' | 'palledari';

export type LabourUnit = 'bag' | 'qtl';

export type LabourPaymentMode = 'cash' | 'upi';

export interface LabourGroup extends BaseRecord {
  name: string;
  mobile: string;
  rate_per_bag?: number;
  is_default?: boolean;
  is_active: boolean;
}

export interface LabourRate extends BaseRecord {
  work_type: LabourWorkType;
  crop_code: CropCode;
  unit: LabourUnit;
  rate: number;
}

export interface LabourWork extends BaseRecord {
  date: string;
  group_id: string;
  work_type: LabourWorkType;
  crop_code: CropCode;
  aamad_id: string;
  unit: LabourUnit;
  quantity: number;
  rate: number;
  amount: number;
}

export interface LabourPayment extends BaseRecord {
  date: string;
  group_id: string;
  mode: LabourPaymentMode;
  amount: number;
  remarks: string;
}

export type BuyerType = 'govt_agency' | 'private_buyer';

export interface Buyer extends BaseRecord {
  name: string;
  type: BuyerType;
  mobile: string;
  is_active: boolean;
}

export type BoliPaymentStatus = 'unpaid' | 'partly_paid' | 'paid';

export type BoliLiftingStatus = 'not_lifted' | 'partly_lifted' | 'lifted';

export interface Boli extends BaseRecord {
  date: string;
  aamad_id: string;
  kisan_id: string;
  party_kisan_id?: string;
  crop_code: CropCode;
  buyer_id: string;
  rate_per_qtl: number;
  weight_qtl: number;
  bags: number;
  old_bags?: number;
  new_bags?: number;
  total_amount: number;
  commission_rate: number;
  commission_amount: number;
  net_for_kisan: number;
  payment_status?: BoliPaymentStatus;
  lifting_status?: BoliLiftingStatus;
}

export interface JForm extends BaseRecord {
  jform_no: string;
  boli_id: string;
  date: string;
  kisan_id: string;
  party_kisan_id?: string;
  crop_code: CropCode;
  bags: number;
  old_bags?: number;
  new_bags?: number;
  weight_qtl: number;
  rate_per_qtl: number;
  amount: number;
  remarks: string;
}

export type KisanPaymentMode =
  | 'portal'
  | 'bank_transfer'
  | 'cash'
  | 'upi'
  | 'cheque';

export interface KisanPayment extends BaseRecord {
  date: string;
  kisan_id: string;
  payee_kisan_id?: string;
  boli_id: string;
  jform_id: string;
  jform_no: string;
  mode: KisanPaymentMode;
  amount: number;
  reference_no: string;
  remarks: string;
}

export type UdhaarType =
  | 'cash'
  | 'upi'
  | 'bank'
  | 'khad'
  | 'beej'
  | 'dawai'
  | 'other';

export interface Udhaar extends BaseRecord {
  date: string;
  kisan_id: string;
  type: UdhaarType;
  item_name: string;
  item_qty: string;
  amount: number;
  interest_rate_monthly: number;
  remarks: string;
}

export type WapsiMode = 'cash' | 'upi' | 'bank' | 'cheque' | 'fasal_adjust';

export interface Wapsi extends BaseRecord {
  receipt_no: string;
  date: string;
  kisan_id: string;
  mode: WapsiMode;
  amount: number;
  upi_ref: string;
  remarks: string;
}

export interface Transporter extends BaseRecord {
  name: string;
  mobile: string;
  is_active: boolean;
}

export type TransportPaidBy = 'firm' | 'buyer';

export type TransportPaymentStatus = 'unpaid' | 'paid';

export interface Lifting extends BaseRecord {
  date: string;
  boli_id: string;
  jform_no: string;
  buyer_id: string;
  kisan_id: string;
  crop_code: CropCode;
  truck_no: string;
  driver_name: string;
  driver_mobile: string;
  bags: number;
  weight_qtl: number;
  destination: string;
  gate_pass_no: string;
  shortage_qtl: number;
  remarks: string;
  transporter_id: string;
  transporter_name: string;
  transport_amount: number;
  transport_paid_by: TransportPaidBy;
  transport_payment_status: TransportPaymentStatus;
}

export type HisaabStatus = 'draft' | 'final';

export type HisaabCropFilter = CropCode | 'all';

export interface HisaabDeductionLine {
  id: string;
  label: string;
  amount: number;
}

export interface HisaabBoliSnapshot {
  boli_id: string;
  jform_no: string;
  date: string;
  crop_code: CropCode;
  buyer_name: string;
  party_kisan_id?: string;
  party_label?: string;
  relation?: LinkedRelation | 'self';
  weight_qtl: number;
  rate_per_qtl: number;
  total_amount: number;
  commission_amount: number;
  net_for_kisan: number;
  paid_amount: number;
}

export interface HisaabSegmentSnapshot {
  fromDate: string;
  toDate: string;
  principal: number;
  ratePerMonthPct: number;
  months: number;
  days: number;
  interest: number;
}

export interface Hisaab extends BaseRecord {
  hisaab_no: string;
  kisan_id: string;
  season_year: string;
  crop_filter: HisaabCropFilter;
  settlement_date: string;
  status: HisaabStatus;
  gross_sale: number;
  commission_total: number;
  labour_deduction?: number;
  deductions: HisaabDeductionLine[];
  other_deductions_total: number;
  payments_made: number;
  amount_available: number;
  udhaar_principal_due: number;
  udhaar_interest_due: number;
  udhaar_total_due: number;
  adjust_amount: number;
  remaining_payable: number;
  remaining_udhaar_due: number;
  wapsi_id: string;
  wapsi_receipt_no: string;
  finalized_at: string;
  remarks: string;
  boli_rows: HisaabBoliSnapshot[];
  interest_segments: HisaabSegmentSnapshot[];
}

export type RokerAccountType = 'cash' | 'bank_upi';

export interface RokerAccount extends BaseRecord {
  name: string;
  account_type: RokerAccountType;
  opening_balance: number;
  is_active: boolean;
}

export type RokerVoucherType = 'receipt' | 'payment';

export type RokerPresetHead = 'expense' | 'rent' | 'salary' | 'chai_pani' | 'other';

export interface RokerVoucher extends BaseRecord {
  voucher_no: string;
  date: string;
  type: RokerVoucherType;
  account_id: string;
  party_name: string;
  head: string;
  amount: number;
  narration: string;
}

export interface RokerDayClose extends BaseRecord {
  date: string;
  expected_cash: number;
  physical_cash: number;
  difference: number;
  is_locked: boolean;
  remarks: string;
}

export type SeasonStatus = 'active' | 'closed';

export interface SeasonCarryForwardItem {
  kisan_id: string;
  prev_opening_balance: number;
  prev_opening_interest_due: number;
  prev_opening_balance_date: string;
  new_opening_balance: number;
  new_opening_interest_due: number;
  new_opening_balance_date: string;
}

export interface SeasonRecord extends BaseRecord {
  season_year: string;
  start_date: string;
  end_date?: string;
  status: SeasonStatus;
  closed_at?: string;
  reopened_at?: string;
  carry_forward_snapshot?: SeasonCarryForwardItem[];
}
