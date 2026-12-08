import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  BarChart3,
  ClipboardList,
  FileWarning,
  Users,
  Building2,
  LogOut,
  Plus,
  Menu,
  X,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import { ROLE_LABELS, getMahashakhaById, getShakhaById } from './constants/orgStructure';
import {
  bootstrapAdminProfile,
  deleteSeededSampleRecordsAdmin,
  findPendingInviteByEmail,
  getStaffProfile,
  isBootstrapAdminEmail,
  listScopedComplaintLogs,
  listScopedStaff,
  listScopedWorkloadEntries,
  listUserInvitesAdmin,
  listUserPrivateEmailsAdmin,
  registerUserProfile,
  subscribeScopedComplaintLogs,
  subscribeScopedWorkloadEntries,
} from './services/firestoreService';
import { ComplaintLog, StaffProfile, UserInvite, WorkloadEntry } from './types/nvc';
import { formatBsDateNepali, getCurrentBsDate } from './utils/nepaliBridge';
import { LoginScreen } from './components/LoginScreen';
import { OnboardingView } from './components/OnboardingView';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { WorkloadEntryView } from './components/WorkloadEntryView';
import { ComplaintLedgerView } from './components/ComplaintLedgerView';
import { StaffHierarchyView } from './components/StaffHierarchyView';
import { AdminUserManagement } from './components/AdminUserManagement';

