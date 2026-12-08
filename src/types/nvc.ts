export type Role = 'admin' | 'mahashakha' | 'shakha' | 'officer';

export type UserStatus = 'active' | 'inactive';

export type WorkloadCategory =
  | 'office_monitoring'
  | 'complaint_investigation'
  | 'report_writing'
  | 'meeting_prep'
  | 'correspondence'
  | 'technical_audit'
  | 'asset_declaration'
  | 'other';

export type ComplaintStage =
  | 'entry'
  | 'meeting_submit'
  | 'minute_prep'
  | 'correspondence'
  | 'memo_decision'
  | 'implementation_letter'
  | 'implementation_followup'
  | 'disposed'
  | 'other';

export type TimeGranularity = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';

export interface StaffProfile {
  uid: string;
  fullName: string;
  designation: string;
  role: Role;
  mahashakhaId: string;
  shakhaId: string;
  supervisorId: string;
  supervisorName: string;
  assignedMinistry: string;
  assignedProvince: number; // 0 = All / Central, 1..7 = Provinces
  assignedMinistries?: string[];
  assignedProvinces?: number[];
  status: UserStatus;
  inviteId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivate {
  uid: string;
  email: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserInvite {
  id: string;
  email: string;
  fullName: string;
  designation: string;
  role: Role;
  mahashakhaId: string;
  shakhaId: string;
  assignedMinistry: string;
  assignedProvince: number;
  assignedMinistries?: string[];
  assignedProvinces?: number[];
  status: UserStatus;
  claimedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShakhaLeader {
  shakhaId: string;
  mahashakhaId: string;
  chiefUid: string;
  chiefName: string;
  chiefDesignation: string;
  updatedAt?: unknown;
}

export interface WorkloadEntry {
  id: string;
  officerId: string;
  officerName: string;
  mahashakhaId: string;
  shakhaId: string;
  bsDate: string; // YYYY-MM-DD (2080-2090)
  bsYear: number;
  bsMonth: number;
  bsDay: number;
  category: WorkloadCategory;
  investigationStage: string;
  subject: string;
  ministry: string;
  province: number;
  district: string;
  municipality: string;
  taskCount: number;
  durationMinutes: number;
  remarks: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WorkloadEntryInput = Pick<
  WorkloadEntry,
  | 'bsDate'
  | 'category'
  | 'investigationStage'
  | 'subject'
  | 'ministry'
  | 'province'
  | 'district'
  | 'municipality'
  | 'taskCount'
  | 'durationMinutes'
  | 'remarks'
>;

export interface ComplaintLog {
  id: string;
  officerId: string;
  officerName: string;
  mahashakhaId: string;
  shakhaId: string;
  bsDate: string; // YYYY-MM-DD (2080-2090)
  bsYear: number;
  bsMonth: number;
  bsDay: number;
  ministry: string;
  province: number;
  district: string;
  municipality: string;
  receivedCount: number;
  disposedCount: number;
  stage: ComplaintStage;
  subject: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
