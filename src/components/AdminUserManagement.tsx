import React, { useState } from 'react';
import { UserPlus, Pencil, Trash2, Check, X, Shield } from 'lucide-react';
import {
  MAHASHAKHA_LIST,
  NATIONAL_VIGILANCE_CENTER_ID,
  NATIONAL_VIGILANCE_CENTER_NAME,
  ROLE_LABELS,
  STATUS_LABELS,
  getMahashakhaById,
  getShakhaById,
  getShakhaName,
  normalizeOfficialTitle,
} from '../constants/orgStructure';
import {
  createInviteAdmin,
  deleteInviteAdmin,
  deleteStaffProfileAdmin,
  updateInviteAdmin,
  updateStaffProfileAdmin,
} from '../services/firestoreService';
import { Role, StaffProfile, UserInvite, UserStatus } from '../types/nvc';
import { getNepalData, toNepaliDigits } from '../utils/nepaliBridge';
import {
  ALL_MINISTRIES,
  getAssignedMinistries,
  getAssignedProvinces,
  isMultiAssignmentRole,
} from '../utils/staffAssignments';

interface AdminUserManagementProps {
  currentUser: StaffProfile;
  staffList: StaffProfile[];
  invites: UserInvite[];
  emailMap: Record<string, string>;
  onRefresh: () => Promise<void>;
}