type ActiveTab = 'dashboard' | 'workload' | 'complaints' | 'hierarchy' | 'users';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [pendingInvite, setPendingInvite] = useState<UserInvite | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);

  const [staffList, setStaffList] = useState<StaffProfile[]>([]);
  const [invites, setInvites] = useState<UserInvite[]>([]);
  const [emailMap, setEmailMap] = useState<Record<string, string>>({});
  const [workloads, setWorkloads] = useState<WorkloadEntry[]>([]);
  const [complaints, setComplaints] = useState<ComplaintLog[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [emblemError, setEmblemError] = useState(false);
  const sampleRecordsCleaned = useRef(false);

  const loadScopedData = useCallback(async (userProfile: StaffProfile) => {
    if (userProfile.status !== 'active') return;
    setDataLoading(true);
    try {
      if (userProfile.role === 'admin' && !sampleRecordsCleaned.current) {
        await deleteSeededSampleRecordsAdmin(userProfile);
        sampleRecordsCleaned.current = true;
      }

      const [staff, wl, cmp] = await Promise.all([
        listScopedStaff(userProfile),
        listScopedWorkloadEntries(userProfile),
        listScopedComplaintLogs(userProfile),
      ]);
      setStaffList(staff);
      setWorkloads(wl);
      setComplaints(cmp);

      if (userProfile.role === 'admin') {
        const [invList, privMap] = await Promise.all([
          listUserInvitesAdmin(),
          listUserPrivateEmailsAdmin(),
        ]);
        setInvites(invList);
        setEmailMap(privMap);
      }
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        sampleRecordsCleaned.current = false;
        setProfile(null);
        setPendingInvite(null);
        setNeedsOnboarding(false);
        setStaffList([]);
        setWorkloads([]);
        setComplaints([]);
        setAuthReady(true);
        return;
      }

      try {
        let existing = await getStaffProfile(user.uid);
        if (!existing && isBootstrapAdminEmail(user.email)) {
          existing = await bootstrapAdminProfile(
            user.uid,
            user.email || '',
            user.displayName || 'प्रणाली प्रशासक'
          );
        }

        if (existing) {
          setProfile(existing);
          setNeedsOnboarding(false);
          await loadScopedData(existing);
        } else {
          const invite = user.email ? await findPendingInviteByEmail(user.email) : null;
          setPendingInvite(invite);
          setNeedsOnboarding(true);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'प्रोफाइल लोड गर्न सकिएन।');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [loadScopedData]);

  useEffect(() => {
    if (
      !profile ||
      profile.status !== 'active' ||
      (profile.role !== 'shakha' && profile.role !== 'mahashakha')
    ) {
      return;
    }

    const handleSubscriptionError = (error: Error) => {
      setAuthError(`प्रत्यक्ष डाटा अद्यावधिक गर्न सकिएन: ${error.message}`);
    };
    const stopWorkloads = subscribeScopedWorkloadEntries(
      profile,
      setWorkloads,
      handleSubscriptionError
    );
    const stopComplaints = subscribeScopedComplaintLogs(
      profile,
      setComplaints,
      handleSubscriptionError
    );
    return () => {
      stopWorkloads();
      stopComplaints();
    };
  }, [profile]);

  useEffect(() => {
    if (
      profile?.role === 'admin' &&
      (activeTab === 'workload' || activeTab === 'complaints')
    ) {
      setActiveTab('dashboard');
    }
  }, [profile?.role, activeTab]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const errorCode =
        typeof err === 'object' && err !== null && 'code' in err ? err.code : null;
      setAuthError(
        errorCode === 'auth/unauthorized-domain'
          ? `यो साइटको डोमेन (${window.location.hostname}) Firebase Authentication मा अधिकृत छैन। Firebase Console को diary-d9e25 → Authentication → Settings → Authorized domains मा यो hostname थप्नुहोस्।`
          : err instanceof Error
          ? err.message
          : 'लग-इन प्रक्रिया असफल भयो।'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleCompleteOnboarding = async (formData: {
    fullName: string;
    designation: string;
    shakhaId: string;
    assignedMinistries: string[];
    assignedProvinces: number[];
  }) => {
    if (!firebaseUser) return;
    const created = await registerUserProfile({
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      fullName: formData.fullName,
      designation: formData.designation,
      shakhaId: formData.shakhaId,
      assignedMinistries: formData.assignedMinistries,
      assignedProvinces: formData.assignedProvinces,
      invite: pendingInvite,
    });
    setProfile(created);
    setNeedsOnboarding(false);
    setPendingInvite(null);
    await loadScopedData(created);
  };

  const refreshData = useCallback(async () => {
    if (!profile) return;
    const freshProfile = await getStaffProfile(profile.uid);
    const activeProfile = freshProfile || profile;
    setProfile(activeProfile);
    await loadScopedData(activeProfile);
  }, [profile, loadScopedData]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-600 font-medium">प्रणाली तयार हुँदैछ...</div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginScreen onSignIn={handleSignIn} loading={authLoading} error={authError} />;
  }

  if (needsOnboarding || !profile) {
    return (
      <OnboardingView
        email={firebaseUser.email || ''}
        defaultName={firebaseUser.displayName || ''}
        pendingInvite={pendingInvite}
        onComplete={handleCompleteOnboarding}
        onSignOut={handleSignOut}
      />
    );
  }

  if (profile.status === 'inactive') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900">प्रयोगकर्ता खाता निष्क्रिय छ</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                तपाईंको प्रयोगकर्ता खाता हाल प्रणाली प्रशासकद्वारा निष्क्रिय (Inactive) गरिएको छ।
                पुनः सक्रिय गर्न प्रशासन शाखा / प्रणाली प्रशासकलाई सम्पर्क गर्नुहोस्।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-2 text-xs font-semibold text-white bg-[#0F2942] rounded-md hover:bg-[#17395B]"
          >
            बाहिरिनुहोस्
          </button>
        </div>
      </div>
    );
  }

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode; show: boolean }[] = [
    {
      id: 'dashboard',
      label: 'ड्यासबोर्ड विश्लेषण',
      icon: <BarChart3 className="w-4 h-4" />,
      show: true,
    },
    {
      id: 'workload',
      label: 'दैनिक कार्य प्रविष्टि',
      icon: <ClipboardList className="w-4 h-4" />,
      show: profile.role !== 'admin',
    },
    {
      id: 'complaints',
      label: 'उजुरी दर्ता / फर्छ्यौट',
      icon: <FileWarning className="w-4 h-4" />,
      show: profile.role !== 'admin',
    },
    {
      id: 'hierarchy',
      label: 'महाशाखा तथा शाखा',
      icon: <Building2 className="w-4 h-4" />,
      show: true,
    },
    {
      id: 'users',
      label: 'प्रयोगकर्ता व्यवस्थापन',
      icon: <Users className="w-4 h-4" />,
      show: profile.role === 'admin',
    },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label || '';
  const todayBs = getCurrentBsDate();

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar Desktop */}
    <aside
      className={`hidden lg:flex lg:flex-col ${
        sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
      } shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen transition-[width] duration-200`}
    >
      <div
        className={`px-3 py-4 border-b border-slate-200 ${
          sidebarCollapsed
            ? 'flex flex-col items-center gap-3'
            : 'flex items-center gap-3'
        }`}
      >
          {!emblemError ? (
            <img
              src="/assets/aistudio/emblem_3f8b5b98.webp"
              alt="नेपाल सरकारको निशान छाप"
              referrerPolicy="no-referrer"
              onError={() => setEmblemError(true)}
              className="w-9 h-9 object-contain shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded bg-[#0F2942] text-white flex items-center justify-center font-bold text-xs shrink-0">
              रा.स.के.
            </div>
          )}
          {!sidebarCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-red-700 leading-none">नेपाल सरकार</p>
              <p className="text-sm font-bold text-slate-900 truncate mt-1">
                राष्ट्रिय सतर्कता केन्द्र
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            aria-label={sidebarCollapsed ? 'साइडबार फैलाउनुहोस्' : 'साइडबार संकुचित गर्नुहोस्'}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'साइडबार फैलाउनुहोस्' : 'साइडबार संकुचित गर्नुहोस्'}
            className="p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 rounded"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav
          className={`flex-1 py-4 space-y-1 overflow-y-auto ${
            sidebarCollapsed ? 'px-2' : 'px-3'
          }`}
        >
          {navItems
            .filter((item) => item.show)
            .map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-11 flex items-center ${
                    sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                  } py-2.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#0F2942] text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </button>
              );
            })}
        </nav>

        <div
          className={`border-t border-slate-200 bg-slate-50/70 ${
            sidebarCollapsed
              ? 'p-3 flex flex-col items-center gap-3'
              : 'p-4 space-y-3'
          }`}
        >
          {!sidebarCollapsed && (
            <div className="text-xs">
              <p className="font-semibold text-slate-900 truncate">{profile.fullName}</p>
              <p className="text-[11px] text-slate-500 truncate">
                {profile.role === 'admin'
                  ? ROLE_LABELS.admin
                  : `${profile.designation} · ${ROLE_LABELS[profile.role]}`}
              </p>
              {profile.role !== 'admin' && (
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {profile.role === 'mahashakha'
                    ? getMahashakhaById(profile.mahashakhaId)?.name
                    : getShakhaById(profile.shakhaId)?.name}
                </p>
              )}
            </div>
          )}
          <div
            className={`text-[11px] text-slate-500 ${
              sidebarCollapsed
                ? 'flex justify-center'
                : 'flex items-center justify-between pt-2 border-t border-slate-200'
            }`}
          >
            {!sidebarCollapsed && (
              <span className="tabular-nums">{formatBsDateNepali(todayBs)}</span>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="बाहिरिनुहोस्"
              title="बाहिरिनुहोस्"
              className="inline-flex items-center gap-1 text-red-700 hover:underline font-medium cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              {!sidebarCollapsed && 'बाहिरिनुहोस्'}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside id="mobile-navigation" aria-label="Main navigation" className="relative w-[min(19rem,86vw)] bg-white h-full flex flex-col border-r border-slate-200 z-10 shadow-2xl">
            <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">राष्ट्रिय सतर्कता केन्द्र</span>
              <button type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-600" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems
                .filter((i) => i.show)
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    aria-current={activeTab === item.id ? 'page' : undefined}
                    className={`w-full min-h-11 flex items-center gap-2.5 px-3 py-2.5 text-sm font-semibold rounded-lg transition-colors ${
                      activeTab === item.id
                        ? 'bg-[#0F2942] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
            </nav>
            <div className="p-4 border-t border-slate-200 text-xs space-y-2">
              <p className="font-semibold text-slate-900">{profile.fullName}</p>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 text-red-700 font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                बाहिरिनुहोस्
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 sticky top-0 z-30 shadow-[0_1px_4px_rgb(15_41_66_/_4%)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden min-h-11 min-w-11 inline-flex items-center justify-center text-slate-700 hover:bg-slate-100 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2942]"
              aria-label="मेनु खोल्नुहोस्"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              <span className="font-medium text-slate-700">कार्यबोझ विश्लेषण प्रणाली</span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-slate-900">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {profile.role !== 'admin' && activeTab !== 'workload' && (
              <button
                type="button"
                onClick={() => setActiveTab('workload')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2942] hover:bg-[#17395B] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                नयाँ कार्य प्रविष्टि
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 min-w-0 w-full p-4 sm:p-6 lg:p-8 max-w-[1800px] mx-auto">
          {authError && (
            <div
              role="alert"
              className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
            >
              {authError}
            </div>
          )}
          {dataLoading && workloads.length === 0 && complaints.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
              तथ्याङ्क लोड हुँदैछ...
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <AnalyticsDashboard
                  profile={profile}
                  staffList={staffList}
                  workloads={workloads}
                  complaints={complaints}
                  onRefresh={refreshData}
                />
              )}

              {activeTab === 'workload' && profile.role !== 'admin' && (
                <WorkloadEntryView
                  profile={profile}
                  entries={workloads}
                  onRefresh={refreshData}
                />
              )}

              {activeTab === 'complaints' && profile.role !== 'admin' && (
                <ComplaintLedgerView
                  profile={profile}
                  logs={complaints}
                  onRefresh={refreshData}
                />
              )}

              {activeTab === 'hierarchy' && (
                <StaffHierarchyView
                  profile={profile}
                  staffList={staffList}
                  workloads={workloads}
                  complaints={complaints}
                />
              )}

              {activeTab === 'users' && profile.role === 'admin' && (
                <AdminUserManagement
                  currentUser={profile}
                  staffList={staffList}
                  invites={invites}
                  emailMap={emailMap}
                  onRefresh={refreshData}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
