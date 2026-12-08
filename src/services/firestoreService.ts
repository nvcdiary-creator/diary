import {
  addDoc,
  collection,
  deleteDoc,
  documentId,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  getShakhaById,
} from '../constants/orgStructure';
import {
  ComplaintLog,
  ComplaintStage,
  Role,
  ShakhaLeader,
  StaffProfile,
  UserInvite,
  UserStatus,
  WorkloadEntry,
  WorkloadEntryInput,
} from '../types/nvc';
import { parseBsDate } from '../utils/nepaliBridge';
import {
  ALL_MINISTRIES,
  getAssignedMinistries,
  getAssignedProvinces,
} from '../utils/staffAssignments';

function clampStr(val: string, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

function clampNum(val: number, min: number, max: number): number {
  const n = Number(val);
  if (Number.isNaN(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function normalizeAssignedMinistries(values: string[]): string[] {
  const ministries = Array.from(
    new Set(values.map((value) => clampStr(value, 160)).filter(Boolean))
  );
  return ministries.includes(ALL_MINISTRIES)
    ? [ALL_MINISTRIES]
    : ministries.slice(0, 25);
}

function normalizeAssignedProvinces(values: number[]): number[] {
  const provinces = Array.from(
    new Set(values.filter((value) => Number.isInteger(value) && value >= 0 && value <= 7))
  );
  return provinces.includes(0) ? [0] : provinces.slice(0, 7);
}

function requireAssignments(ministries: string[], provinces: number[]): void {
  if (!ministries.length || !provinces.length) {
    throw new Error('कम्तीमा एक मन्त्रालय/निकाय र प्रदेश जिम्मेवारी छान्नुहोस्।');
  }
}

export async function getStaffProfile(uid: string): Promise<StaffProfile | null> {
  const path = `staffProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'staffProfiles', uid));
    if (!snap.exists()) return null;
    return snap.data() as StaffProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getShakhaLeader(shakhaId: string): Promise<ShakhaLeader | null> {
  const path = `shakhaLeaders/${shakhaId}`;
  try {
    const snap = await getDoc(doc(db, 'shakhaLeaders', shakhaId));
    if (!snap.exists()) return null;
    return snap.data() as ShakhaLeader;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function findPendingInviteByEmail(email: string): Promise<UserInvite | null> {
  const path = 'userInvites';
  try {
    const q = query(
      collection(db, path),
      where('email', '==', email.toLowerCase()),
      limit(5)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const data = d.data() as Omit<UserInvite, 'id'>;
      if (!data.claimedByUid) {
        return { id: d.id, ...data };
      }
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function bootstrapAdminProfile(
  uid: string,
  email: string,
  displayName: string
): Promise<StaffProfile> {
  const batch = writeBatch(db);
  const fullName = clampStr(displayName || 'प्रणाली प्रशासक', 120);
  const profile: StaffProfile = {
    uid,
    fullName,
    designation: 'प्रणाली प्रशासक',
    role: 'admin',
    mahashakhaId: 'mahashakha_1',
    shakhaId: 'shakha_1_a',
    supervisorId: '',
    supervisorName: 'सचिव',
    assignedMinistry: 'सबै मन्त्रालय तथा प्रदेश',
    assignedProvince: 0,
    assignedMinistries: [ALL_MINISTRIES],
    assignedProvinces: [0],
    status: 'active',
  };

  batch.set(doc(db, 'admins', uid), {
    uid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'staffProfiles', uid), {
    ...profile,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'userPrivate', uid), {
    uid,
    email: clampStr(email.toLowerCase(), 160),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staffProfiles/${uid}`);
  }
}

export async function registerUserProfile(params: {
  uid: string;
  email: string;
  fullName: string;
  designation: string;
  shakhaId: string;
  assignedMinistries: string[];
  assignedProvinces: number[];
  invite?: UserInvite | null;
}): Promise<StaffProfile> {
  const {
    uid,
    email,
    fullName,
    designation,
    shakhaId,
    assignedMinistries: inputMinistries,
    assignedProvinces: inputProvinces,
    invite,
  } = params;
  const finalShakhaId = invite ? invite.shakhaId : shakhaId;
  const shakhaDef = getShakhaById(finalShakhaId);
  const mahashakhaId = invite ? invite.mahashakhaId : shakhaDef?.mahashakhaId || 'mahashakha_1';
  const role: Role = invite ? invite.role : 'officer';
  const status: UserStatus = invite ? invite.status : 'active';
  const assignedMinistries = normalizeAssignedMinistries(
    invite ? getAssignedMinistries(invite) : inputMinistries
  );
  const assignedProvinces = normalizeAssignedProvinces(
    invite ? getAssignedProvinces(invite) : inputProvinces
  );
  requireAssignments(assignedMinistries, assignedProvinces);

  const leader = await getShakhaLeader(finalShakhaId);
  const supervisorId = leader ? leader.chiefUid : '';
  const supervisorName = leader
    ? `${leader.chiefName} (${leader.chiefDesignation})`
    : `${shakhaDef?.name || 'सम्बन्धित शाखा'} प्रमुख`;

  const profileData: Record<string, unknown> = {
    uid,
    fullName: clampStr(fullName, 120),
    designation: clampStr(designation, 100),
    role,
    mahashakhaId,
    shakhaId: finalShakhaId,
    supervisorId,
    supervisorName: clampStr(supervisorName, 120),
    assignedMinistry: assignedMinistries[0],
    assignedProvince: assignedProvinces[0],
    assignedMinistries,
    assignedProvinces,
    status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (invite) {
    profileData.inviteId = invite.id;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'staffProfiles', uid), profileData);
  batch.set(doc(db, 'userPrivate', uid), {
    uid,
    email: clampStr(email.toLowerCase(), 160),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (invite) {
    batch.update(doc(db, 'userInvites', invite.id), {
      claimedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return profileData as unknown as StaffProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staffProfiles/${uid}`);
  }
}

export async function listScopedStaff(profile: StaffProfile): Promise<StaffProfile[]> {
  const path = 'staffProfiles';
  try {
    let q;
    if (profile.role === 'admin') {
      q = query(collection(db, path), limit(200));
    } else if (profile.role === 'mahashakha') {
      q = query(
        collection(db, path),
        where('mahashakhaId', '==', profile.mahashakhaId),
        limit(150)
      );
    } else if (profile.role === 'shakha') {
      q = query(
        collection(db, path),
        where('shakhaId', '==', profile.shakhaId),
        limit(100)
      );
    } else {
      q = query(collection(db, path), where('uid', '==', profile.uid), limit(10));
    }
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StaffProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listUserInvitesAdmin(): Promise<UserInvite[]> {
  const path = 'userInvites';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserInvite, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listUserPrivateEmailsAdmin(): Promise<Record<string, string>> {
  const path = 'userPrivate';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    const map: Record<string, string> = {};
    snap.docs.forEach((d) => {
      const data = d.data() as { uid: string; email: string };
      map[data.uid] = data.email;
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createInviteAdmin(input: {
  email: string;
  fullName: string;
  designation: string;
  role: Role;
  shakhaId: string;
  assignedMinistries: string[];
  assignedProvinces: number[];
  status: UserStatus;
}): Promise<string> {
  const path = 'userInvites';
  const shakhaDef = getShakhaById(input.shakhaId);
  const mahashakhaId = shakhaDef?.mahashakhaId || 'mahashakha_1';
  const assignedMinistries = normalizeAssignedMinistries(input.assignedMinistries);
  const assignedProvinces = normalizeAssignedProvinces(input.assignedProvinces);
  requireAssignments(assignedMinistries, assignedProvinces);
  try {
    const ref = await addDoc(collection(db, path), {
      email: clampStr(input.email.toLowerCase(), 160),
      fullName: clampStr(input.fullName, 120),
      designation: clampStr(input.designation, 100),
      role: input.role,
      mahashakhaId,
      shakhaId: input.shakhaId,
      assignedMinistry: assignedMinistries[0],
      assignedProvince: assignedProvinces[0],
      assignedMinistries,
      assignedProvinces,
      status: input.status,
      claimedByUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInviteAdmin(
  inviteId: string,
  input: {
    fullName: string;
    designation: string;
    role: Role;
    shakhaId: string;
    assignedMinistries: string[];
    assignedProvinces: number[];
    status: UserStatus;
  }
): Promise<void> {
  const path = `userInvites/${inviteId}`;
  const shakhaDef = getShakhaById(input.shakhaId);
  const mahashakhaId = shakhaDef?.mahashakhaId || 'mahashakha_1';
  const assignedMinistries = normalizeAssignedMinistries(input.assignedMinistries);
  const assignedProvinces = normalizeAssignedProvinces(input.assignedProvinces);
  requireAssignments(assignedMinistries, assignedProvinces);
  try {
    await updateDoc(doc(db, 'userInvites', inviteId), {
      fullName: clampStr(input.fullName, 120),
      designation: clampStr(input.designation, 100),
      role: input.role,
      mahashakhaId,
      shakhaId: input.shakhaId,
      assignedMinistry: assignedMinistries[0],
      assignedProvince: assignedProvinces[0],
      assignedMinistries,
      assignedProvinces,
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInviteAdmin(inviteId: string): Promise<void> {
  const path = `userInvites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'userInvites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateStaffProfileAdmin(
  targetUid: string,
  input: {
    fullName: string;
    designation: string;
    role: Role;
    shakhaId: string;
    assignedMinistries: string[];
    assignedProvinces: number[];
    status: UserStatus;
  }
): Promise<void> {
  const path = `staffProfiles/${targetUid}`;
  const shakhaDef = getShakhaById(input.shakhaId);
  const mahashakhaId = shakhaDef?.mahashakhaId || 'mahashakha_1';
  const assignedMinistries = normalizeAssignedMinistries(input.assignedMinistries);
  const assignedProvinces = normalizeAssignedProvinces(input.assignedProvinces);
  requireAssignments(assignedMinistries, assignedProvinces);

  const leader = await getShakhaLeader(input.shakhaId);
  const supervisorId =
    input.role === 'officer' && leader ? leader.chiefUid : '';
  const supervisorName =
    input.role === 'officer' && leader
      ? `${leader.chiefName} (${leader.chiefDesignation})`
      : input.role === 'shakha'
      ? 'महाशाखा प्रमुख'
      : input.role === 'mahashakha'
      ? 'सचिव'
      : `${shakhaDef?.name || ''} प्रमुख`;

  const batch = writeBatch(db);
  batch.update(doc(db, 'staffProfiles', targetUid), {
    fullName: clampStr(input.fullName, 120),
    designation: clampStr(input.designation, 100),
    role: input.role,
    mahashakhaId,
    shakhaId: input.shakhaId,
    supervisorId,
    supervisorName: clampStr(supervisorName, 120),
    assignedMinistry: assignedMinistries[0],
    assignedProvince: assignedProvinces[0],
    assignedMinistries,
    assignedProvinces,
    status: input.status,
    updatedAt: serverTimestamp(),
  });

  if (input.role === 'shakha') {
    batch.set(doc(db, 'shakhaLeaders', input.shakhaId), {
      shakhaId: input.shakhaId,
      mahashakhaId,
      chiefUid: targetUid,
      chiefName: clampStr(input.fullName, 120),
      chiefDesignation: clampStr(input.designation, 100),
      updatedAt: serverTimestamp(),
    });
  }

  if (input.role === 'admin') {
    batch.set(doc(db, 'admins', targetUid), {
      uid: targetUid,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStaffProfileAdmin(targetUid: string): Promise<void> {
  const path = `staffProfiles/${targetUid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'staffProfiles', targetUid));
  batch.delete(doc(db, 'userPrivate', targetUid));
  batch.delete(doc(db, 'admins', targetUid));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =========================================================================
// Workload Entries & Complaint Logs
// =========================================================================

function scopedRecordQuery(profile: StaffProfile, path: 'workloadEntries' | 'complaintLogs') {
  const records = collection(db, path);
  if (profile.role === 'admin') {
    return query(records, orderBy('bsDate', 'desc'), limit(400));
  }
  if (profile.role === 'mahashakha') {
    return query(records, where('mahashakhaId', '==', profile.mahashakhaId), limit(300));
  }
  if (profile.role === 'shakha') {
    return query(records, where('shakhaId', '==', profile.shakhaId), limit(250));
  }
  return query(records, where('officerId', '==', profile.uid), limit(200));
}

function mapWorkloads(snapshot: { docs: Array<{ id: string; data: () => object }> }) {
  return snapshot.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkloadEntry, 'id'>) }))
    .sort((a, b) => (b.bsDate || '').localeCompare(a.bsDate || ''));
}

function mapComplaints(snapshot: { docs: Array<{ id: string; data: () => object }> }) {
  return snapshot.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<ComplaintLog, 'id'>) }))
    .sort((a, b) => (b.bsDate || '').localeCompare(a.bsDate || ''));
}

export async function listScopedWorkloadEntries(
  profile: StaffProfile
): Promise<WorkloadEntry[]> {
  const path = 'workloadEntries';
  try {
    return mapWorkloads(await getDocs(scopedRecordQuery(profile, path)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeScopedWorkloadEntries(
  profile: StaffProfile,
  onData: (entries: WorkloadEntry[]) => void,
  onError: (error: Error) => void
): () => void {
  return onSnapshot(
    scopedRecordQuery(profile, 'workloadEntries'),
    (snap) => onData(mapWorkloads(snap)),
    onError
  );
}

export async function listScopedComplaintLogs(
  profile: StaffProfile
): Promise<ComplaintLog[]> {
  const path = 'complaintLogs';
  try {
    return mapComplaints(await getDocs(scopedRecordQuery(profile, path)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeScopedComplaintLogs(
  profile: StaffProfile,
  onData: (entries: ComplaintLog[]) => void,
  onError: (error: Error) => void
): () => void {
  return onSnapshot(
    scopedRecordQuery(profile, 'complaintLogs'),
    (snap) => onData(mapComplaints(snap)),
    onError
  );
}

function normalizeWorkloadInput(input: WorkloadEntryInput) {
  const parsed = parseBsDate(input.bsDate);
  return {
    bsDate: input.bsDate,
    bsYear: clampNum(parsed.year, 2080, 2090),
    bsMonth: clampNum(parsed.month, 1, 12),
    bsDay: clampNum(parsed.day, 1, 32),
    category: input.category,
    investigationStage: clampStr(input.investigationStage, 60),
    subject: clampStr(input.subject, 300),
    ministry: clampStr(input.ministry, 160),
    province: clampNum(input.province, 0, 7),
    district: clampStr(input.district, 80),
    municipality: clampStr(input.municipality, 100),
    taskCount: clampNum(input.taskCount, 1, 10000),
    durationMinutes: clampNum(input.durationMinutes, 1, 1440),
    remarks: clampStr(input.remarks, 500),
  };
}

export async function createWorkloadEntry(
  profile: StaffProfile,
  input: WorkloadEntryInput
): Promise<WorkloadEntry> {
  const path = 'workloadEntries';
  const payload = {
    officerId: profile.uid,
    officerName: clampStr(profile.fullName, 120),
    mahashakhaId: profile.mahashakhaId,
    shakhaId: profile.shakhaId,
    ...normalizeWorkloadInput(input),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, ...(payload as Omit<WorkloadEntry, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWorkloadEntry(
  entryId: string,
  input: WorkloadEntryInput
): Promise<void> {
  const path = `workloadEntries/${entryId}`;
  try {
    await updateDoc(doc(db, 'workloadEntries', entryId), {
      ...normalizeWorkloadInput(input),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWorkloadEntry(entryId: string): Promise<void> {
  const path = `workloadEntries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'workloadEntries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createComplaintLog(
  profile: StaffProfile,
  input: {
    bsDate: string;
    ministry: string;
    province: number;
    district: string;
    municipality: string;
    receivedCount: number;
    disposedCount: number;
    stage: ComplaintStage;
    subject: string;
  }
): Promise<ComplaintLog> {
  const path = 'complaintLogs';
  const parsed = parseBsDate(input.bsDate);
  const payload = {
    officerId: profile.uid,
    officerName: clampStr(profile.fullName, 120),
    mahashakhaId: profile.mahashakhaId,
    shakhaId: profile.shakhaId,
    bsDate: input.bsDate,
    bsYear: clampNum(parsed.year, 2080, 2090),
    bsMonth: clampNum(parsed.month, 1, 12),
    bsDay: clampNum(parsed.day, 1, 32),
    ministry: clampStr(input.ministry, 160),
    province: clampNum(input.province, 0, 7),
    district: clampStr(input.district, 80),
    municipality: clampStr(input.municipality, 100),
    receivedCount: clampNum(input.receivedCount, 0, 5000),
    disposedCount: clampNum(input.disposedCount, 0, 5000),
    stage: input.stage,
    subject: clampStr(input.subject, 300),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, ...(payload as Omit<ComplaintLog, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteComplaintLog(logId: string): Promise<void> {
  const path = `complaintLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'complaintLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function isBootstrapAdminEmail(email?: string | null): boolean {
  return (email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
}

export async function deleteSeededSampleRecordsAdmin(adminProfile: StaffProfile): Promise<void> {
  if (adminProfile.role !== 'admin') {
    throw new Error('नमूना तथ्याङ्क हटाउन प्रणाली प्रशासकको अनुमति आवश्यक छ।');
  }

  const sampleCollections = [
    { path: 'workloadEntries', prefix: 'sample_wl_' },
    { path: 'complaintLogs', prefix: 'sample_cmp_' },
  ];

  for (const { path, prefix } of sampleCollections) {
    while (true) {
      let sampleDocs;
      try {
        sampleDocs = await getDocs(
          query(
            collection(db, path),
            where(documentId(), '>=', prefix),
            where(documentId(), '<', `${prefix}\uf8ff`),
            limit(450)
          )
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, path);
      }

      if (sampleDocs.empty) break;

      const batch = writeBatch(db);
      sampleDocs.docs.forEach((sampleDoc) => batch.delete(sampleDoc.ref));
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    }
  }
}
