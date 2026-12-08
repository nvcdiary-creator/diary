import React from 'react';
import { Building2, UserCheck } from 'lucide-react';
import {
  MAHASHAKHA_LIST,
  ROLE_LABELS,
  STATUS_LABELS,
  NATIONAL_VIGILANCE_CENTER_ID,
  getMahashakhaById,
  getShakhaName,
  normalizeOfficialTitle,
} from '../constants/orgStructure';
import { ComplaintLog, StaffProfile, WorkloadEntry } from '../types/nvc';
import { formatMinutesNepali, getNepalData, toNepaliDigits } from '../utils/nepaliBridge';
import { getAssignedMinistries, getAssignedProvinces } from '../utils/staffAssignments';

interface StaffHierarchyViewProps {
  profile: StaffProfile;
  staffList: StaffProfile[];
  workloads: WorkloadEntry[];
  complaints: ComplaintLog[];
}

export const StaffHierarchyView: React.FC<StaffHierarchyViewProps> = ({
  profile,
  staffList,
  workloads,
  complaints,
}) => {
  const nepalData = getNepalData();
  const isNationalCenterAdmin =
    profile.role === 'admin' && profile.shakhaId === NATIONAL_VIGILANCE_CENTER_ID;
  const visibleMahashakhas =
    profile.role === 'admin'
      ? MAHASHAKHA_LIST
      : MAHASHAKHA_LIST.filter((m) => m.id === profile.mahashakhaId);

  const getOfficerStats = (uid: string) => {
    const w = workloads.filter((x) => x.officerId === uid);
    const c = complaints.filter((x) => x.officerId === uid);
    const tasks = w.reduce((a, b) => a + b.taskCount, 0);
    const mins = w.reduce((a, b) => a + b.durationMinutes, 0);
    const rec = c.reduce((a, b) => a + b.receivedCount, 0);
    const dis = c.reduce((a, b) => a + b.disposedCount, 0);
    return { tasks, mins, rec, dis, pending: Math.max(0, rec - dis) };
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h2 className="text-lg font-bold text-slate-900">महाशाखा, शाखा तथा कर्मचारी विवरण</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          शाखा, सुपरीवेक्षक र अधिकृतहरूको कार्यबोझ सारांश।
        </p>
      </div>

      {/* Personal Supervisor Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div>
          <span className="text-slate-500 block">तपाईंको कार्यरत महाशाखा / शाखा</span>
          <span className="text-sm font-bold text-slate-900 mt-0.5 block">
            {getShakhaName(profile.shakhaId)}
          </span>
          {!isNationalCenterAdmin && (
            <span className="text-slate-600">{getMahashakhaById(profile.mahashakhaId)?.name}</span>
          )}
        </div>
        <div>
          <span className="text-slate-500 block">तोकिएको सुपरीवेक्षक</span>
          <span className="text-sm font-bold text-[#0F2942] mt-0.5 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4" />
            {profile.role === 'admin'
              ? 'सचिव'
              : normalizeOfficialTitle(profile.supervisorName || 'सम्बन्धित प्रमुख')}
          </span>
          <span className="text-slate-600">भूमिका: {ROLE_LABELS[profile.role]}</span>
        </div>
        <div>
          <span className="text-slate-500 block">तोकिएको मन्त्रालय / प्रदेश क्षेत्र</span>
          <span className="text-sm font-semibold text-slate-900 mt-0.5 block">
            {getAssignedMinistries(profile).join(', ') || 'सबै मन्त्रालय तथा प्रदेश'}
          </span>
          <span className="text-slate-600 block mt-1">
            {getAssignedProvinces(profile)
              .map((province) =>
                province === 0 ? 'केन्द्र / सबै प्रदेश' : nepalData.PROVINCE[province]
              )
              .join(', ') || 'प्रदेश तोकिएको छैन'}
          </span>
          <span className="text-slate-600">
            स्थिति: {STATUS_LABELS[profile.status]}
          </span>
        </div>
      </div>

      {/* Division & Section Tree */}
      <div className="space-y-5">
        {visibleMahashakhas.map((m) => {
          const shakhas =
            profile.role === 'admin' || profile.role === 'mahashakha'
              ? m.shakhas
              : m.shakhas.filter((s) => s.id === profile.shakhaId);

          return (
            <div key={m.id} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#0F2942]" />
                  <h3 className="text-sm font-bold text-slate-900">
                    {m.code}. {m.name}
                  </h3>
                </div>
                <span className="text-xs text-slate-500">
                  {toNepaliDigits(shakhas.length)} शाखा
                </span>
              </div>

              <div className="divide-y divide-slate-200">
                {shakhas.map((sh) => {
                  const members = staffList.filter((st) => st.shakhaId === sh.id);
                  return (
                    <div key={sh.id} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-[#0F2942]">
                          {sh.code}) {sh.name}
                        </h4>
                        <span className="text-xs text-slate-500 tabular-nums">
                          कार्यरत: {toNepaliDigits(members.length)} जना
                        </span>
                      </div>

                      {members.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          यस शाखामा हाल पहुँचयोग्य कर्मचारी विवरण सूचीकृत छैन।
                        </p>
                      ) : (
                        <div className="overflow-x-auto border border-slate-200 rounded-md">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                <th className="py-2 px-3">कर्मचारी र पद</th>
                                <th className="py-2 px-3">भूमिका</th>
                                <th className="py-2 px-3">जिम्मेवार मन्त्रालय</th>
                                <th className="py-2 px-3 text-right">कार्य संख्या</th>
                                <th className="py-2 px-3 text-right">कार्य समय</th>
                                <th className="py-2 px-3 text-right">बाँकी उजुरी</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {members.map((mem) => {
                                const st = getOfficerStats(mem.uid);
                                return (
                                  <tr key={mem.uid}>
                                    <td className="py-2.5 px-3">
                                      <div className="font-semibold text-slate-900">
                                        {mem.fullName}
                                      </div>
                                      <div className="text-slate-500">{mem.designation}</div>
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-700">
                                      {ROLE_LABELS[mem.role]}
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-600 truncate max-w-[180px]">
                                      <div>{getAssignedMinistries(mem).join(', ') || '—'}</div>
                                      <div className="text-slate-500">
                                        {getAssignedProvinces(mem)
                                          .map((province) =>
                                            province === 0
                                              ? 'केन्द्र / सबै प्रदेश'
                                              : nepalData.PROVINCE[province]
                                          )
                                          .join(', ') || 'प्रदेश तोकिएको छैन'}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                                      {toNepaliDigits(st.tasks)}
                                    </td>
                                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                                      {formatMinutesNepali(st.mins)}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-bold tabular-nums text-red-700">
                                      {toNepaliDigits(st.pending)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
