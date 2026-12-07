import { Role, StaffProfile, UserInvite } from '../types/nvc';

export const ALL_MINISTRIES = 'सबै मन्त्रालय तथा प्रदेश';

type AssignmentRecord = Pick<
  StaffProfile | UserInvite,
  'assignedMinistry' | 'assignedProvince' | 'assignedMinistries' | 'assignedProvinces'
>;

export function isMultiAssignmentRole(role: Role): boolean {
  return role === 'officer' || role === 'shakha';
}

export function getAssignedMinistries(record: AssignmentRecord): string[] {
  if (Array.isArray(record.assignedMinistries)) {
    return record.assignedMinistries.filter((ministry) => typeof ministry === 'string');
  }
  return record.assignedMinistry ? [record.assignedMinistry] : [];
}

export function getAssignedProvinces(record: AssignmentRecord): number[] {
  if (Array.isArray(record.assignedProvinces)) {
    return record.assignedProvinces.filter(
      (province) => Number.isInteger(province) && province >= 0 && province <= 7
    );
  }
  return Number.isInteger(record.assignedProvince) ? [record.assignedProvince] : [];
}
