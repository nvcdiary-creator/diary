import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Check, X, Search } from 'lucide-react';
import {
  COMPLAINT_LOG_STAGES,
  getShakhaById,
  getStageLabel,
} from '../constants/orgStructure';
import { createComplaintLog, deleteComplaintLog } from '../services/firestoreService';
import { ComplaintLog, ComplaintStage, StaffProfile } from '../types/nvc';
import {
  formatBsDateNepali,
  getCurrentBsDate,
  getMunicipalitiesForDistrict,
  getNepalData,
  toNepaliDigits,
} from '../utils/nepaliBridge';
import { ALL_MINISTRIES, getAssignedMinistries, getAssignedProvinces } from '../utils/staffAssignments';
import { NepaliDatePicker } from './NepaliDatePicker';

interface ComplaintLedgerViewProps {
  profile: StaffProfile;
  logs: ComplaintLog[];
  onRefresh: () => Promise<void>;
}

export const ComplaintLedgerView: React.FC<ComplaintLedgerViewProps> = ({
  profile,
  logs,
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

  const [bsDate, setBsDate] = useState(getCurrentBsDate());
  const [ministry, setMinistry] = useState(initialMinistry);
  const [province, setProvince] = useState<number>(initialProvince);
  const [district, setDistrict] = useState<string>(initialDistrict);
  const [municipality, setMunicipality] = useState<string>(initialMunis[0] || '');
  const [receivedCount, setReceivedCount] = useState<number>(1);
  const [disposedCount, setDisposedCount] = useState<number>(0);
  const [stage, setStage] = useState<ComplaintStage>('entry');
  const [subject, setSubject] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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

  const totals = useMemo(() => {
    const received = logs.reduce((acc, l) => acc + (l.receivedCount || 0), 0);
    const disposed = logs.reduce((acc, l) => acc + (l.disposedCount || 0), 0);
    const pending = Math.max(0, received - disposed);
    const rate = received > 0 ? Math.round((disposed / received) * 100) : 0;
    return { received, disposed, pending, rate };
  }, [logs]);

  const ministrySummary = useMemo(() => {
    const map = new Map<string, { received: number; disposed: number }>();
    logs.forEach((l) => {
      const curr = map.get(l.ministry) || { received: 0, disposed: 0 };
      curr.received += l.receivedCount || 0;
      curr.disposed += l.disposedCount || 0;
      map.set(l.ministry, curr);
    });
    return Array.from(map.entries())
      .map(([name, val]) => ({
        name,
        received: val.received,
        disposed: val.disposed,
        pending: Math.max(0, val.received - val.disposed),
      }))
      .sort((a, b) => b.pending - a.pending);
  }, [logs]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (receivedCount === 0 && disposedCount === 0) {
      setFeedback('कृपया प्राप्त वा फर्छ्यौट उजुरी संख्यामध्ये कम्तीमा एक मान ० भन्दा बढी राख्नुहोस्।');
      return;
    }
    if (!subject.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await createComplaintLog(profile, {
        bsDate,
        ministry,
        province,
        district,
        municipality,
        receivedCount,
        disposedCount,
        stage,
        subject: subject.trim(),
      });
      setSubject('');
      setReceivedCount(1);
      setDisposedCount(0);
      setFeedback('उजुरी दर्ता तथा फर्छ्यौट विवरण सुरक्षित गरियो।');
      await onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'सुरक्षित गर्न सकिएन।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteComplaintLog(id);
    setConfirmDeleteId(null);
    await onRefresh();
  };

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.subject.toLowerCase().includes(q) ||
        l.ministry.toLowerCase().includes(q) ||
        l.district.toLowerCase().includes(q) ||
        l.officerName.toLowerCase().includes(q)
    );
  }, [logs, searchTerm]);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h2 className="text-lg font-bold text-slate-900">दैनिक उजुरी दर्ता, छानविन चरण र फर्छ्यौट विवरण</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          दैनिक प्राप्त उजुरीले बाँकी संख्या बढाउँछ र छानविन सम्पन्न भई फर्छ्यौट भएपछि बाँकी उजुरी घट्छ।
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs text-slate-500">कुल प्राप्त उजुरी</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {toNepaliDigits(totals.received)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">फर्छ्यौट सम्पन्न उजुरी</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {toNepaliDigits(totals.disposed)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">फर्छ्यौट हुन बाँकी (मौज्दात)</p>
          <p className="text-2xl font-bold text-red-700 mt-1 tabular-nums">
            {toNepaliDigits(totals.pending)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">फर्छ्यौट प्रगति दर</p>
          <p className="text-2xl font-bold text-[#0F2942] mt-1 tabular-nums">
            {toNepaliDigits(totals.rate)}%
          </p>
        </div>
      </div>

      {/* Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
      >
        <h3 className="text-sm font-semibold text-slate-900 pb-2 border-b border-slate-100">
          उजुरी प्राप्त / फर्छ्यौट अद्यावधिक प्रविष्टि
        </h3>

        {feedback && (
          <div className="p-3 bg-slate-100 border border-slate-300 rounded-md text-xs text-slate-800 flex items-center justify-between">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <NepaliDatePicker
            id="cmp-bs-date"
            label="मिति (वि.सं.) *"
            value={bsDate}
            onChange={setBsDate}
          />

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              छानविन / कारबाहीको चरण *
            </label>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as ComplaintStage)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F2942]"
            >
              {COMPLAINT_LOG_STAGES.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              सम्बन्धित मन्त्रालय / प्रदेश *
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
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              दैनिक प्राप्त उजुरी संख्या (+) *
            </label>
            <input
              type="number"
              min={0}
              max={5000}
              required
              value={receivedCount}
              onChange={(e) => setReceivedCount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums focus:outline-none focus:border-[#0F2942]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              फर्छ्यौट भएको उजुरी संख्या (-) *
            </label>
            <input
              type="number"
              min={0}
              max={5000}
              required
              value={disposedCount}
              onChange={(e) => setDisposedCount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums focus:outline-none focus:border-[#0F2942]"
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
              उजुरी तथा कारबाहीको संक्षिप्त विषय *
            </label>
            <input
              type="text"
              required
              maxLength={300}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="उदा: ठेक्का मूल्याङ्कन छानविन तथा निर्णय कार्यान्वयन"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2942]"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting || profile.status !== 'active'}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] hover:bg-[#17395B] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {submitting ? 'सुरक्षित हुँदैछ...' : 'उजुरी विवरण सुरक्षित गर्नुहोस्'}
          </button>
        </div>
      </form>

      {/* Ministry-wise Backlog Breakdown */}
      {ministrySummary.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              मन्त्रालय तथा प्रदेशगत उजुरी मौज्दात तालिका
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">मन्त्रालय / प्रदेश</th>
                  <th className="py-2.5 px-4 text-right">प्राप्त</th>
                  <th className="py-2.5 px-4 text-right">फर्छ्यौट</th>
                  <th className="py-2.5 px-4 text-right">बाँकी उजुरी</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {ministrySummary.map((row) => (
                  <tr key={row.name} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{row.name}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-slate-700">
                      {toNepaliDigits(row.received)}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-emerald-700 font-medium">
                      {toNepaliDigits(row.disposed)}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-red-700 font-bold">
                      {toNepaliDigits(row.pending)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detailed Logs */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">
            उजुरी कारोबार अभिलेख ({toNepaliDigits(filteredLogs.length)})
          </h3>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="विषय, मन्त्रालय वा जिल्ला खोज्नुहोस्..."
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md w-60 focus:outline-none focus:border-[#0F2942]"
            />
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            अहिलेसम्म कुनै उजुरी दर्ता वा फर्छ्यौट अभिलेख प्रविष्ट गरिएको छैन।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">मिति (वि.सं.)</th>
                  <th className="py-2.5 px-4">अधिकृत / शाखा</th>
                  <th className="py-2.5 px-4">चरण र विषय</th>
                  <th className="py-2.5 px-4">मन्त्रालय / स्थान</th>
                  <th className="py-2.5 px-4 text-right">प्राप्त (+)</th>
                  <th className="py-2.5 px-4 text-right">फर्छ्यौट (-)</th>
                  <th className="py-2.5 px-4 text-right">कार्य</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredLogs.map((log) => {
                  const canDelete = profile.role === 'admin' || log.officerId === profile.uid;
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap tabular-nums font-medium text-slate-800">
                        <div>{formatBsDateNepali(log.bsDate)}</div>
                        <div className="text-[11px] text-slate-400">{log.bsDate}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{log.officerName}</div>
                        <div className="text-slate-500">
                          {getShakhaById(log.shakhaId)?.name || log.shakhaId}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="text-[11px] font-semibold text-[#0F2942]">
                          {getStageLabel(log.stage)}
                        </div>
                        <div className="text-slate-800 mt-0.5">{log.subject}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800 truncate max-w-[200px]">{log.ministry}</div>
                        <div className="text-slate-500">
                          {log.district}
                          {log.municipality ? `, ${log.municipality}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-slate-900">
                        {log.receivedCount > 0 ? `+${toNepaliDigits(log.receivedCount)}` : '०'}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-emerald-700">
                        {log.disposedCount > 0 ? `-${toNepaliDigits(log.disposedCount)}` : '०'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {canDelete && (
                          <>
                            {confirmDeleteId === log.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(log.id)}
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
                                onClick={() => setConfirmDeleteId(log.id)}
                                className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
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
