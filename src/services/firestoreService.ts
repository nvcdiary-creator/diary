import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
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
  WorkloadCategory,
  WorkloadEntry,
} from '../types/nvc';
import { getCurrentBsDate, addDaysBs, parseBsDate } from '../utils/nepaliBridge';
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
    supervisorName: 'प्रमुख आयुक्त / सचिव',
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
      ? 'प्रमुख आयुक्त / सचिव'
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

export async function listScopedWorkloadEntries(
  profile: StaffProfile
): Promise<WorkloadEntry[]> {
  const path = 'workloadEntries';
  try {
    let q;
    if (profile.role === 'admin') {
      q = query(collection(db, path), orderBy('bsDate', 'desc'), limit(400));
    } else if (profile.role === 'mahashakha') {
      q = query(
        collection(db, path),
        where('mahashakhaId', '==', profile.mahashakhaId),
        limit(300)
      );
    } else if (profile.role === 'shakha') {
      q = query(
        collection(db, path),
        where('shakhaId', '==', profile.shakhaId),
        limit(250)
      );
    } else {
      q = query(
        collection(db, path),
        where('officerId', '==', profile.uid),
        limit(200)
      );
    }
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkloadEntry, 'id'>) }))
      .sort((a, b) => (b.bsDate || '').localeCompare(a.bsDate || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listScopedComplaintLogs(
  profile: StaffProfile
): Promise<ComplaintLog[]> {
  const path = 'complaintLogs';
  try {
    let q;
    if (profile.role === 'admin') {
      q = query(collection(db, path), orderBy('bsDate', 'desc'), limit(400));
    } else if (profile.role === 'mahashakha') {
      q = query(
        collection(db, path),
        where('mahashakhaId', '==', profile.mahashakhaId),
        limit(300)
      );
    } else if (profile.role === 'shakha') {
      q = query(
        collection(db, path),
        where('shakhaId', '==', profile.shakhaId),
        limit(250)
      );
    } else {
      q = query(
        collection(db, path),
        where('officerId', '==', profile.uid),
        limit(200)
      );
    }
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ComplaintLog, 'id'>) }))
      .sort((a, b) => (b.bsDate || '').localeCompare(a.bsDate || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createWorkloadEntry(
  profile: StaffProfile,
  input: {
    bsDate: string;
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
  }
): Promise<WorkloadEntry> {
  const path = 'workloadEntries';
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

export async function seedSampleRecordsAdmin(adminProfile: StaffProfile): Promise<void> {
  if (adminProfile.role !== 'admin') return;
  const today = getCurrentBsDate();
  const batch = writeBatch(db);

  const sampleWorkloads: Array<{
    daysAgo: number;
    mahashakhaId: string;
    shakhaId: string;
    officerName: string;
    category: WorkloadCategory;
    investigationStage: string;
    subject: string;
    ministry: string;
    province: number;
    district: string;
    municipality: string;
    taskCount: number;
    durationMinutes: number;
  }> = [
    {
      daysAgo: 0,
      mahashakhaId: 'mahashakha_1',
      shakhaId: 'shakha_1_d',
      officerName: 'रामशरण अधिकारी',
      category: 'complaint_investigation',
      investigationStage: 'memo_decision',
      subject: 'स्थानीय तह खरिद प्रक्रिया छानविन सम्बन्धी टिप्पणी पेश',
      ministry: 'भूमि व्यवस्था, सहकारी, सङ्घीय मामिला तथा सामान्य प्रशासन मन्त्रालय',
      province: 3,
      district: 'काठमाडौं',
      municipality: 'काठमाडौं',
      taskCount: 3,
      durationMinutes: 210,
    },
    {
      daysAgo: 1,
      mahashakhaId: 'mahashakha_2',
      shakhaId: 'shakha_2_a',
      officerName: 'ई. सुमित्रा श्रेष्ठ',
      category: 'technical_audit',
      investigationStage: '',
      subject: 'सडक कालोपत्रे गुणस्तर तथा प्रयोगशाला नमुना परीक्षण प्रतिवेदन',
      ministry: 'पूर्वाधार विकास मन्त्रालय',
      province: 4,
      district: 'कास्की',
      municipality: 'पोखरा लेखनाथ',
      taskCount: 2,
      durationMinutes: 300,
    },
    {
      daysAgo: 2,
      mahashakhaId: 'mahashakha_1',
      shakhaId: 'shakha_1_a',
      officerName: 'कपिलदेव पाण्डे',
      category: 'office_monitoring',
      investigationStage: '',
      subject: 'जिल्ला प्रशासन तथा मालपोत कार्यालयको सेवा प्रवाह छड्के अनुगमन',
      ministry: 'गृह मन्त्रालय',
      province: 5,
      district: 'रुपन्देही',
      municipality: 'बुटवल',
      taskCount: 4,
      durationMinutes: 240,
    },
    {
      daysAgo: 4,
      mahashakhaId: 'mahashakha_1',
      shakhaId: 'shakha_1_g',
      officerName: 'सरिता पोखरेल',
      category: 'correspondence',
      investigationStage: 'implementation_followup',
      subject: 'निर्णय कार्यान्वयनको प्रगति विवरण माग सम्बन्धी पत्राचार',
      ministry: 'शिक्षा तथा खेलकुद मन्त्रालय',
      province: 1,
      district: 'मोरङ',
      municipality: 'विराटनगर',
      taskCount: 6,
      durationMinutes: 180,
    },
    {
      daysAgo: 6,
      mahashakhaId: 'mahashakha_3',
      shakhaId: 'shakha_3_a',
      officerName: 'प्र.नि. महेन्द्र थापा',
      category: 'meeting_prep',
      investigationStage: 'minute_prep',
      subject: 'उजुरी छानविन समितिको बैठक तथा माइन्युट तयारी',
      ministry: 'स्वास्थ्य तथा खाद्य स्वच्छता मन्त्रालय',
      province: 2,
      district: 'धनुषा',
      municipality: 'जनकपुरधाम',
      taskCount: 2,
      durationMinutes: 150,
    },
  ];

  sampleWorkloads.forEach((item, idx) => {
    const bsDate = addDaysBs(today, -item.daysAgo);
    const p = parseBsDate(bsDate);
    const ref = doc(db, 'workloadEntries', `sample_wl_${Date.now()}_${idx}`);
    batch.set(ref, {
      officerId: auth.currentUser?.uid || adminProfile.uid,
      officerName: item.officerName,
      mahashakhaId: item.mahashakhaId,
      shakhaId: item.shakhaId,
      bsDate,
      bsYear: p.year,
      bsMonth: p.month,
      bsDay: p.day,
      category: item.category,
      investigationStage: item.investigationStage,
      subject: item.subject,
      ministry: item.ministry,
      province: item.province,
      district: item.district,
      municipality: item.municipality,
      taskCount: item.taskCount,
      durationMinutes: item.durationMinutes,
      remarks: 'प्रणालीद्वारा प्रविष्ट नमूना कार्यविवरण',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const sampleComplaints: Array<{
    daysAgo: number;
    mahashakhaId: string;
    shakhaId: string;
    officerName: string;
    ministry: string;
    province: number;
    district: string;
    municipality: string;
    receivedCount: number;
    disposedCount: number;
    stage: ComplaintStage;
    subject: string;
  }> = [
    {
      daysAgo: 0,
      mahashakhaId: 'mahashakha_1',
      shakhaId: 'shakha_1_b',
      officerName: 'निर्मला भट्टराई',
      ministry: 'कोशी प्रदेश',
      province: 1,
      district: 'झापा',
      municipality: 'बिर्तामोड',
      receivedCount: 14,
      disposedCount: 6,
      stage: 'entry',
      subject: 'पूर्वाधार र अनुदान वितरण सम्बन्धी दैनिक उजुरी दर्ता',
    },
    {
      daysAgo: 2,
      mahashakhaId: 'mahashakha_1',
      shakhaId: 'shakha_1_d',
      officerName: 'रामशरण अधिकारी',
      ministry: 'बागमती प्रदेश',
      province: 3,
      district: 'काठमाडौं',
      municipality: 'काठमाडौं',
      receivedCount: 18,
      disposedCount: 11,
      stage: 'memo_decision',
      subject: 'सामुदायिक विद्यालय तथा कार्यालय व्यवस्थापन उजुरी फर्छ्यौट',
    },
    {
      daysAgo: 5,
      mahashakhaId: 'mahashakha_2',
      shakhaId: 'shakha_2_b',
      officerName: 'ई. विक्रम कार्की',
      ministry: 'कर्णाली प्रदेश',
      province: 6,
      district: 'सुर्खेत',
      municipality: 'वीरेन्द्रनगर',
      receivedCount: 9,
      disposedCount: 4,
      stage: 'correspondence',
      subject: 'खानेपानी आयोजना प्राविधिक छानविन पत्राचार',
    },
    {
      daysAgo: 8,
      mahashakhaId: 'mahashakha_1',
      shakhaId: 'shakha_1_e',
      officerName: 'लक्ष्मण रेग्मी',
      ministry: 'सुदूर पश्चिम प्रदेश',
      province: 7,
      district: 'कैलाली',
      municipality: 'धनगढी',
      receivedCount: 11,
      disposedCount: 7,
      stage: 'implementation_letter',
      subject: 'निर्णय कार्यान्वयन सम्बन्धी कानूनी राय तथा पत्र प्रेषण',
    },
    {
      daysAgo: 10,
      mahashakhaId: 'mahashakha_2',
      shakhaId: 'shakha_2_a',
      officerName: 'ई. सुमित्रा श्रेष्ठ',
      ministry: 'लुम्बिनी प्रदेश',
      province: 5,
      district: 'दाङ',
      municipality: 'घोराही',
      receivedCount: 12,
      disposedCount: 9,
      stage: 'meeting_submit',
      subject: 'भवन निर्माण गुणस्तर छानविन बैठक पेश',
    },
  ];

  sampleComplaints.forEach((item, idx) => {
    const bsDate = addDaysBs(today, -item.daysAgo);
    const p = parseBsDate(bsDate);
    const ref = doc(db, 'complaintLogs', `sample_cmp_${Date.now()}_${idx}`);
    batch.set(ref, {
      officerId: auth.currentUser?.uid || adminProfile.uid,
      officerName: item.officerName,
      mahashakhaId: item.mahashakhaId,
      shakhaId: item.shakhaId,
      bsDate,
      bsYear: p.year,
      bsMonth: p.month,
      bsDay: p.day,
      ministry: item.ministry,
      province: item.province,
      district: item.district,
      municipality: item.municipality,
      receivedCount: item.receivedCount,
      disposedCount: item.disposedCount,
      stage: item.stage,
      subject: item.subject,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workloadEntries');
  }
}
