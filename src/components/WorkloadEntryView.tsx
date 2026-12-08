import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Search, Download, Check, X, Copy, Pencil } from 'lucide-react';
import {
  COMPLAINT_STAGES,
  getShakhaById,
  getShakhaName,
  WORKLOAD_CATEGORIES,
  getCategoryLabel,
  getStageShortLabel,
} from '../constants/orgStructure';
import {
  createWorkloadEntry,
  deleteWorkloadEntry,
  updateWorkloadEntry,
} from '../services/firestoreService';
import {
  StaffProfile,
  WorkloadCategory,
  WorkloadEntry,
  WorkloadEntryInput,
} from '../types/nvc';
import {
  formatBsDateNepali,
  formatMinutesNepali,
  getCurrentBsDate,
  getMunicipalitiesForDistrict,
  getNepalData,
  toNepaliDigits,
} from '../utils/nepaliBridge';
import { ALL_MINISTRIES, getAssignedMinistries, getAssignedProvinces } from '../utils/staffAssignments';
import { NepaliDatePicker } from './NepaliDatePicker';

interface WorkloadLocationDefaults {
  ministry: string;
  province: number;
  district: string;
  municipality: string;
}

function isWorkloadLocationDefaults(value: unknown): value is WorkloadLocationDefaults {
  return (
    typeof value === 'object' &&
    value !== null &&
    'ministry' in value &&
    typeof value.ministry === 'string' &&
    'province' in value &&
    typeof value.province === 'number' &&
    'district' in value &&
    typeof value.district === 'string' &&
    'municipality' in value &&
    typeof value.municipality === 'string'
  );
}

function readLocationDefaults(
  key: string,
  fallback: WorkloadLocationDefaults,
  nepalData: ReturnType<typeof getNepalData>
): WorkloadLocationDefaults {
  try {
    const stored = window.localStorage.getItem(key);
    if (!stored) return fallback;
    const parsed: unknown = JSON.parse(stored);
    if (!isWorkloadLocationDefaults(parsed)) {
      throw new Error('Stored workload location has an invalid shape.');
    }

    const province = nepalData.DISTRICTS[parsed.province] ? parsed.province : fallback.province;
    const districts = nepalData.DISTRICTS[province] || [];
    const district = districts.includes(parsed.district)
      ? parsed.district
      : districts[0] || fallback.district;
    const municipalities = getMunicipalitiesForDistrict(province, district);
    return {
      ministry:
        parsed.ministry === ALL_MINISTRIES || nepalData.MINISTRIES.includes(parsed.ministry)
          ? parsed.ministry
          : fallback.ministry,
      province,
      district,
      municipality: municipalities.includes(parsed.municipality)
        ? parsed.municipality
        : municipalities[0] || '',
    };
  } catch (error) {
    console.warn('Could not restore workload location defaults.', error);
    return fallback;
  }
}

interface WorkloadEntryViewProps {
  profile: StaffProfile;
  entries: WorkloadEntry[];
  onRefresh: () => Promise<void>;
}