export const AdminUserManagement: React.FC<AdminUserManagementProps> = ({
  currentUser,
  staffList,
  invites,
  emailMap,
  onRefresh,
}) => {
  const nepalData = getNepalData();

  const [showForm, setShowForm] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffProfile | null>(null);
  const [editingInvite, setEditingInvite] = useState<UserInvite | null>(null);

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('शाखा अधिकृत');
  const [role, setRole] = useState<Role>('officer');
  const [shakhaId, setShakhaId] = useState('shakha_1_d');
  const [assignedMinistries, setAssignedMinistries] = useState<string[]>([
    nepalData.MINISTRIES[0] || '',
  ]);
  const [assignedProvinces, setAssignedProvinces] = useState<number[]>([3]);
  const [status, setStatus] = useState<UserStatus>('active');

  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const resetForm = () => {
    setEditingStaff(null);
    setEditingInvite(null);
    setEmail('');
    setFullName('');
    setDesignation('शाखा अधिकृत');
    setRole('officer');
    setShakhaId('shakha_1_d');
    setAssignedMinistries([nepalData.MINISTRIES[0] || '']);
    setAssignedProvinces([3]);
    setStatus('active');
    setShowForm(false);
  };

  const startCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const startEditStaff = (staff: StaffProfile) => {
    setEditingInvite(null);
    setEditingStaff(staff);
    setEmail(emailMap[staff.uid] || '');
    setFullName(staff.fullName);
    setDesignation(staff.designation);
    setRole(staff.role);
    setShakhaId(staff.shakhaId);
    setAssignedMinistries(getAssignedMinistries(staff));
    setAssignedProvinces(getAssignedProvinces(staff));
    setStatus(staff.status);
    setShowForm(true);
  };

  const startEditInvite = (inv: UserInvite) => {
    setEditingStaff(null);
    setEditingInvite(inv);
    setEmail(inv.email);
    setFullName(inv.fullName);
    setDesignation(inv.designation);
    setRole(inv.role);
    setShakhaId(inv.shakhaId);
    setAssignedMinistries(getAssignedMinistries(inv));
    setAssignedProvinces(getAssignedProvinces(inv));
    setStatus(inv.status);
    setShowForm(true);
  };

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const savedShakhaId =
      role !== 'admin' && shakhaId === NATIONAL_VIGILANCE_CENTER_ID
        ? MAHASHAKHA_LIST[0]?.shakhas[0]?.id || ''
        : shakhaId;
    const savedMinistries = isMultiAssignmentRole(role)
      ? assignedMinistries
      : assignedMinistries.slice(0, 1);
    const savedProvinces = isMultiAssignmentRole(role)
      ? assignedProvinces
      : assignedProvinces.slice(0, 1);
    if (isMultiAssignmentRole(role) && (!savedMinistries.length || !savedProvinces.length)) {
      setFeedback('कम्तीमा एक मन्त्रालय/निकाय र प्रदेश जिम्मेवारी छान्नुहोस्।');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      if (editingStaff) {
        await updateStaffProfileAdmin(editingStaff.uid, {
          fullName,
          designation,
          role,
          shakhaId: savedShakhaId,
          assignedMinistries: savedMinistries,
          assignedProvinces: savedProvinces,
          status,
        });
        setFeedback(`${fullName} को विवरण अद्यावधिक गरियो।`);
      } else if (editingInvite) {
        await updateInviteAdmin(editingInvite.id, {
          fullName,
          designation,
          role,
          shakhaId: savedShakhaId,
          assignedMinistries: savedMinistries,
          assignedProvinces: savedProvinces,
          status,
        });
        setFeedback(`${fullName} को आमन्त्रण विवरण अद्यावधिक गरियो।`);
      } else {
        if (!email.trim()) return;
        await createInviteAdmin({
          email,
          fullName,
          designation,
          role,
          shakhaId: savedShakhaId,
          assignedMinistries: savedMinistries,
          assignedProvinces: savedProvinces,
          status,
        });
        setFeedback(`${fullName} (${email}) लाई प्रणालीमा थपियो।`);
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'सुरक्षित गर्न असफल भयो।');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStaffStatus = async (staff: StaffProfile) => {
    const nextStatus: UserStatus = staff.status === 'active' ? 'inactive' : 'active';
    setSaving(true);
    try {
      await updateStaffProfileAdmin(staff.uid, {
        fullName: staff.fullName,
        designation: staff.designation,
        role: staff.role,
        shakhaId: staff.shakhaId,
        assignedMinistries: getAssignedMinistries(staff),
        assignedProvinces: getAssignedProvinces(staff),
        status: nextStatus,
      });
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStaff = async (uid: string) => {
    setSaving(true);
    try {
      await deleteStaffProfileAdmin(uid);
      setConfirmDeleteId(null);
      setFeedback('प्रयोगकर्ता विवरण हटाइयो।');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInvite = async (inviteId: string) => {
    setSaving(true);
    try {
      await deleteInviteAdmin(inviteId);
      setConfirmDeleteId(null);
      setFeedback('प्रयोगकर्ता आमन्त्रण हटाइयो।');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const unclaimedInvites = invites.filter((i) => !i.claimedByUid);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-bold text-slate-900">प्रयोगकर्ता तथा पहुँच व्यवस्थापन</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            नयाँ प्रयोगकर्ता सिर्जना, भूमिका (Admin / महाशाखा / शाखा / अधिकृत) तथा सक्रियता स्थिति व्यवस्थापन।
          </p>
        </div>
        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F2942] hover:bg-[#17395B] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          नयाँ प्रयोगकर्ता थप्नुहोस्
        </button>
      </div>

      {feedback && (
        <div className="p-3 bg-slate-100 border border-slate-300 rounded-md text-xs text-slate-800 flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              {editingStaff
                ? 'दर्ता भएको प्रयोगकर्ता सम्पादन'
                : editingInvite
                ? 'पूर्व-निर्धारित प्रयोगकर्ता सम्पादन'
                : 'नयाँ प्रयोगकर्ता सिर्जना (इमेल आमन्त्रण)'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              रद्द गर्नुहोस्
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                आधिकारिक इमेल *
              </label>
              <input
                type="email"
                required={!editingStaff && !editingInvite}
                disabled={Boolean(editingStaff || editingInvite)}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="officer@gmail.com"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md disabled:bg-slate-100 focus:outline-none focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                पूरा नाम *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="उदा: हरिकृष्ण पौडेल"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                पद / दर्जा *
              </label>
              <input
                type="text"
                required
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="उदा: उपसचिव / शाखा अधिकृत"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                प्रणाली भूमिका (Role) *
              </label>
              <select
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as Role;
                  setRole(nextRole);
                  if (nextRole !== 'admin' && !getShakhaById(shakhaId)) {
                    setShakhaId(MAHASHAKHA_LIST[0]?.shakhas[0]?.id || '');
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
              >
                <option value="officer">{ROLE_LABELS.officer}</option>
                <option value="shakha">{ROLE_LABELS.shakha}</option>
                <option value="mahashakha">{ROLE_LABELS.mahashakha}</option>
                <option value="admin">{ROLE_LABELS.admin}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                महाशाखा र शाखा *
              </label>
              <select
                value={
                  role === 'mahashakha'
                    ? getShakhaById(shakhaId)?.mahashakhaId || MAHASHAKHA_LIST[0]?.id || ''
                    : shakhaId
                }
                onChange={(e) => {
                  if (role === 'mahashakha') {
                    const selectedMahashakha = getMahashakhaById(e.target.value);
                    const firstShakhaId = selectedMahashakha?.shakhas[0]?.id;
                    if (firstShakhaId) setShakhaId(firstShakhaId);
                  } else {
                    setShakhaId(e.target.value);
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
              >
                <option value={NATIONAL_VIGILANCE_CENTER_ID} disabled={role !== 'admin'}>
                  {NATIONAL_VIGILANCE_CENTER_NAME}
                </option>
                {role === 'mahashakha'
                  ? MAHASHAKHA_LIST.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code}. {m.name}
                      </option>
                    ))
                  : MAHASHAKHA_LIST.map((m) => (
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

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                स्थिति (Status) *
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as UserStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
              >
                <option value="active">सक्रिय (Active)</option>
                <option value="inactive">निष्क्रिय (Inactive)</option>
              </select>
            </div>

            <div className="md:col-span-2">
              {isMultiAssignmentRole(role) ? (
                <fieldset>
                  <legend className="block text-xs font-medium text-slate-700 mb-1.5">
                    जिम्मेवार मन्त्रालय / निकाय (एक वा बढी)
                  </legend>
                  <div className="max-h-40 overflow-y-auto border border-slate-300 rounded-md p-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2">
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
                    जिम्मेवार मन्त्रालय / प्रदेश निकाय
                  </label>
                  <select
                    required
                    value={assignedMinistries[0] || ''}
                    onChange={(e) => setAssignedMinistries([e.target.value])}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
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
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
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

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
            >
              रद्द
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2942] hover:bg-[#17395B] rounded-md disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'सुरक्षित हुँदैछ...' : 'विवरण सुरक्षित गर्नुहोस्'}
            </button>
          </div>
        </form>
      )}

      {/* Registered Users Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            दर्ता भएका कर्मचारी तथा अधिकृतहरू ({toNepaliDigits(staffList.length)})
          </h3>
          <span className="text-xs text-slate-500">
            भूमिका "शाखा प्रमुख" तोकिएमा सो शाखाका अधिकृतको सुपरीवेक्षक स्वतः अद्यावधिक हुन्छ
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">नाम र पद</th>
                <th className="py-2.5 px-4">महाशाखा / शाखा</th>
                <th className="py-2.5 px-4">भूमिका (Role)</th>
                <th className="py-2.5 px-4">सुपरीवेक्षक / जिम्मेवारी</th>
                <th className="py-2.5 px-4">स्थिति</th>
                <th className="py-2.5 px-4 text-right">कार्य</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {staffList.map((s) => {
                const m = getMahashakhaById(s.mahashakhaId);
                const isSelf = s.uid === currentUser.uid;
                return (
                  <tr key={s.uid} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        {s.role === 'admin' && <Shield className="w-3.5 h-3.5 text-red-700" />}
                        <span>{s.fullName}</span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {s.designation} {emailMap[s.uid] ? `· ${emailMap[s.uid]}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800 font-medium">
                        {s.role === 'mahashakha'
                          ? m?.name || s.mahashakhaId
                          : getShakhaName(s.shakhaId) || s.shakhaId}
                      </div>
                      {s.role !== 'mahashakha' &&
                        s.shakhaId !== NATIONAL_VIGILANCE_CENTER_ID && (
                          <div className="text-slate-500">{m?.shortName || s.mahashakhaId}</div>
                        )}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">
                      {ROLE_LABELS[s.role]}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{normalizeOfficialTitle(s.supervisorName || '—')}</div>
                      <div className="text-slate-500 truncate max-w-[200px]">
                        {getAssignedMinistries(s).join(', ') || 'सामान्य'}
                      </div>
                      <div className="text-slate-500 truncate max-w-[200px]">
                        {getAssignedProvinces(s)
                          .map((province) =>
                            province === 0 ? 'केन्द्र / सबै प्रदेश' : nepalData.PROVINCE[province]
                          )
                          .join(', ') || 'प्रदेश तोकिएको छैन'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={isSelf || saving}
                        onClick={() => handleToggleStaffStatus(s)}
                        className={`text-xs font-semibold hover:underline disabled:opacity-50 ${
                          s.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {STATUS_LABELS[s.status]}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditStaff(s)}
                          className="p-1.5 text-slate-600 hover:text-[#0F2942] rounded hover:bg-slate-100"
                          title="सम्पादन गर्नुहोस्"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {!isSelf && (
                          <>
                            {confirmDeleteId === s.uid ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteStaff(s.uid)}
                                  className="p-1 text-red-700 hover:bg-red-50 rounded"
                                  title="निश्चित हटाउनुहोस्"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="p-1 text-slate-500 hover:bg-slate-100 rounded"
                                  title="रद्द"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(s.uid)}
                                className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-red-50"
                                title="हटाउनुहोस्"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pending Pre-Provisioned Invites */}
      {unclaimedInvites.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              पूर्व-निर्धारित प्रयोगकर्ता आमन्त्रणहरू ({toNepaliDigits(unclaimedInvites.length)})
            </h3>
            <p className="text-xs text-slate-500">
              यी प्रयोगकर्ताहरूले पहिलो पटक Google बाट लग-इन गर्दा स्वतः तोकिएको भूमिका प्राप्त गर्नेछन्।
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">नाम / इमेल</th>
                  <th className="py-2.5 px-4">महाशाखा / शाखा</th>
                  <th className="py-2.5 px-4">जिम्मेवारी</th>
                  <th className="py-2.5 px-4">तोकिएको भूमिका</th>
                  <th className="py-2.5 px-4">स्थिति</th>
                  <th className="py-2.5 px-4 text-right">कार्य</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {unclaimedInvites.map((inv) => {
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{inv.fullName}</div>
                        <div className="text-slate-500">
                          {inv.designation} · {inv.email}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {getShakhaName(inv.shakhaId) || inv.shakhaId}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800">
                          {getAssignedMinistries(inv).join(', ') || 'सामान्य'}
                        </div>
                        <div className="text-slate-500">
                          {getAssignedProvinces(inv)
                            .map((province) =>
                              province === 0 ? 'केन्द्र / सबै प्रदेश' : nepalData.PROVINCE[province]
                            )
                            .join(', ') || 'प्रदेश तोकिएको छैन'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        {ROLE_LABELS[inv.role]}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            inv.status === 'active'
                              ? 'text-emerald-700 font-semibold'
                              : 'text-red-700 font-semibold'
                          }
                        >
                          {STATUS_LABELS[inv.status]}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEditInvite(inv)}
                            className="p-1.5 text-slate-600 hover:text-[#0F2942] rounded hover:bg-slate-100"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === inv.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteInvite(inv.id)}
                                className="p-1 text-red-700 hover:bg-red-50 rounded"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="p-1 text-slate-500 hover:bg-slate-100 rounded"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(inv.id)}
                              className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
