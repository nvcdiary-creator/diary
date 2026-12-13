import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Filter, RotateCcw, Search, X } from 'lucide-react';
import {
  COMPLAINT_LOG_STAGES,
  FISCAL_QUARTERS,
  GRANULARITY_LABELS,
  MAHASHAKHA_LIST,
  WORKLOAD_CATEGORIES,
  getCategoryLabel,
  getMahashakhaById,
  getShakhaById,
  getStageShortLabel,
} from '../constants/orgStructure';
import {
  ComplaintLog,
  StaffProfile,
  TimeGranularity,
  WorkloadEntry,
} from '../types/nvc';
import {
  BS_MONTHS,
  addDaysBs,
  formatBsDateNepali,
  formatMinutesNepali,
  getCurrentBsDate,
  getDaysInBsMonth,
  getFiscalQuarter,
  parseBsDate,
  toNepaliDigits,
} from '../utils/nepaliBridge';
import { NepaliDatePicker } from './NepaliDatePicker';
import { NepalChoroplethMap } from './NepalChoroplethMap';

interface AnalyticsDashboardProps {
  profile: StaffProfile;
  staffList: StaffProfile[];
  workloads: WorkloadEntry[];
  complaints: ComplaintLog[];
  onRefresh: () => Promise<void>;
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  profile,
  staffList,
  workloads,
  complaints,
  onRefresh,
}) => {
  const todayBs = getCurrentBsDate();
  const parsedToday = parseBsDate(todayBs);

  const [granularity, setGranularity] = useState<TimeGranularity>('daily');
  const [selectedYear, setSelectedYear] = useState<number>(parsedToday.year);
  const [selectedMonth, setSelectedMonth] = useState<number>(parsedToday.month);
  const [selectedQuarter, setSelectedQuarter] = useState<number>(
    getFiscalQuarter(parsedToday.month)
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayBs);

  // Role-scoped hierarchy drill-down filters
  const [filterMahashakha, setFilterMahashakha] = useState<string>('all');
  const [filterShakha, setFilterShakha] = useState<string>('all');
  const [filterOfficer, setFilterOfficer] = useState<string>('all');
  const [activitySearch, setActivitySearch] = useState('');

  const [heatmapMode, setHeatmapMode] = useState<'calendar' | 'matrix'>('calendar');
  const [hoveredCell, setHoveredCell] = useState<string | null>(null);
  const [selectedHeatmapDate, setSelectedHeatmapDate] = useState<string | null>(null);
  const [workDetails, setWorkDetails] = useState<{
    title: string;
    entries: WorkloadEntry[];
  } | null>(null);

  const showWorkDetails = (title: string, entries: WorkloadEntry[]) => {
    setWorkDetails({
      title,
      entries: [...entries].sort((a, b) => b.bsDate.localeCompare(a.bsDate)),
    });
  };

  const formatUpdatedAt = (value: unknown) => {
    if (!value || typeof value !== 'object') return '';
    const timestamp = value as { toDate?: () => Date; seconds?: number };
    const date = typeof timestamp.toDate === 'function'
      ? timestamp.toDate()
      : typeof timestamp.seconds === 'number'
      ? new Date(timestamp.seconds * 1000)
      : null;
    return date && !Number.isNaN(date.getTime())
      ? new Intl.DateTimeFormat('ne-NP', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
      : '';
  };

  useEffect(() => {
    if (!workDetails) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setWorkDetails(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [workDetails]);

  const availableShakhas = useMemo(() => {
    if (profile.role === 'mahashakha') {
      return getMahashakhaById(profile.mahashakhaId)?.shakhas || [];
    }
    if (profile.role === 'shakha') {
      const s = getShakhaById(profile.shakhaId);
      return s ? [s] : [];
    }
    if (filterMahashakha !== 'all') {
      return getMahashakhaById(filterMahashakha)?.shakhas || [];
    }
    return MAHASHAKHA_LIST.flatMap((m) => m.shakhas);
  }, [profile, filterMahashakha]);

  const availableOfficers = useMemo(() => {
    return staffList.filter((s) => {
      if (profile.role === 'admin' && filterMahashakha !== 'all' && s.mahashakhaId !== filterMahashakha) {
        return false;
      }
      if (filterShakha !== 'all' && s.shakhaId !== filterShakha) return false;
      return true;
    });
  }, [staffList, profile.role, filterMahashakha, filterShakha]);

  // Filter records by hierarchy + BS timeframe
  const matchesHierarchy = (item: { mahashakhaId: string; shakhaId: string; officerId: string }) => {
    if (profile.role === 'admin' && filterMahashakha !== 'all' && item.mahashakhaId !== filterMahashakha) {
      return false;
    }
    if ((profile.role === 'admin' || profile.role === 'mahashakha') && filterShakha !== 'all' && item.shakhaId !== filterShakha) {
      return false;
    }
    if (profile.role !== 'officer' && filterOfficer !== 'all' && item.officerId !== filterOfficer) {
      return false;
    }
    return true;
  };

  const matchesTimePeriod = (bsDate: string, bsYear: number, bsMonth: number) => {
    if (granularity === 'daily') {
      return bsDate === selectedDate;
    }
    if (granularity === 'weekly') {
      const weekStart = addDaysBs(selectedDate, -6);
      return bsDate >= weekStart && bsDate <= selectedDate;
    }
    if (granularity === 'monthly') {
      return bsYear === selectedYear && bsMonth === selectedMonth;
    }
    if (granularity === 'quarterly') {
      const qDef = FISCAL_QUARTERS.find((q) => q.id === selectedQuarter);
      return bsYear === selectedYear && (qDef ? qDef.months.includes(bsMonth) : true);
    }
    // annual
    return bsYear === selectedYear;
  };

  const scopedWorkloads = useMemo(
    () =>
      workloads.filter(
        (w) => matchesHierarchy(w) && matchesTimePeriod(w.bsDate, w.bsYear, w.bsMonth)
      ),
    [workloads, granularity, selectedYear, selectedMonth, selectedQuarter, selectedDate, filterMahashakha, filterShakha, filterOfficer]
  );

  const todayOfficerStatus = useMemo(() => {
    const todayEntries = workloads.filter((entry) => entry.bsDate === todayBs && matchesHierarchy(entry));
    return availableOfficers
      .filter((officer) => officer.status === 'active' && officer.role === 'officer')
      .map((officer) => ({
        ...officer,
        count: todayEntries.filter((entry) => entry.officerId === officer.uid).length,
      }))
  }, [workloads, todayBs, availableOfficers, filterMahashakha, filterShakha, filterOfficer]);

  const dailyComparison = useMemo(() => {
    const inScopeForDate = (date: string) => workloads.filter(
      (entry) => entry.bsDate === date && matchesHierarchy(entry)
    );
    const today = inScopeForDate(todayBs);
    const yesterday = inScopeForDate(addDaysBs(todayBs, -1));
    return {
      todayCount: today.length,
      yesterdayCount: yesterday.length,
      todayMinutes: today.reduce((sum, entry) => sum + entry.durationMinutes, 0),
      yesterdayMinutes: yesterday.reduce((sum, entry) => sum + entry.durationMinutes, 0),
    };
  }, [workloads, todayBs, filterMahashakha, filterShakha, filterOfficer]);

  const searchedRecentEntries = useMemo(() => {
    const query = activitySearch.trim().toLocaleLowerCase();
    return [...scopedWorkloads]
      .filter((entry) =>
        !query ||
        entry.subject.toLocaleLowerCase().includes(query) ||
        entry.officerName.toLocaleLowerCase().includes(query) ||
        getCategoryLabel(entry.category).toLocaleLowerCase().includes(query)
      )
      .sort((a, b) => b.bsDate.localeCompare(a.bsDate));
  }, [scopedWorkloads, activitySearch]);

  const scopedComplaints = useMemo(
    () =>
      complaints.filter(
        (c) => matchesHierarchy(c) && matchesTimePeriod(c.bsDate, c.bsYear, c.bsMonth)
      ),
    [complaints, granularity, selectedYear, selectedMonth, selectedQuarter, selectedDate, filterMahashakha, filterShakha, filterOfficer]
  );

  // All-time pending complaint balance in current hierarchy scope
  const totalComplaintsInHierarchy = useMemo(
    () => complaints.filter(matchesHierarchy),
    [complaints, filterMahashakha, filterShakha, filterOfficer]
  );

  const kpis = useMemo(() => {
    const totalTasks = scopedWorkloads.reduce((acc, w) => acc + (w.taskCount || 0), 0);
    const totalMinutes = scopedWorkloads.reduce((acc, w) => acc + (w.durationMinutes || 0), 0);
    const periodReceived = scopedComplaints.reduce((acc, c) => acc + (c.receivedCount || 0), 0);
    const periodDisposed = scopedComplaints.reduce((acc, c) => acc + (c.disposedCount || 0), 0);
    const allReceived = totalComplaintsInHierarchy.reduce((acc, c) => acc + (c.receivedCount || 0), 0);
    const allDisposed = totalComplaintsInHierarchy.reduce((acc, c) => acc + (c.disposedCount || 0), 0);
    const netPending = Math.max(0, allReceived - allDisposed);
    return { totalTasks, totalMinutes, periodReceived, periodDisposed, netPending };
  }, [scopedWorkloads, scopedComplaints, totalComplaintsInHierarchy]);

  // Category Breakdown
  const categoryStats = useMemo(() => {
    const map = new Map<string, { tasks: number; minutes: number }>();
    WORKLOAD_CATEGORIES.forEach((c) => map.set(c.id, { tasks: 0, minutes: 0 }));
    scopedWorkloads.forEach((w) => {
      const curr = map.get(w.category) || { tasks: 0, minutes: 0 };
      curr.tasks += w.taskCount || 0;
      curr.minutes += w.durationMinutes || 0;
      map.set(w.category, curr);
    });
    return WORKLOAD_CATEGORIES.map((c) => ({
      ...c,
      tasks: map.get(c.id)?.tasks || 0,
      minutes: map.get(c.id)?.minutes || 0,
    }));
  }, [scopedWorkloads]);

  const maxCatMinutes = useMemo(
    () => Math.max(1, ...categoryStats.map((c) => c.minutes)),
    [categoryStats]
  );

  // Complaint Stage Pipeline
  const stageStats = useMemo(() => {
    const map = new Map<string, number>();
    COMPLAINT_LOG_STAGES.forEach((s) => map.set(s.id, 0));
    scopedComplaints.forEach((c) => {
      map.set(c.stage, (map.get(c.stage) || 0) + (c.receivedCount || 0) + (c.disposedCount || 0));
    });
    scopedWorkloads.forEach((w) => {
      if (w.category === 'complaint_investigation' && w.investigationStage) {
        map.set(
          w.investigationStage,
          (map.get(w.investigationStage) || 0) + (w.taskCount || 0)
        );
      }
    });
    return COMPLAINT_LOG_STAGES.map((s) => ({
      ...s,
      count: map.get(s.id) || 0,
    }));
  }, [scopedComplaints, scopedWorkloads]);

  const maxStageCount = useMemo(
    () => Math.max(1, ...stageStats.map((s) => s.count)),
    [stageStats]
  );

  // Trend Series depending on Granularity
  const trendSeries = useMemo(() => {
    const hierarchyWorkloads = workloads.filter(matchesHierarchy);
    const hierarchyComplaints = complaints.filter(matchesHierarchy);

    if (granularity === 'daily' || granularity === 'weekly') {
      const days = Array.from({ length: 10 }, (_, idx) => addDaysBs(selectedDate, idx - 9));
      return days.map((d) => {
        const tasks = hierarchyWorkloads
          .filter((w) => w.bsDate === d)
          .reduce((a, b) => a + b.taskCount, 0);
        const received = hierarchyComplaints
          .filter((c) => c.bsDate === d)
          .reduce((a, b) => a + b.receivedCount, 0);
        const disposed = hierarchyComplaints
          .filter((c) => c.bsDate === d)
          .reduce((a, b) => a + b.disposedCount, 0);
        const p = parseBsDate(d);
        return {
          label: `${BS_MONTHS[p.month - 1]?.slice(0, 3)} ${toNepaliDigits(p.day)}`,
          tasks,
          received,
          disposed,
          bsDate: d,
          bsYear: p.year,
          bsMonth: p.month,
        };
      });
    }

    if (granularity === 'monthly' || granularity === 'quarterly') {
      return BS_MONTHS.map((mName, idx) => {
        const mNum = idx + 1;
        const tasks = hierarchyWorkloads
          .filter((w) => w.bsYear === selectedYear && w.bsMonth === mNum)
          .reduce((a, b) => a + b.taskCount, 0);
        const received = hierarchyComplaints
          .filter((c) => c.bsYear === selectedYear && c.bsMonth === mNum)
          .reduce((a, b) => a + b.receivedCount, 0);
        const disposed = hierarchyComplaints
          .filter((c) => c.bsYear === selectedYear && c.bsMonth === mNum)
          .reduce((a, b) => a + b.disposedCount, 0);
        return {
          label: mName,
          tasks,
          received,
          disposed,
          bsDate: null,
          bsYear: selectedYear,
          bsMonth: mNum,
        };
      });
    }

    // Annual across 2080..2086
    return [2080, 2081, 2082, 2083, 2084, 2085].map((yr) => {
      const tasks = hierarchyWorkloads
        .filter((w) => w.bsYear === yr)
        .reduce((a, b) => a + b.taskCount, 0);
      const received = hierarchyComplaints
        .filter((c) => c.bsYear === yr)
        .reduce((a, b) => a + b.receivedCount, 0);
      const disposed = hierarchyComplaints
        .filter((c) => c.bsYear === yr)
        .reduce((a, b) => a + b.disposedCount, 0);
      return {
        label: toNepaliDigits(yr),
        tasks,
        received,
        disposed,
        bsDate: null,
        bsYear: yr,
        bsMonth: null,
      };
    });
  }, [workloads, complaints, granularity, selectedDate, selectedYear, filterMahashakha, filterShakha, filterOfficer]);

  const maxTrendVal = useMemo(
    () =>
      Math.max(
        1,
        ...trendSeries.flatMap((t) => [t.tasks, t.received, t.disposed])
      ),
    [trendSeries]
  );

  // Annual BS Calendar Heatmap data (12 months x up to 32 days)
  const calendarHeatmapData = useMemo(() => {
    const map = new Map<string, { tasks: number; minutes: number }>();
    workloads
      .filter((w) => matchesHierarchy(w) && w.bsYear === selectedYear)
      .forEach((w) => {
        const key = `${w.bsMonth}-${w.bsDay}`;
        const curr = map.get(key) || { tasks: 0, minutes: 0 };
        curr.tasks += w.taskCount;
        curr.minutes += w.durationMinutes;
        map.set(key, curr);
      });
    let maxMins = 1;
    map.forEach((v) => {
      if (v.minutes > maxMins) maxMins = v.minutes;
    });
    return { map, maxMins };
  }, [workloads, selectedYear, filterMahashakha, filterShakha, filterOfficer]);

  const selectedDayWorkloads = useMemo(
    () =>
      selectedHeatmapDate
        ? workloads.filter((entry) => entry.bsDate === selectedHeatmapDate && matchesHierarchy(entry))
        : [],
    [workloads, selectedHeatmapDate, filterMahashakha, filterShakha, filterOfficer]
  );
  const selectedDayComplaints = useMemo(
    () =>
      selectedHeatmapDate
        ? complaints.filter((entry) => entry.bsDate === selectedHeatmapDate && matchesHierarchy(entry))
        : [],
    [complaints, selectedHeatmapDate, filterMahashakha, filterShakha, filterOfficer]
  );

  const workloadBalance = useMemo(() => {
    if (profile.role !== 'shakha' && profile.role !== 'mahashakha') return null;

    const groups =
      profile.role === 'mahashakha'
        ? (getMahashakhaById(profile.mahashakhaId)?.shakhas || []).map((shakha) => ({
            id: shakha.id,
            name: shakha.name,
          }))
        : staffList
            .filter((member) => member.role === 'officer' && member.shakhaId === profile.shakhaId)
            .map((member) => ({ id: member.uid, name: member.fullName }));

    const groupMap = new Map(
      groups.map((group) => [
        group.id,
        {
          ...group,
          minutes: 0,
          tasks: 0,
          complaintsReceived: 0,
          complaintsDisposed: 0,
          entries: [] as WorkloadEntry[],
        },
      ])
    );
    const inSupervisorHierarchy = (entry: { mahashakhaId: string; shakhaId: string }) =>
      profile.role === 'mahashakha'
        ? entry.mahashakhaId === profile.mahashakhaId
        : entry.shakhaId === profile.shakhaId;
    const inSupervisorPeriod = (entry: {
      mahashakhaId: string;
      shakhaId: string;
      bsDate: string;
      bsYear: number;
      bsMonth: number;
    }) =>
      inSupervisorHierarchy(entry) &&
      matchesTimePeriod(entry.bsDate, entry.bsYear, entry.bsMonth);

    workloads.filter(inSupervisorPeriod).forEach((entry) => {
      const key = profile.role === 'mahashakha' ? entry.shakhaId : entry.officerId;
      const group = groupMap.get(key);
      if (group) {
        group.minutes += entry.durationMinutes || 0;
        group.tasks += entry.taskCount || 0;
        group.entries.push(entry);
      }
    });
    complaints.filter(inSupervisorHierarchy).forEach((entry) => {
      const key = profile.role === 'mahashakha' ? entry.shakhaId : entry.officerId;
      const group = groupMap.get(key);
      if (group) {
        group.complaintsReceived += entry.receivedCount || 0;
        group.complaintsDisposed += entry.disposedCount || 0;
      }
    });

    const rows = Array.from(groupMap.values())
      .map((group) => ({
        ...group,
        pending: Math.max(0, group.complaintsReceived - group.complaintsDisposed),
      }))
      .sort((a, b) => b.minutes - a.minutes || b.pending - a.pending);
    return {
      rows,
      maxMinutes: Math.max(1, ...rows.map((row) => row.minutes)),
      averageMinutes: rows.length
        ? rows.reduce((total, row) => total + row.minutes, 0) / rows.length
        : 0,
      averagePending: rows.length
        ? rows.reduce((total, row) => total + row.pending, 0) / rows.length
        : 0,
    };
  }, [
    profile,
    staffList,
    workloads,
    complaints,
    granularity,
    selectedYear,
    selectedMonth,
    selectedQuarter,
    selectedDate,
  ]);

  // Officer x Category Matrix Heatmap
  const officerMatrix = useMemo(() => {
    const byOfficer = new Map<
      string,
      {
        id: string;
        name: string;
        shakha: string;
        counts: Record<string, number>;
        totalMinutes: number;
      }
    >();
    scopedWorkloads.forEach((w) => {
      if (!byOfficer.has(w.officerId)) {
        byOfficer.set(w.officerId, {
          id: w.officerId,
          name: w.officerName,
          shakha: getShakhaById(w.shakhaId)?.name || '',
          counts: {},
          totalMinutes: 0,
        });
      }
      const row = byOfficer.get(w.officerId)!;
      row.counts[w.category] = (row.counts[w.category] || 0) + w.taskCount;
      row.totalMinutes += w.durationMinutes;
    });
    return Array.from(byOfficer.values());
  }, [scopedWorkloads]);

  const scopeDescriptor =
    profile.role === 'admin'
      ? 'केन्द्र (महाशाखा · शाखा)'
      : profile.role === 'mahashakha'
      ? `${profile.fullName} · ${getMahashakhaById(profile.mahashakhaId)?.name || 'महाशाखा'}`
      : profile.role === 'shakha'
      ? getShakhaById(profile.shakhaId)?.name || 'शाखा'
      : `${profile.fullName} (व्यक्तिगत कार्यविवरण)`;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header & Controls */}
      <div className="pb-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">कार्यबोझ विश्लेषण ड्यासबोर्ड</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            पहुँच: <span className="font-semibold text-[#007ACC]">{scopeDescriptor}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl max-w-full overflow-x-auto">
            {GRANULARITY_LABELS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGranularity(g.id)}
                className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  granularity === g.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filter Bar (BS Timeframe + Role Hierarchy) */}
      <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl p-4 sm:p-5 flex flex-wrap items-end gap-3 sm:gap-4">
        <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-700 pb-2 whitespace-nowrap">
          <Filter className="w-3.5 h-3.5 text-[#007ACC]" />
          <span>फिल्टर:</span>
        </div>

        {(granularity === 'daily' || granularity === 'weekly') && (
          <div className="min-w-[220px] flex-1">
            <NepaliDatePicker
              id="dash-date-filter"
              label={granularity === 'daily' ? 'मिति (वि.सं.)' : 'अन्तिम मिति (७ दिन)'}
              value={selectedDate}
              onChange={setSelectedDate}
            />
          </div>
        )}

        {(granularity === 'monthly' || granularity === 'quarterly' || granularity === 'annual') && (
          <div className="min-w-[140px] flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">वर्ष (वि.सं.)</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#007ACC]"
            >
              {Array.from({ length: 11 }, (_, i) => 2080 + i).map((yr) => (
                <option key={yr} value={yr}>
                  वि.सं. {toNepaliDigits(yr)}
                </option>
              ))}
            </select>
          </div>
        )}

        {granularity === 'monthly' && (
          <div className="min-w-[140px] flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">महिना</label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#007ACC]"
            >
              {BS_MONTHS.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        )}

        {granularity === 'quarterly' && (
          <div className="min-w-[140px] flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">त्रैमासिक (आ.व.)</label>
            <select
              value={selectedQuarter}
              onChange={(e) => setSelectedQuarter(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#007ACC]"
            >
              {FISCAL_QUARTERS.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {profile.role === 'admin' && (
          <div className="min-w-[140px] flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">महाशाखा</label>
            <select
              value={filterMahashakha}
              onChange={(e) => {
                setFilterMahashakha(e.target.value);
                setFilterShakha('all');
                setFilterOfficer('all');
              }}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#007ACC]"
            >
              <option value="all">सबै महाशाखा</option>
              {MAHASHAKHA_LIST.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {(profile.role === 'admin' || profile.role === 'mahashakha') && (
          <div className="min-w-[140px] flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">शाखा</label>
            <select
              value={filterShakha}
              onChange={(e) => {
                setFilterShakha(e.target.value);
                setFilterOfficer('all');
              }}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#007ACC]"
            >
              <option value="all">सबै शाखा</option>
              {availableShakhas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {profile.role !== 'officer' && (
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">अधिकृत</label>
            <select
              value={filterOfficer}
              onChange={(e) => setFilterOfficer(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#007ACC]"
            >
              <option value="all">सबै अधिकृत</option>
              {availableOfficers.map((o) => (
                <option key={o.uid} value={o.uid}>
                  {o.fullName}
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setGranularity('monthly');
            setSelectedYear(parsedToday.year);
            setSelectedMonth(parsedToday.month);
            setSelectedQuarter(getFiscalQuarter(parsedToday.month));
            setSelectedDate(todayBs);
            setFilterMahashakha('all');
            setFilterShakha('all');
            setFilterOfficer('all');
          }}
          aria-label="फिल्टर रिसेट"
          title="फिल्टर रिसेट"
          className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-[#007ACC] hover:bg-slate-50 hover:text-[#007ACC] transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {profile.role !== 'officer' && (
        <>
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">आजको प्रविष्टि अवस्था</h3>
              <p className="text-xs text-slate-500 mt-0.5">सक्रिय अधिकृतमध्ये आज कार्य दर्ता गरेका</p>
            </div>
            <span className="text-xs font-semibold text-slate-700">
              {toNepaliDigits(todayOfficerStatus.filter((officer) => officer.count > 0).length)} / {toNepaliDigits(todayOfficerStatus.length)} अधिकृत
            </span>
          </div>
          <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <span>आज {toNepaliDigits(dailyComparison.todayCount)} प्रविष्टि · {formatMinutesNepali(dailyComparison.todayMinutes)}</span>
            <span>हिजो {toNepaliDigits(dailyComparison.yesterdayCount)} प्रविष्टि · {formatMinutesNepali(dailyComparison.yesterdayMinutes)}</span>
          </div>
          {todayOfficerStatus.length === 0 ? (
            <p className="text-xs text-slate-500">छनोट गरिएको शाखामा सक्रिय अधिकृत छैनन्।</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {todayOfficerStatus.map((officer) => (
                <span key={officer.uid} className={'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ' + (officer.count ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800')}>
                  <span className={'h-1.5 w-1.5 rounded-full ' + (officer.count ? 'bg-emerald-600' : 'bg-amber-500')} />
                  {officer.fullName} · {officer.count ? toNepaliDigits(officer.count) + ' कार्य' : 'प्रविष्टि बाँकी'}
                </span>
              ))}
            </div>
          )}
          {todayOfficerStatus.some((officer) => !officer.count) && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="mb-2 text-[11px] font-semibold text-amber-800">आज प्रविष्टि बाँकी</p>
              <div className="flex flex-wrap gap-2">
                {todayOfficerStatus.filter((officer) => !officer.count).map((officer) => (
                  <span key={officer.uid} className="rounded-md bg-amber-50 px-2.5 py-1 text-[11px] text-amber-900">
                    {officer.fullName}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">मातहतका अधिकृतका पछिल्ला कार्य</h3>
              <p className="text-xs text-slate-500 mt-0.5">हाल चयन गरिएको अवधि र शाखा/अधिकृतअनुसार</p>
            </div>
            <div className="flex gap-2">
              {[
                { label: 'आज', action: () => { setGranularity('daily'); setSelectedDate(todayBs); } },
                { label: '७ दिन', action: () => { setGranularity('weekly'); setSelectedDate(todayBs); } },
                { label: 'यो महिना', action: () => { setGranularity('monthly'); setSelectedYear(parsedToday.year); setSelectedMonth(parsedToday.month); } },
              ].map((preset) => (
                <button key={preset.label} type="button" onClick={preset.action}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-200 text-slate-700 hover:border-[#007ACC] hover:text-[#007ACC]">
                  {preset.label}
                </button>
              ))}
            </div>
            <label className="relative block w-full sm:w-56">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input value={activitySearch} onChange={(event) => setActivitySearch(event.target.value)}
                placeholder="विषय वा अधिकृत खोज्नुहोस्"
                className="w-full rounded-md border border-slate-300 py-2 pl-8 pr-3 text-xs focus:border-[#007ACC] focus:outline-none" />
            </label>
          </div>
          {searchedRecentEntries.length === 0 ? (
            <p className="px-5 py-6 text-center text-xs text-slate-500">चयन गरिएको अवधिमा कार्य प्रविष्टि छैन।</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {searchedRecentEntries.slice(0, 8).map((entry) => (
                <button key={entry.id} type="button"
                  onClick={() => showWorkDetails(`${entry.officerName} · ${formatBsDateNepali(entry.bsDate)} का कार्य`, [entry])}
                  className="w-full text-left px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50">
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-900">{entry.subject}</span>
                    <span className="block text-[11px] text-slate-500 mt-0.5">{entry.officerName} · {formatBsDateNepali(entry.bsDate)} · {getCategoryLabel(entry.category)}</span>
                  </span>
                  <span className="text-xs font-semibold text-[#007ACC] whitespace-nowrap">{formatMinutesNepali(entry.durationMinutes)}</span>
                </button>
              ))}
            </div>
          )}
          {searchedRecentEntries.length > 8 && (
            <button type="button" onClick={() => showWorkDetails('छनोट गरिएको अवधिका सबै कार्य', searchedRecentEntries)}
              className="w-full border-t border-slate-200 px-4 py-2.5 text-xs font-semibold text-[#007ACC] hover:bg-slate-50">
              सबै {toNepaliDigits(searchedRecentEntries.length)} अभिलेख हेर्नुहोस्
            </button>
          )}
        </section>
        </>
      )}

      {/* 4-Column KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200/80 shadow-sm rounded-2xl overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <button
          type="button"
          onClick={() => showWorkDetails('यस अवधिका कार्य विवरण', scopedWorkloads)}
          aria-label="यस अवधिका सबै कार्य विवरण खोल्नुहोस्"
          className="p-5 w-full text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#007ACC]"
        >
          <p className="text-xs font-medium text-slate-500">सम्पादित कार्य संख्या</p>
          <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {toNepaliDigits(kpis.totalTasks)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            यस अवधि · {toNepaliDigits(scopedWorkloads.length)} अभिलेख
          </p>
        </button>

        <button
          type="button"
          onClick={() => showWorkDetails('यस अवधिका कार्य समय विवरण', scopedWorkloads)}
          aria-label="यस अवधिको कार्य समय विवरण खोल्नुहोस्"
          className="p-5 w-full text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#007ACC]"
        >
          <p className="text-xs font-medium text-slate-500">कुल कार्य समय</p>
          <p className="text-2xl font-bold text-[#007ACC] mt-1.5 tabular-nums">
            {formatMinutesNepali(kpis.totalMinutes)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            औसत{' '}
            {kpis.totalTasks > 0
              ? toNepaliDigits(Math.round(kpis.totalMinutes / kpis.totalTasks))
              : '०'}{' '}
            मिनेट प्रति कार्य
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            showWorkDetails(
              'यस अवधिका उजुरी छानविन कार्य',
              scopedWorkloads.filter((entry) => entry.category === 'complaint_investigation')
            )
          }
          aria-label="उजुरी प्राप्ति तथा फर्छ्यौटसँग सम्बन्धित कार्य"
          className="p-5 w-full text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#007ACC]"
        >
          <p className="text-xs font-medium text-slate-500">उजुरी (प्राप्त / फर्छ्यौट)</p>
          <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {toNepaliDigits(kpis.periodReceived)}{' '}
            <span className="text-slate-400 font-normal">/</span>{' '}
            <span className="text-emerald-700">{toNepaliDigits(kpis.periodDisposed)}</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            प्राप्ति र फर्छ्यौट
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            showWorkDetails(
              'यस अवधिका उजुरी छानविन कार्य',
              workloads.filter(
                (entry) =>
                  matchesHierarchy(entry) && entry.category === 'complaint_investigation'
              )
            )
          }
          aria-label="बाँकी उजुरीसँग सम्बन्धित कार्य"
          className="p-5 w-full text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#007ACC]"
        >
          <p className="text-xs font-medium text-slate-500">जिम्मेवारीमा रहेको बाँकी उजुरी</p>
          <p className="text-2xl font-bold text-red-700 mt-1.5 tabular-nums">
            {toNepaliDigits(kpis.netPending)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            बाँकी (प्राप्त − फर्छ्यौट)
          </p>
        </button>
      </div>

      {workloadBalance && (
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {profile.role === 'mahashakha' ? 'शाखागत कार्यभार सन्तुलन' : 'अधिकृतगत कार्यभार सन्तुलन'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              यस अवधिको कार्य समय र क्षेत्रभित्रको कुल बाँकी उजुरीको तुलना · प्रत्यक्ष अद्यावधिक
            </p>
          </div>
          {workloadBalance.rows.length === 0 ? (
            <p className="text-xs text-slate-500">तुलनाका लागि समूह उपलब्ध छैन।</p>
          ) : (
            <div className="space-y-3">
              {workloadBalance.rows.map((row) => {
                const highLoad =
                  row.minutes > workloadBalance.averageMinutes * 1.25 ||
                  row.pending > workloadBalance.averagePending * 1.25;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() =>
                      showWorkDetails(`${row.name} का कार्य विवरण`, row.entries)
                    }
                    aria-label={`${row.name} का कार्य विवरण खोल्नुहोस्`}
                    className="w-full text-left grid grid-cols-1 md:grid-cols-[minmax(150px,1fr)_2fr_auto] items-center gap-2 rounded-md p-1 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#007ACC]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">{row.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {formatMinutesNepali(row.minutes)} · {toNepaliDigits(row.tasks)} कार्य
                      </p>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${highLoad ? 'bg-red-600' : 'bg-[#007ACC]'}`}
                        style={{ width: `${(row.minutes / workloadBalance.maxMinutes) * 100}%` }}
                      />
                    </div>
                    <div className="text-xs text-slate-700 whitespace-nowrap">
                      बाँकी उजुरी: <span className="font-semibold">{toNepaliDigits(row.pending)}</span>
                      {highLoad && <span className="ml-2 text-red-700 font-semibold">उच्च भार</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Charts Row: Time Series + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                समयावधि अनुसार कार्य तथा उजुरी प्रवृत्ति
              </h3>
              <p className="text-xs text-slate-500">
                सम्पादित कार्य, प्राप्त उजुरी र फर्छ्यौटको तुलनात्मक दृश्य
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-[#007ACC] inline-block rounded-xs" /> कार्य
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-red-600 inline-block rounded-xs" /> प्राप्त उजुरी
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-emerald-600 inline-block rounded-xs" /> फर्छ्यौट
              </span>
            </div>
          </div>

          <div className="pt-2 overflow-x-auto">
            <div className="min-w-[500px] h-56 flex items-end gap-2 border-b border-slate-200 pb-2 px-1">
              {trendSeries.map((pt) => {
                const hTasks = Math.round((pt.tasks / maxTrendVal) * 165);
                const hRec = Math.round((pt.received / maxTrendVal) * 165);
                const hDis = Math.round((pt.disposed / maxTrendVal) * 165);
                const periodEntries = workloads.filter((entry) => {
                  if (!matchesHierarchy(entry)) return false;
                  if (pt.bsDate) return entry.bsDate === pt.bsDate;
                  if (pt.bsMonth !== null) {
                    return entry.bsYear === pt.bsYear && entry.bsMonth === pt.bsMonth;
                  }
                  return entry.bsYear === pt.bsYear;
                });
                return (
                  <button
                    key={pt.label}
                    type="button"
                    onClick={() => showWorkDetails(`${pt.label} का कार्य विवरण`, periodEntries)}
                    aria-label={`${pt.label} अवधिका कार्य विवरण खोल्नुहोस्`}
                    className="flex-1 flex flex-col items-center gap-1.5 group rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#007ACC]"
                  >
                    <div className="flex items-end gap-1 h-44 w-full justify-center">
                      <div
                        title={`कार्य: ${pt.tasks}`}
                        style={{ height: `${Math.max(pt.tasks > 0 ? 4 : 0, hTasks)}px` }}
                        className="w-2.5 bg-[#007ACC] rounded-t-xs transition-all"
                      />
                      <div
                        title={`प्राप्त उजुरी: ${pt.received}`}
                        style={{ height: `${Math.max(pt.received > 0 ? 4 : 0, hRec)}px` }}
                        className="w-2.5 bg-red-600 rounded-t-xs transition-all"
                      />
                      <div
                        title={`फर्छ्यौट: ${pt.disposed}`}
                        style={{ height: `${Math.max(pt.disposed > 0 ? 4 : 0, hDis)}px` }}
                        className="w-2.5 bg-emerald-600 rounded-t-xs transition-all"
                      />
                    </div>
                    <span className="text-[10px] text-slate-600 text-center truncate max-w-full">
                      {pt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">कार्य प्रकृति अनुसार समय वितरण</h3>
            <p className="text-xs text-slate-500">खर्च भएको समय र कार्य संख्या</p>
          </div>
          <div className="space-y-3">
            {categoryStats.map((c) => {
              const pct = Math.round((c.minutes / maxCatMinutes) * 100);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    showWorkDetails(
                      `${c.label} का कार्य विवरण`,
                      scopedWorkloads.filter((entry) => entry.category === c.id)
                    )
                  }
                  aria-label={`${c.label} का कार्य विवरण खोल्नुहोस्`}
                  className="w-full text-left space-y-1 rounded px-1 py-0.5 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#007ACC]"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{c.label}</span>
                    <span className="text-slate-600 tabular-nums">
                      {toNepaliDigits(c.tasks)} कार्य · {formatMinutesNepali(c.minutes)}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: c.color }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Complaint Stage Pipeline */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            उजुरी छानविन चरण विश्लेषण
          </h3>
          <p className="text-xs text-slate-500">
            उजुरी इन्ट्री, बैठक पेश, माइन्युट, पत्राचार, टीप्पणी पेश र निर्णय कार्यान्वयनको अवस्था
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {stageStats.map((st, idx) => {
            const pct = Math.round((st.count / maxStageCount) * 100);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() =>
                  showWorkDetails(
                    `${st.label} चरणका कार्य विवरण`,
                    scopedWorkloads.filter(
                      (entry) =>
                        entry.category === 'complaint_investigation' &&
                        entry.investigationStage === st.id
                    )
                  )
                }
                aria-label={`${st.label} चरणका कार्य विवरण`}
                className="border border-slate-200 rounded-md p-3 bg-slate-50/50 flex flex-col justify-between gap-2 text-left hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#007ACC]"
              >
                <div className="text-[11px] font-medium text-slate-600 leading-snug">
                  {toNepaliDigits(idx + 1)}. {st.shortLabel}
                </div>
                <div className="space-y-1">
                  <div className="text-lg font-bold text-slate-900 tabular-nums">
                    {toNepaliDigits(st.count)}
                  </div>
                  <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#007ACC] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Activity Heatmap Section */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">कार्यबोझ घनत्व (Heatmap)</h3>
            <p className="text-xs text-slate-500">
              {heatmapMode === 'calendar'
                ? `वि.सं. ${toNepaliDigits(selectedYear)} को दैनिक कार्यसम्पादन घनत्व`
                : 'अधिकृत र कार्य प्रकृति बीचको कार्यबोझ वितरण म्याट्रिक्स'}
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setHeatmapMode('calendar')}
              className={`px-3 py-1 text-xs font-medium rounded ${
                heatmapMode === 'calendar' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Calendar Heatmap (BS)
            </button>
            {profile.role !== 'officer' && (
              <button
                type="button"
                onClick={() => setHeatmapMode('matrix')}
                className={`px-3 py-1 text-xs font-medium rounded ${
                  heatmapMode === 'matrix' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                अधिकृत म्याट्रिक्स
              </button>
            )}
          </div>
        </div>

        <div className="p-5 overflow-x-auto">
          {heatmapMode === 'calendar' ? (
            <div className="space-y-3 min-w-[700px]">
              <div className="h-7 flex items-center overflow-hidden" aria-live="polite">
                {hoveredCell && (
                  <span className="max-w-full truncate whitespace-nowrap text-xs font-medium text-[#007ACC] bg-slate-50 border border-slate-200 rounded px-3 py-1.5">
                    {hoveredCell}
                  </span>
                )}
              </div>
              <div className="space-y-1">
                {BS_MONTHS.map((mName, mIdx) => {
                  const mNum = mIdx + 1;
                  const daysInM = getDaysInBsMonth(selectedYear, mNum);
                  return (
                    <div key={mName} className="flex items-center gap-2">
                      <span className="w-16 text-[11px] font-medium text-slate-600 shrink-0">
                        {mName}
                      </span>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 32 }, (_, dIdx) => {
                          const dayNum = dIdx + 1;
                          if (dayNum > daysInM) {
                            return <div key={dIdx} className="w-4 h-4" />;
                          }
                          const cell = calendarHeatmapData.map.get(`${mNum}-${dayNum}`);
                          const mins = cell?.minutes || 0;
                          const ratio = mins / calendarHeatmapData.maxMins;
                          const bg =
                            mins === 0
                              ? 'bg-slate-100'
                              : ratio > 0.75
                              ? 'bg-[#007ACC]'
                              : ratio > 0.5
                              ? 'bg-blue-700'
                              : ratio > 0.25
                              ? 'bg-blue-400'
                              : 'bg-blue-200';
                          const fullBs = `${selectedYear}-${String(mNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                          const infoText = `${formatBsDateNepali(fullBs)}: ${toNepaliDigits(
                            cell?.tasks || 0
                          )} कार्य (${formatMinutesNepali(mins)})`;

                          return (
                            <button
                              type="button"
                              key={dIdx}
                              title={infoText}
                              aria-label={`${infoText}; दिनका विवरण खोल्नुहोस्`}
                              aria-pressed={selectedHeatmapDate === fullBs}
                              onClick={() => {
                                setSelectedHeatmapDate(fullBs);
                                showWorkDetails(
                                  `${formatBsDateNepali(fullBs)} का कार्य विवरण`,
                                  workloads.filter(
                                    (entry) =>
                                      entry.bsDate === fullBs && matchesHierarchy(entry)
                                  )
                                );
                              }}
                              onMouseEnter={() => setHoveredCell(infoText)}
                              onMouseLeave={() => setHoveredCell(null)}
                              className={`w-4 h-4 rounded-xs border border-white cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#007ACC] ${
                                selectedHeatmapDate === fullBs ? 'ring-2 ring-amber-500' : ''
                              } ${bg}`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              {selectedHeatmapDate && (
                <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-sm font-semibold text-slate-900">
                      {formatBsDateNepali(selectedHeatmapDate)} का विवरण
                    </h4>
                    <button
                      type="button"
                      onClick={() => setSelectedHeatmapDate(null)}
                      className="p-1 text-slate-500 hover:bg-slate-100 rounded"
                      aria-label="दिनको विवरण बन्द गर्नुहोस्"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1">दैनिक कार्य</p>
                    {selectedDayWorkloads.length === 0 ? (
                      <p className="text-xs text-slate-500">यस दिनको कार्य अभिलेख छैन।</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {selectedDayWorkloads.map((entry) => (
                          <div key={entry.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <p className="font-medium text-slate-800">{entry.subject}</p>
                              <p className="text-[11px] text-slate-500">
                                {entry.officerName} · {getCategoryLabel(entry.category)}
                              </p>
                            </div>
                            <span className="text-slate-600 whitespace-nowrap">
                              {formatMinutesNepali(entry.durationMinutes)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1">उजुरी अभिलेख</p>
                    {selectedDayComplaints.length === 0 ? (
                      <p className="text-xs text-slate-500">यस दिनको उजुरी अभिलेख छैन।</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {selectedDayComplaints.map((entry) => (
                          <div key={entry.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <p className="font-medium text-slate-800">{entry.subject}</p>
                              <p className="text-[11px] text-slate-500">{entry.officerName} · {entry.stage}</p>
                            </div>
                            <span className="text-slate-600 whitespace-nowrap">
                              प्राप्त {toNepaliDigits(entry.receivedCount)} · फर्छ्यौट {toNepaliDigits(entry.disposedCount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          ) : officerMatrix.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              छानिएको अवधिमा म्याट्रिक्स देखाउन पर्याप्त कार्य विवरण छैन।
            </p>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2 px-3">अधिकृत</th>
                  {WORKLOAD_CATEGORIES.map((c) => (
                    <th key={c.id} className="py-2 px-2 text-center font-medium">
                      {c.label}
                    </th>
                  ))}
                  <th className="py-2 px-3 text-right">कुल समय</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {officerMatrix.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{row.name}</div>
                      <div className="text-[11px] text-slate-500">{row.shakha}</div>
                    </td>
                    {WORKLOAD_CATEGORIES.map((c) => {
                      const cnt = row.counts[c.id] || 0;
                      const bg =
                        cnt === 0
                          ? 'bg-slate-50 text-slate-300'
                          : cnt >= 6
                          ? 'bg-[#007ACC] text-white'
                          : cnt >= 3
                          ? 'bg-blue-600 text-white'
                          : 'bg-blue-100 text-blue-900';
                      return (
                        <td key={c.id} className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              showWorkDetails(
                                `${row.name} · ${c.label} का कार्य विवरण`,
                                scopedWorkloads.filter(
                                  (entry) =>
                                    entry.officerId === row.id && entry.category === c.id
                                )
                              )
                            }
                            aria-label={`${row.name} को ${c.label} का कार्य विवरण खोल्नुहोस्`}
                            className={`inline-block min-w-8 py-1 px-2 rounded font-semibold tabular-nums ${bg}`}
                          >
                            {toNepaliDigits(cnt)}
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatMinutesNepali(row.totalMinutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Nepal 77-District Choropleth Map */}
      <details className="rounded-xl border border-slate-200 bg-white">
        <summary className="cursor-pointer px-5 py-4 text-sm font-semibold text-slate-800">नक्सा विश्लेषण खोल्नुहोस्</summary>
        <NepalChoroplethMap workloads={scopedWorkloads} complaints={scopedComplaints} />
      </details>
      {workDetails &&
        createPortal(
          <div
            className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/50 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setWorkDetails(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="work-details-title"
              className="w-full max-w-3xl max-h-[85vh] overflow-hidden rounded-xl bg-white shadow-2xl"
            >
              <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
                <div>
                  <h3 id="work-details-title" className="text-base font-bold text-slate-900">
                    {workDetails.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {toNepaliDigits(workDetails.entries.length)} अभिलेख · कुल समय{' '}
                    {formatMinutesNepali(
                      workDetails.entries.reduce(
                        (total, entry) => total + entry.durationMinutes,
                        0
                      )
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWorkDetails(null)}
                  aria-label="कार्य विवरण बन्द गर्नुहोस्"
                  className="shrink-0 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>
              <div className="max-h-[calc(85vh-5rem)] overflow-y-auto px-5">
                {workDetails.entries.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    कार्य अभिलेख उपलब्ध छैन।
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {workDetails.entries.map((entry) => (
                      <article
                        key={entry.id}
                        className="grid gap-2 py-3 text-xs sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto]"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{entry.officerName}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {formatBsDateNepali(entry.bsDate)} · {getShakhaById(entry.shakhaId)?.name}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800">{entry.subject}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {getCategoryLabel(entry.category)}
                            {entry.investigationStage
                              ? ` · ${getStageShortLabel(entry.investigationStage)}`
                              : ''}
                          </p>
                        </div>
                        <div className="text-left sm:text-right">
                          <p className="font-semibold tabular-nums text-[#007ACC]">
                            {formatMinutesNepali(entry.durationMinutes)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {toNepaliDigits(entry.taskCount)} कार्य
                          </p>
                        </div>
                        <details className="sm:col-span-3 rounded-md bg-slate-50 px-3 py-2">
                          <summary className="cursor-pointer text-[11px] font-semibold text-[#007ACC]">पूरा विवरण</summary>
                          <div className="mt-2 grid gap-2 text-[11px] text-slate-600 sm:grid-cols-2">
                            <p>मन्त्रालय: {entry.ministry || 'उल्लेख छैन'}</p>
                            <p>स्थान: {[entry.district, entry.municipality].filter(Boolean).join(', ') || 'उल्लेख छैन'}</p>
                            <p className="sm:col-span-2">कैफियत: {entry.remarks || 'कैफियत छैन'}</p>
                            {formatUpdatedAt(entry.updatedAt) && <p className="sm:col-span-2">अन्तिम सम्पादन: {formatUpdatedAt(entry.updatedAt)}</p>}
                          </div>
                        </details>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>,
          document.body
        )}
    </div>
  );
};