export const WorkloadEntryView: React.FC<WorkloadEntryViewProps> = ({
  profile,
  entries,
  onRefresh,
}) => {
  const nepalData = getNepalData();
  const initialProvince = getAssignedProvinces(profile).find((province) => province > 0) || 3;
  const initialDistricts = nepalData.DISTRICTS[initialProvince] || ['काठमाडौं'];
  const initialDistrict = initialDistricts.includes('काठमाडौं') ? 'काठमाडौं' : initialDistricts[0];
  const initialMunis = getMunicipalitiesForDistrict(initialProvince, initialDistrict);
  const assignedMinistries = getAssignedMinistries(profile);
  const initialMinistry =
    assignedMinistries.find((assigned) => assigned !== ALL_MINISTRIES) ||
    nepalData.MINISTRIES[0] ||
    '';
  const defaultsKey = `nvc:workload-location:${profile.uid}`;
  const fallbackDefaults = {
    ministry: initialMinistry,
    province: initialProvince,
    district: initialDistrict,
    municipality: initialMunis[0] || '',
  };
  const [initialDefaults] = useState(() =>
    readLocationDefaults(defaultsKey, fallbackDefaults, nepalData)
  );

  const [bsDate, setBsDate] = useState(getCurrentBsDate());
  const [category, setCategory] = useState<WorkloadCategory>('complaint_investigation');
  const [investigationStage, setInvestigationStage] = useState('entry');
  const [subject, setSubject] = useState('');
  const [ministry, setMinistry] = useState(initialDefaults.ministry);
  const [province, setProvince] = useState<number>(initialDefaults.province);
  const [district, setDistrict] = useState<string>(initialDefaults.district);
  const [municipality, setMunicipality] = useState<string>(initialDefaults.municipality);
  const [taskCount, setTaskCount] = useState<number>(1);
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [remarks, setRemarks] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageType, setMessageType] = useState<'success' | 'error'>('success');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<WorkloadEntry | null>(null);
  const [duplicatingEntry, setDuplicatingEntry] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        defaultsKey,
        JSON.stringify({ ministry, province, district, municipality })
      );
    } catch (error) {
      console.warn('Could not save workload location defaults.', error);
    }
  }, [defaultsKey, ministry, province, district, municipality]);

  const provinceDistricts = useMemo(
    () => nepalData.DISTRICTS[province] || [],
    [nepalData, province]
  );

  const districtMunicipalities = useMemo(
    () => getMunicipalitiesForDistrict(province, district),
    [province, district]
  );

  const handleProvinceChange = (nextProv: number) => {
    setProvince(nextProv);
    const dists = nepalData.DISTRICTS[nextProv] || [];
    const nextDist = dists[0] || '';
    setDistrict(nextDist);
    const munis = nextDist ? getMunicipalitiesForDistrict(nextProv, nextDist) : [];
    setMunicipality(munis[0] || '');
  };

  const handleDistrictChange = (nextDist: string) => {
    setDistrict(nextDist);
    const munis = getMunicipalitiesForDistrict(province, nextDist);
    setMunicipality(munis[0] || '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    const wasEditing = Boolean(editingEntry);
    const wasDuplicating = duplicatingEntry;
    const input: WorkloadEntryInput = {
      bsDate,
      category,
      investigationStage: category === 'complaint_investigation' ? investigationStage : '',
      subject: subject.trim(),
      ministry,
      province,
      district,
      municipality,
      taskCount,
      durationMinutes,
      remarks,
    };
    setSubmitting(true);
    setMessage(null);
    try {
      if (editingEntry) {
        await updateWorkloadEntry(editingEntry.id, input);
      } else {
        await createWorkloadEntry(profile, input);
      }
      setEditingEntry(null);
      setDuplicatingEntry(false);
      setBsDate(getCurrentBsDate());
      setSubject('');
      setRemarks('');
      setTaskCount(1);
      setMessageType('success');
      setMessage(
        wasEditing
          ? 'कार्य विवरण सफलतापूर्वक सम्पादन गरियो।'
          : wasDuplicating
          ? 'दोहोर्‍याइएको कार्य विवरण अभिलेख गरियो।'
          : 'दैनिक कार्यसम्पादन विवरण सफलतापूर्वक अभिलेख गरियो।'
      );
      try {
        await onRefresh();
      } catch (refreshError) {
        setMessageType('error');
        setMessage(
          `अभिलेख सुरक्षित भयो, तर सूची अद्यावधिक गर्न सकिएन: ${
            refreshError instanceof Error ? refreshError.message : 'अज्ञात त्रुटि'
          }`
        );
      }
    } catch (err) {
      setMessageType('error');
      setMessage(err instanceof Error ? err.message : 'अभिलेख सुरक्षित गर्न सकिएन।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteWorkloadEntry(id);
      setConfirmDeleteId(null);
      setMessageType('success');
      setMessage('कार्य अभिलेख हटाइयो।');
      try {
        await onRefresh();
      } catch (refreshError) {
        setMessageType('error');
        setMessage(
          `अभिलेख हटाइयो, तर सूची अद्यावधिक गर्न सकिएन: ${
            refreshError instanceof Error ? refreshError.message : 'अज्ञात त्रुटि'
          }`
        );
      }
    } catch (err) {
      setMessageType('error');
      setMessage(err instanceof Error ? err.message : 'अभिलेख हटाउन सकिएन।');
    }
  };

  const loadEntryIntoForm = (entry: WorkloadEntry, duplicate: boolean) => {
    setEditingEntry(duplicate ? null : entry);
    setDuplicatingEntry(duplicate);
    setBsDate(duplicate ? getCurrentBsDate() : entry.bsDate);
    setCategory(entry.category);
    setInvestigationStage(entry.investigationStage || 'entry');
    setSubject(entry.subject);
    setMinistry(entry.ministry);
    setProvince(entry.province);
    setDistrict(entry.district);
    setMunicipality(entry.municipality);
    setTaskCount(entry.taskCount);
    setDurationMinutes(entry.durationMinutes);
    setRemarks(entry.remarks);
    setMessage(null);
    document.getElementById('workload-entry-form')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return entries.filter((e) => {
      if (filterCategory !== 'all' && e.category !== filterCategory) return false;
      if (!q) return true;
      return (
        e.subject.toLowerCase().includes(q) ||
        e.officerName.toLowerCase().includes(q) ||
        e.ministry.toLowerCase().includes(q) ||
        e.district.toLowerCase().includes(q)
      );
    });
  }, [entries, filterCategory, searchTerm]);

  const todayMinutes = entries
    .filter((entry) => entry.officerId === profile.uid && entry.bsDate === getCurrentBsDate())
    .reduce((total, entry) => total + entry.durationMinutes, 0);
  const dailyTargetMinutes = 8 * 60;
  const dailyProgress = Math.min(100, (todayMinutes / dailyTargetMinutes) * 100);

  const exportCsv = () => {
    const headers = [
      'BS Date',
      'Officer',
      'Shakha',
      'Category',
      'Stage',
      'Subject',
      'Ministry',
      'Province',
      'District',
      'Municipality',
      'Task Count',
      'Minutes',
    ];
    const rows = filteredEntries.map((e) => [
      e.bsDate,
      e.officerName,
      getShakhaById(e.shakhaId)?.name || e.shakhaId,
      getCategoryLabel(e.category),
      e.investigationStage ? getStageShortLabel(e.investigationStage) : '',
      `"${(e.subject || '').replace(/"/g, '""')}"`,
      `"${(e.ministry || '').replace(/"/g, '""')}"`,
      nepalData.PROVINCE[e.province] || '',
      e.district,
      e.municipality,
      e.taskCount,
      e.durationMinutes,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nvc_workload_${getCurrentBsDate()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">दैनिक कार्यसम्पादन प्रविष्टि तथा अभिलेख</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            अधिकृतले दैनिक सम्पादन गरेका कार्यको विषय, कार्य संख्या र लागेको समय वि.सं. मिति अनुसार प्रविष्ट गर्नुहोस्।
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={filteredEntries.length === 0}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          CSV डाउनलोड
        </button>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">आजको कार्य समय</h3>
            <p className="text-xs text-slate-500">दैनिक मानक: ८ घण्टा</p>
          </div>
          <span className="text-sm font-bold text-[#0F2942] tabular-nums">
            {formatMinutesNepali(todayMinutes)} / ८ घण्टा
          </span>
        </div>
        <div
          className="h-2.5 rounded-full bg-slate-100 overflow-hidden"
          role="progressbar"
          aria-label="आजको कार्य समयको प्रगति"
          aria-valuemin={0}
          aria-valuemax={dailyTargetMinutes}
          aria-valuenow={Math.min(todayMinutes, dailyTargetMinutes)}
        >
          <div
            className="h-full rounded-full bg-emerald-600 transition-all"
            style={{ width: `${dailyProgress}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-500 mt-1.5">
          {todayMinutes >= dailyTargetMinutes
            ? 'आजको मानक कार्य समय पूरा भयो।'
            : `${formatMinutesNepali(dailyTargetMinutes - todayMinutes)} बाँकी`}
        </p>
      </section>

      {/* Entry Form */}
      <form
        id="workload-entry-form"
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
      >
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">
            {editingEntry
              ? 'कार्य विवरण सम्पादन'
              : duplicatingEntry
              ? 'दोहोर्‍याइएको कार्य विवरण'
              : 'नयाँ कार्य विवरण प्रविष्टि'}
          </h3>
          <span className="text-xs text-slate-500">
            प्रविष्टिकर्ता: {profile.fullName} · {getShakhaName(profile.shakhaId)}
          </span>
        </div>

        {message && (
          <div
            className={`p-3 rounded-md text-xs flex items-center justify-between ${
              messageType === 'error'
                ? 'bg-red-50 border border-red-200 text-red-900'
                : 'bg-emerald-50 border border-emerald-200 text-emerald-900'
            }`}
          >
            <span>{message}</span>
            <button type="button" onClick={() => setMessage(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <NepaliDatePicker
            id="wl-bs-date"
            label="कार्य सम्पादन मिति (वि.सं.) *"
            value={bsDate}
            onChange={setBsDate}
          />

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              कार्यको प्रकार *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as WorkloadCategory)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
            >
              {WORKLOAD_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {category === 'complaint_investigation' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                उजुरी छानविनको चरण *
              </label>
              <select
                value={investigationStage}
                onChange={(e) => setInvestigationStage(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
              >
                {COMPLAINT_STAGES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                सम्बन्धित मन्त्रालय / प्रदेश निकाय *
              </label>
              <select
                value={ministry}
                onChange={(e) => setMinistry(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
              >
                {nepalData.MINISTRIES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
                <option value="अन्य">अन्य</option>
              </select>
            </div>
          )}

          {category === 'complaint_investigation' && (
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                सम्बन्धित मन्त्रालय / प्रदेश निकाय *
              </label>
              <select
                value={ministry}
                onChange={(e) => setMinistry(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
              >
                {nepalData.MINISTRIES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
                <option value="अन्य">अन्य</option>
              </select>
            </div>
          )}

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              कार्य सम्पादन गरेको विषय / विवरण *
            </label>
            <input
              type="text"
              required
              maxLength={300}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="उदा: शिक्षा मन्त्रालय अन्तर्गतको उजुरी छानविन गरी निर्णयका लागि टीप्पणी पेश गरिएको"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2942]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">प्रदेश *</label>
            <select
              value={province}
              onChange={(e) => handleProvinceChange(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
            >
              {Object.entries(nepalData.PROVINCE).map(([num, name]) => (
                <option key={num} value={Number(num)}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">जिल्ला *</label>
            <select
              value={district}
              onChange={(e) => handleDistrictChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
            >
              {provinceDistricts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">स्थानीय तह</label>
            <select
              value={municipality}
              onChange={(e) => setMunicipality(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
            >
              {districtMunicipalities.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              सम्पादन गरेको कार्यको संख्या *
            </label>
            <input
              type="number"
              min={1}
              max={10000}
              required
              value={taskCount}
              onChange={(e) => setTaskCount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums focus:outline-none focus:border-[#0F2942]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              लागेको समय (मिनेटमा) * · {formatMinutesNepali(durationMinutes)}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={1440}
                required
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums focus:outline-none focus:border-[#0F2942]"
              />
              <div className="flex items-center gap-1 shrink-0">
                {[30, 60, 120, 240].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMinutes(m)}
                    className={`px-2 py-2 text-xs rounded border tabular-nums ${
                      durationMinutes === m
                        ? 'bg-[#0F2942] text-white border-[#0F2942]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {m < 60 ? `${toNepaliDigits(m)}मि` : `${toNepaliDigits(m / 60)}घ`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">कैफियत</label>
            <input
              type="text"
              maxLength={500}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="आवश्यक भए थप टिप्पणी..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2942]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          {(editingEntry || duplicatingEntry) && (
            <button
              type="button"
              onClick={() => {
                setEditingEntry(null);
                setDuplicatingEntry(false);
                setBsDate(getCurrentBsDate());
                setSubject('');
                setRemarks('');
                setTaskCount(1);
                setMessage(null);
              }}
              className="px-4 py-2.5 text-sm font-medium border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50"
            >
              रद्द गर्नुहोस्
            </button>
          )}
          <button
            type="submit"
            disabled={submitting || profile.status !== 'active'}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] hover:bg-[#17395B] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
          >
            {editingEntry ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {submitting
              ? 'सुरक्षित हुँदैछ...'
              : editingEntry
              ? 'परिवर्तन सुरक्षित गर्नुहोस्'
              : 'कार्य अभिलेख थप्नुहोस्'}
          </button>
        </div>
      </form>

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">
            कार्यसम्पादन अभिलेख सूची ({toNepaliDigits(filteredEntries.length)})
          </h3>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="विषय, अधिकृत वा जिल्ला खोज्नुहोस्..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md w-56 focus:outline-none focus:border-[#0F2942]"
              />
            </div>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
            >
              <option value="all">सबै कार्य श्रेणी</option>
              {WORKLOAD_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            कुनै कार्यसम्पादन अभिलेख फेला परेन। माथिको फारमबाट दैनिक कार्य प्रविष्ट गर्नुहोस्।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">मिति (वि.सं.)</th>
                  <th className="py-2.5 px-4">अधिकृत / शाखा</th>
                  <th className="py-2.5 px-4">कार्य श्रेणी र विषय</th>
                  <th className="py-2.5 px-4">मन्त्रालय / स्थान</th>
                  <th className="py-2.5 px-4 text-right">संख्या</th>
                  <th className="py-2.5 px-4 text-right">समय</th>
                  <th className="py-2.5 px-4 text-right">कार्य</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredEntries.map((entry) => {
                  const canManage =
                    profile.role === 'admin' || entry.officerId === profile.uid;
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap tabular-nums font-medium text-slate-800">
                        <div>{formatBsDateNepali(entry.bsDate)}</div>
                        <div className="text-[11px] text-slate-400">{entry.bsDate}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{entry.officerName}</div>
                        <div className="text-slate-500">
                          {getShakhaById(entry.shakhaId)?.name || entry.shakhaId}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="text-[11px] font-semibold text-[#0F2942]">
                          {getCategoryLabel(entry.category)}
                          {entry.investigationStage
                            ? ` · ${getStageShortLabel(entry.investigationStage)}`
                            : ''}
                        </div>
                        <div className="text-slate-800 mt-0.5">{entry.subject}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800 truncate max-w-[200px]">{entry.ministry}</div>
                        <div className="text-slate-500">
                          {entry.district}
                          {entry.municipality ? `, ${entry.municipality}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-900">
                        {toNepaliDigits(entry.taskCount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap tabular-nums text-slate-700">
                        {formatMinutesNepali(entry.durationMinutes)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => loadEntryIntoForm(entry, false)}
                              disabled={submitting}
                              className="p-1.5 text-slate-500 hover:text-[#0F2942] rounded hover:bg-slate-100 disabled:opacity-50"
                              title="सम्पादन गर्नुहोस्"
                              aria-label={`${entry.subject} सम्पादन गर्नुहोस्`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => loadEntryIntoForm(entry, true)}
                              disabled={submitting}
                              className="p-1.5 text-slate-500 hover:text-[#0F2942] rounded hover:bg-slate-100 disabled:opacity-50"
                              title="दोहोर्‍याउनुहोस्"
                              aria-label={`${entry.subject} दोहोर्‍याउनुहोस्`}
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === entry.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(entry.id)}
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
                                onClick={() => setConfirmDeleteId(entry.id)}
                                className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                                title="हटाउनुहोस्"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
