import React, { useEffect, useState } from 'react';
import { UserCheck, LogOut } from 'lucide-react';
import {
  MAHASHAKHA_LIST,
  NATIONAL_VIGILANCE_CENTER_ID,
  NATIONAL_VIGILANCE_CENTER_NAME,
  ROLE_LABELS,
  getMahashakhaById,
  getShakhaById,
  normalizeOfficialTitle,
} from '../constants/orgStructure';
import { ShakhaLeader, UserInvite } from '../types/nvc';
import { getShakhaLeader } from '../services/firestoreService';
import { getNepalData } from '../utils/nepaliBridge';
import {
  ALL_MINISTRIES,
  getAssignedMinistries,
  getAssignedProvinces,
  isMultiAssignmentRole,
} from '../utils/staffAssignments';

interface OnboardingViewProps {
  email: string;
  defaultName: string;
  pendingInvite: UserInvite | null;
  onComplete: (data: {
    fullName: string;
    designation: string;
    shakhaId: string;
    assignedMinistries: string[];
    assignedProvinces: number[];
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  email,
  defaultName,
  pendingInvite,
  onComplete,
  onSignOut,
}) => {
  const nepalData = getNepalData();
  const role = pendingInvite?.role || 'officer';
  const [fullName, setFullName] = useState(pendingInvite?.fullName || defaultName || '');
  const [designation, setDesignation] = useState(
    pendingInvite?.designation || 'शाखा अधिकृत'
  );
  const [shakhaId, setShakhaId] = useState(pendingInvite?.shakhaId || 'shakha_1_d');
  const [assignedMinistries, setAssignedMinistries] = useState<string[]>(
    pendingInvite
      ? getAssignedMinistries(pendingInvite)
      : [nepalData.MINISTRIES[0] || '']
  );
  const [assignedProvinces, setAssignedProvinces] = useState<number[]>(
    pendingInvite ? getAssignedProvinces(pendingInvite) : [3]
  );
  const [leader, setLeader] = useState<ShakhaLeader | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getShakhaLeader(shakhaId)
      .then((res) => {
        if (active) setLeader(res);
      })
      .catch(() => {
        if (active) setLeader(null);
      });
    return () => {
      active = false;
    };
  }, [shakhaId]);

  const selectedShakha = getShakhaById(shakhaId);
  const selectedMahashakha = selectedShakha
    ? getMahashakhaById(selectedShakha.mahashakhaId)
    : undefined;

  const toggleMinistry = (ministry: string, checked: boolean) => {
    if (ministry === ALL_MINISTRIES) {
      setAssignedMinistries(checked ? [ALL_MINISTRIES] : []);
      return;
    }

    setAssignedMinistries((current) => {
      const selected = current.filter((value) => value !== ALL_MINISTRIES);
      return checked
        ? Array.from(new Set([...selected, ministry]))
        : selected.filter((value) => value !== ministry);
    });
  };

  const toggleProvince = (province: number, checked: boolean) => {
    if (province === 0) {
      setAssignedProvinces(checked ? [0] : []);
      return;
    }

    setAssignedProvinces((current) => {
      const selected = current.filter((value) => value !== 0);
      return checked
        ? Array.from(new Set([...selected, province]))
        : selected.filter((value) => value !== province);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !designation.trim()) {
      setError('कृपया पूरा नाम र पद अनिवार्य रूपमा भर्नुहोस्।');
      return;
    }
    const savedMinistries = isMultiAssignmentRole(role)
      ? assignedMinistries
      : assignedMinistries.slice(0, 1);
    const savedProvinces = isMultiAssignmentRole(role)
      ? assignedProvinces
      : assignedProvinces.slice(0, 1);
    if (isMultiAssignmentRole(role) && (!savedMinistries.length || !savedProvinces.length)) {
      setError('कम्तीमा एक मन्त्रालय/निकाय र प्रदेश जिम्मेवारी छान्नुहोस्।');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onComplete({
        fullName: fullName.trim(),
        designation: designation.trim(),
        shakhaId,
        assignedMinistries: savedMinistries,
        assignedProvinces: savedProvinces,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'प्रोफाइल सुरक्षित गर्न सकिएन।');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-2xl w-full bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 bg-[#0F2942] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <UserCheck className="w-5 h-5" />
            <div>
              <h2 className="text-base font-bold">प्रयोगकर्ता विवरण तथा शाखा छनौट</h2>
              <p className="text-xs text-slate-200">{email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs text-slate-200 hover:text-white px-2.5 py-1.5 rounded border border-white/20"
          >
            <LogOut className="w-3.5 h-3.5" />
            बाहिरिनुहोस्
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {pendingInvite && (
            <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-md text-xs text-blue-900 space-y-1">
              <p className="font-semibold">
                प्रशासकद्वारा पूर्व-निर्धारित भूमिका प्राप्त भयो: {ROLE_LABELS[pendingInvite.role]}
              </p>
              <p>
                {shakhaId === NATIONAL_VIGILANCE_CENTER_ID
                  ? NATIONAL_VIGILANCE_CENTER_NAME
                  : `महाशाखा: ${selectedMahashakha?.name} · शाखा: ${selectedShakha?.name}`}
              </p>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                पूरा नाम *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="उदा: रामशरण अधिकारी"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                पद / दर्जा *
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="उदा: शाखा अधिकृत / इन्जिनियर"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              कार्यरत शाखा छनौट गर्नुहोस् *
            </label>
            <select
              value={shakhaId}
              disabled={Boolean(pendingInvite)}
              onChange={(e) => setShakhaId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942] disabled:bg-slate-100"
            >
              {role === 'admin' && (
                <option value={NATIONAL_VIGILANCE_CENTER_ID}>
                  {NATIONAL_VIGILANCE_CENTER_NAME}
                </option>
              )}
              {MAHASHAKHA_LIST.map((m) => (
                <optgroup key={m.id} label={`${m.code}. ${m.name}`}>
                  {m.shakhas.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code}) {s.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-600">सम्बन्धित महाशाखा:</span>
              <span className="font-semibold text-slate-900">
                {shakhaId === NATIONAL_VIGILANCE_CENTER_ID
                  ? NATIONAL_VIGILANCE_CENTER_NAME
                  : selectedMahashakha?.name}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-600">तोकिएको सुपरीवेक्षक (शाखा प्रमुख):</span>
              <span className="font-semibold text-[#0F2942]">
                {leader
                  ? `${leader.chiefName} (${normalizeOfficialTitle(leader.chiefDesignation)})`
                  : `${selectedShakha?.name || 'सम्बन्धित शाखा'} प्रमुख`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              {isMultiAssignmentRole(role) ? (
                <fieldset>
                  <legend className="block text-xs font-medium text-slate-700 mb-1.5">
                    जिम्मेवार मन्त्रालय / निकाय (एक वा बढी)
                  </legend>
                  <div className="max-h-40 overflow-y-auto border border-slate-300 rounded-md p-2 space-y-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={assignedMinistries.includes(ALL_MINISTRIES)}
                        onChange={(e) => toggleMinistry(ALL_MINISTRIES, e.target.checked)}
                      />
                      सबै मन्त्रालय / निकाय
                    </label>
                    {nepalData.MINISTRIES.map((ministry) => {
                      const allSelected = assignedMinistries.includes(ALL_MINISTRIES);
                      return (
                        <label key={ministry} className="flex items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={allSelected || assignedMinistries.includes(ministry)}
                            disabled={allSelected}
                            onChange={(e) => toggleMinistry(ministry, e.target.checked)}
                          />
                          {ministry}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ) : (
                <>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    जिम्मेवार मन्त्रालय / निकाय
                  </label>
                  <select
                    required
                    value={assignedMinistries[0] || ''}
                    onChange={(e) => setAssignedMinistries([e.target.value])}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  >
                    <option value="सबै मन्त्रालय तथा प्रदेश">सबै मन्त्रालय तथा प्रदेश</option>
                    {nepalData.MINISTRIES.map((ministry) => (
                      <option key={ministry} value={ministry}>
                        {ministry}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>

            <div>
              {isMultiAssignmentRole(role) ? (
                <fieldset>
                  <legend className="block text-xs font-medium text-slate-700 mb-1.5">
                    जिम्मेवार प्रदेश (एक वा बढी)
                  </legend>
                  <div className="border border-slate-300 rounded-md p-2 space-y-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={assignedProvinces.includes(0)}
                        onChange={(e) => toggleProvince(0, e.target.checked)}
                      />
                      केन्द्र / सबै प्रदेश
                    </label>
                    {Object.entries(nepalData.PROVINCE).map(([num, name]) => {
                      const province = Number(num);
                      const allSelected = assignedProvinces.includes(0);
                      return (
                        <label key={num} className="flex items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={allSelected || assignedProvinces.includes(province)}
                            disabled={allSelected}
                            onChange={(e) => toggleProvince(province, e.target.checked)}
                          />
                          {name}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ) : (
                <>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    जिम्मेवार प्रदेश
                  </label>
                  <select
                    required
                    value={assignedProvinces[0] ?? 0}
                    onChange={(e) => setAssignedProvinces([Number(e.target.value)])}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  >
                    <option value={0}>केन्द्र / सबै प्रदेश</option>
                    {Object.entries(nepalData.PROVINCE).map(([num, name]) => (
                      <option key={num} value={Number(num)}>
                        {name}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] hover:bg-[#17395B] rounded-md transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'सुरक्षित गरिँदैछ...' : 'खाता सक्रिय गर्नुहोस्'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
