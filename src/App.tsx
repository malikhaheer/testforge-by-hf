import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { Loader2, AlertCircle } from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  ensureUserProfile,
  listMyProjects,
  fetchProject,
  listSharedProjectMaterials,
  updateProjectSharing,
  cloneSharedProjectToMyAccount,
  createQuiz,
  CreateQuizInput,
  listMyQuizzes,
  fetchQuizFull,
  updateQuizSharing,
  deleteQuiz,
  saveAttemptRecord,
  listMyAttempts,
  loadLocalGuestAttempts,
  deleteAttempt,
  fetchAppAccessConfig,
  subscribeToAppReleaseConfig,
  saveAppReleaseConfig,
  subscribeToUserApproval,
  subscribeToAdminNotes,
} from './lib/storage';
import {
  AppView,
  ADMIN_EMAIL,
  AppAccessConfig,
  AppReleaseConfig,
  AdminNoteRecord,
  DEFAULT_APP_ACCESS_CONFIG,
  DEFAULT_APP_RELEASE_CONFIG,
  ProjectMeta,
  ProjectMaterial,
  QuizMeta,
  QuizFull,
  AttemptRecord,
  AttemptAnswer,
  ActiveExamSession,
  DifficultyLevel,
  McqQuestion,
  RetryMode,
  GeneratedQuizDraft,
} from './types/quiz';
import {
  readSharedQuizIdFromUrl,
  clearSharedQuizParamFromUrl,
  readSharedProjectIdFromUrl,
  clearSharedProjectParamFromUrl,
  readPendingApprovalFromUrl,
  clearApproveParamsFromUrl,
  PendingApprovalLinkData,
  prepareExamQuestions,
  generateSafeId,
  isMultiSelectQuestion,
} from './lib/validation';
import { AppTheme, loadSavedTheme, applyTheme } from './lib/theme';
import { isNativeCapacitor } from './lib/platform';
import {
  focusAudio,
  loadFocusSoundPrefs,
  saveFocusSoundPrefs,
  FocusSoundId,
  FOCUS_SOUND_OPTIONS,
} from './lib/focusAudio';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { SideMenu } from './components/SideMenu';
import { BottomNav } from './components/BottomNav';
import { JoinTestModal } from './components/JoinTestModal';
import { Toast, ToastMessage } from './components/Toast';
import { ShareModal } from './components/ShareModal';
import { ShareProjectModal } from './components/ShareProjectModal';
import { FocusSoundModal } from './components/FocusSoundModal';
import { AccessPermissionModal } from './components/AccessPermissionModal';
import { GuestWelcomeView } from './components/GuestWelcomeView';
import { ApprovalsView } from './components/ApprovalsView';
import { SettingsView } from './components/SettingsView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { NotificationPromptBanner } from './components/NotificationPromptBanner';
import { UpdateRequiredBanner, UpdateRequiredView } from './components/UpdateRequiredCard';
import { SharedProjectView } from './components/SharedProjectView';
import { APP_VERSION_CODE, APP_VERSION_NAME, isSafeHttpsUrl } from './lib/appVersion';
import {
  AppNotificationItem,
  DeviceNotificationPermission,
  getDeviceNotificationPermission,
  checkDeviceNotificationPermission,
  loadNotificationsEnabled,
  saveNotificationsEnabled,
  hasSeenNotificationPrompt,
  markNotificationPromptSeen,
  registerNotificationServiceWorker,
  requestDeviceNotificationPermission,
  showDeviceNotification,
  loadNotificationInbox,
  saveNotificationInbox,
  loadSeenNoteIds,
  saveSeenNoteIds,
  loadLastKnownApproval,
  saveLastKnownApproval,
} from './lib/notifications';
import { StudioView } from './components/StudioView';
import { ProjectsView } from './components/ProjectsView';
import { DraftEditorView } from './components/DraftEditorView';
import { LibraryView } from './components/LibraryView';
import { QuizLobby } from './components/QuizLobby';
import { ExamView } from './components/ExamView';
import { ResultsView } from './components/ResultsView';
import { RecordsView } from './components/RecordsView';

function TestForgeApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [currentView, setCurrentView] = useState<AppView>('studio');
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [quizzes, setQuizzes] = useState<QuizMeta[]>([]);
  const [quizzesLoading, setQuizzesLoading] = useState(false);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [attemptsLoading, setAttemptsLoading] = useState(false);

  // Shared draft editor state (fed by Studio OR Projects!)
  const [activeDraft, setActiveDraft] = useState<GeneratedQuizDraft | null>(null);
  const [draftReturnView, setDraftReturnView] = useState<'studio' | 'projects'>('studio');

  // Lobby / active exam / results state
  const [lobbyQuiz, setLobbyQuiz] = useState<QuizFull | null>(null);
  const [lobbyLoading, setLobbyLoading] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<ActiveExamSession | null>(null);
  const [submittingExam, setSubmittingExam] = useState(false);
  const [latestResult, setLatestResult] = useState<{
    attempt: AttemptRecord;
    quiz: QuizFull;
    questions: McqQuestion[];
    previousScorePercent: number | null;
  } | null>(null);

  const [shareQuiz, setShareQuiz] = useState<QuizMeta | null>(null);
  const [shareProject, setShareProject] = useState<ProjectMeta | null>(null);
  const [sharedProjectView, setSharedProjectView] = useState<{
    project: ProjectMeta;
    materials: ProjectMaterial[];
  } | null>(null);
  const [sharedProjectCloning, setSharedProjectCloning] = useState(false);

  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinLoading, setJoinLoading] = useState(false);
  const [sideMenuOpen, setSideMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Access approval & developer contact config
  const [accessConfig, setAccessConfig] = useState<AppAccessConfig>(DEFAULT_APP_ACCESS_CONFIG);
  const [accessApproved, setAccessApproved] = useState(false);
  const [approvalChecking, setApprovalChecking] = useState(false);
  const [permissionModalOpen, setPermissionModalOpen] = useState(false);
  const [permissionFeatureLabel, setPermissionFeatureLabel] = useState<string | undefined>(
    undefined
  );
  const [pendingApproval, setPendingApproval] = useState<PendingApprovalLinkData | null>(() =>
    readPendingApprovalFromUrl()
  );
  const handledApprovalAdminRef = useRef<string | null>(null);
  const notifiedApprovalGuestRef = useRef(false);

  // Notifications & admin broadcast notes
  const [adminNotes, setAdminNotes] = useState<AdminNoteRecord[]>([]);
  const [releaseConfig, setReleaseConfig] = useState<AppReleaseConfig>(DEFAULT_APP_RELEASE_CONFIG);
  const [releaseLoaded, setReleaseLoaded] = useState(false);
  const [releaseExistsInDb, setReleaseExistsInDb] = useState(false);
  const autoPromotedVersionRef = useRef<number | null>(null);
  const [notifications, setNotifications] = useState<AppNotificationItem[]>(() =>
    loadNotificationInbox()
  );
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() =>
    loadNotificationsEnabled()
  );
  const [devicePermission, setDevicePermission] = useState<DeviceNotificationPermission>(() =>
    getDeviceNotificationPermission()
  );
  const [notifPromptOpen, setNotifPromptOpen] = useState(false);
  const initialNotesLoadedRef = useRef(false);

  // Theme state
  const [theme, setTheme] = useState<AppTheme>(() => loadSavedTheme());

  // Ambient focus audio state
  const [soundId, setSoundId] = useState<FocusSoundId>(() => loadFocusSoundPrefs().soundId);
  const [soundVolume, setSoundVolume] = useState<number>(() => loadFocusSoundPrefs().volume);
  const [soundPlaying, setSoundPlaying] = useState(false);
  const [focusSoundModalOpen, setFocusSoundModalOpen] = useState(false);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveFocusSoundPrefs({ soundId, volume: soundVolume });
  }, [soundId, soundVolume]);

  const soundLabel =
    FOCUS_SOUND_OPTIONS.find((opt) => opt.id === soundId)?.label ?? 'Focus';

  function handleCycleTheme() {
    setTheme((prev) => (prev === 'light' ? 'paper' : prev === 'paper' ? 'dark' : 'light'));
  }

  async function handleToggleSound() {
    if (soundPlaying) {
      focusAudio.stop();
      setSoundPlaying(false);
      return;
    }
    try {
      await focusAudio.start(soundId, soundVolume);
      setSoundPlaying(true);
    } catch {
      setToast({
        id: generateSafeId('toast'),
        tone: 'error',
        text: 'Audio playback was blocked by the browser. Tap again to play.',
      });
    }
  }

  async function handleSelectSound(nextId: FocusSoundId) {
    setSoundId(nextId);
    if (soundPlaying) {
      try {
        await focusAudio.start(nextId, soundVolume);
      } catch {
        setSoundPlaying(false);
      }
    }
  }

  function handleChangeVolume(nextVol: number) {
    setSoundVolume(nextVol);
    focusAudio.setVolume(nextVol);
  }

  const notify = useCallback((tone: 'success' | 'error' | 'info', text: string) => {
    setToast({ id: generateSafeId('toast'), tone, text });
  }, []);

  const isAdmin = Boolean(user?.email && user.email.toLowerCase() === ADMIN_EMAIL);
  const hasFullAccess = isAdmin || accessApproved;
  const isUpdateRequired = Boolean(
    !isAdmin && releaseConfig.requireUpdate && APP_VERSION_CODE < releaseConfig.versionCode
  );

  const openPermissionModal = useCallback((featureLabel?: string) => {
    setPermissionFeatureLabel(featureLabel);
    setPermissionModalOpen(true);
  }, []);

  const pushNotification = useCallback(
    (
      kind: AppNotificationItem['kind'],
      title: string,
      body: string,
      options?: {
        id?: string;
        tag?: string;
        toast?: boolean;
        actionUrl?: string;
        actionLabel?: string;
      }
    ) => {
      const item: AppNotificationItem = {
        id: options?.id || generateSafeId('ntf'),
        kind,
        title,
        body,
        createdAtIso: new Date().toISOString(),
        read: false,
        ...(options?.actionUrl ? { actionUrl: options.actionUrl } : {}),
        ...(options?.actionLabel ? { actionLabel: options.actionLabel } : {}),
      };
      setNotifications((prev) => {
        if (prev.some((p) => p.id === item.id)) return prev;
        const next = [item, ...prev].slice(0, 30);
        saveNotificationInbox(next);
        return next;
      });
      if (options?.toast !== false) {
        notify(kind === 'approval' ? 'success' : 'info', title);
      }
      showDeviceNotification(title, body, options?.tag || item.id);
    },
    [notify]
  );

  // Register notification service worker & show first-time permission prompt
  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    registerNotificationServiceWorker();
    checkDeviceNotificationPermission().then((perm) => {
      if (cancelled) return;
      setDevicePermission(perm);
      if (perm === 'default' && !hasSeenNotificationPrompt()) {
        timer = window.setTimeout(() => {
          setNotifPromptOpen(true);
        }, 1200);
      }
    });
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  // Load public developer contact config once
  useEffect(() => {
    let cancelled = false;
    fetchAppAccessConfig().then((cfg) => {
      if (!cancelled) setAccessConfig(cfg);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Subscribe to public App Release Config (/appConfig/release)
  useEffect(() => {
    const unsubscribe = subscribeToAppReleaseConfig((release, existsInDb) => {
      setReleaseConfig(release);
      setReleaseExistsInDb(existsInDb);
      setReleaseLoaded(true);
    });
    return unsubscribe;
  }, []);

  // Auto-promote latest version when Admin opens a newer installed build
  useEffect(() => {
    if (!authReady || !isAdmin || !releaseLoaded) return;
    if (autoPromotedVersionRef.current === APP_VERSION_CODE) return;
    const needsSeed = !releaseExistsInDb;
    const isNewerAdminBuild = APP_VERSION_CODE > releaseConfig.versionCode;
    if (!needsSeed && !isNewerAdminBuild) return;

    autoPromotedVersionRef.current = APP_VERSION_CODE;
    saveAppReleaseConfig({
      versionCode: APP_VERSION_CODE,
      versionName: APP_VERSION_NAME,
      apkUrl: releaseConfig.apkUrl,
      releaseNotes: releaseConfig.releaseNotes,
      requireUpdate: isNewerAdminBuild ? true : releaseConfig.requireUpdate,
    })
      .then((saved) => {
        setReleaseConfig(saved);
        setReleaseExistsInDb(true);
        if (isNewerAdminBuild) {
          notify(
            'success',
            `New version v${saved.versionName} (#${saved.versionCode}) is now live! Other users will be asked to update.`
          );
        }
      })
      .catch(() => {
        autoPromotedVersionRef.current = null;
      });
  }, [
    authReady,
    isAdmin,
    releaseLoaded,
    releaseExistsInDb,
    releaseConfig.versionCode,
    releaseConfig.apkUrl,
    releaseConfig.releaseNotes,
    releaseConfig.requireUpdate,
    notify,
  ]);

  // Notify outdated users automatically when a mandatory update is active
  useEffect(() => {
    if (!isUpdateRequired) return;
    const safeApk = isSafeHttpsUrl(releaseConfig.apkUrl) ? releaseConfig.apkUrl : '';
    pushNotification(
      'update',
      `Update Required: v${releaseConfig.versionName}`,
      releaseConfig.releaseNotes ||
        `A new version of TestForge by Hf (v${releaseConfig.versionName}) is required to unlock extra features. Joining shared tests still works.`,
      {
        id: `release_v${releaseConfig.versionCode}`,
        tag: `release_v${releaseConfig.versionCode}`,
        toast: false,
        actionUrl: safeApk || undefined,
        actionLabel: safeApk ? `Download APK (v${releaseConfig.versionName})` : undefined,
      }
    );
  }, [
    isUpdateRequired,
    releaseConfig.versionCode,
    releaseConfig.versionName,
    releaseConfig.releaseNotes,
    releaseConfig.apkUrl,
    pushNotification,
  ]);

  // Subscribe to public Admin Notes / Announcements (live notifications for everyone)
  useEffect(() => {
    const unsubscribe = subscribeToAdminNotes((notes) => {
      setAdminNotes(notes);
      const seenSet = new Set(loadSeenNoteIds());
      const unseen = notes.filter((n) => !seenSet.has(n.id));
      if (unseen.length > 0) {
        const isInitial = !initialNotesLoadedRef.current;
        const toNotify = isInitial ? unseen.slice(0, 3) : unseen;
        for (const note of [...toNotify].reverse()) {
          const safeApk = isSafeHttpsUrl(note.apkUrl) ? note.apkUrl : '';
          pushNotification(safeApk ? 'update' : 'announcement', note.title, note.message, {
            id: `note_${note.id}`,
            tag: `note_${note.id}`,
            toast: !isInitial,
            actionUrl: safeApk || undefined,
            actionLabel: safeApk
              ? `Download APK${note.versionName ? ` (v${note.versionName})` : ''}`
              : undefined,
          });
        }
        saveSeenNoteIds([...seenSet, ...notes.map((n) => n.id)]);
      }
      initialNotesLoadedRef.current = true;
    });
    return unsubscribe;
  }, [pushNotification]);

  // Auth listener (user approval is monitored in real time below)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const emailLower = (nextUser.email || '').toLowerCase();
        const isOwnerAdmin = emailLower === ADMIN_EMAIL;
        setApprovalChecking(!isOwnerAdmin);
        setAuthReady(true);

        try {
          await ensureUserProfile(nextUser.uid, nextUser.displayName || 'Educator');
        } catch {
          // continue loading workspace
        }

        if (isOwnerAdmin) {
          setAccessApproved(true);
          setApprovalChecking(false);
        } else if (!emailLower) {
          setAccessApproved(false);
          setApprovalChecking(false);
        }
      } else {
        setAccessApproved(false);
        setApprovalChecking(false);
        setAuthReady(true);
        setProjects([]);
        setQuizzes([]);
        setAttempts(loadLocalGuestAttempts());
      }
    });
    return unsubscribe;
  }, []);

  // Real-time listener on approvedUsers/{email}: notifies user immediately when granted!
  useEffect(() => {
    if (!authReady || !user) return;
    const emailLower = (user.email || '').toLowerCase();
    if (!emailLower || emailLower === ADMIN_EMAIL) return;

    let firstSnapshot = true;
    const unsubscribe = subscribeToUserApproval(emailLower, (approved) => {
      const prevKnown = loadLastKnownApproval(emailLower);
      setAccessApproved(approved);
      setApprovalChecking(false);

      if (approved && prevKnown === false) {
        pushNotification(
          'approval',
          'Permission Granted!',
          'Your access to TestForge by Hf has been approved. All Studio, Projects, Library, and Records features are now unlocked!',
          { tag: `approval_${emailLower}` }
        );
      } else if (approved && prevKnown === null && !firstSnapshot) {
        pushNotification(
          'approval',
          'Permission Granted!',
          'Your access to TestForge by Hf has been approved. All features are now unlocked!',
          { tag: `approval_${emailLower}` }
        );
      }

      saveLastKnownApproval(emailLower, approved);
      firstSnapshot = false;
    });
    return unsubscribe;
  }, [authReady, user, pushNotification]);

  const refreshUserData = useCallback(
    async (uid: string) => {
      setProjectsLoading(true);
      setQuizzesLoading(true);
      setAttemptsLoading(true);
      try {
        const [projectList, quizList, attemptList] = await Promise.all([
          listMyProjects(uid),
          listMyQuizzes(uid),
          listMyAttempts(uid),
        ]);
        setProjects(projectList);
        setQuizzes(quizList);
        setAttempts(attemptList);
      } catch {
        notify('error', 'Could not load your saved data. Please refresh and try again.');
      } finally {
        setProjectsLoading(false);
        setQuizzesLoading(false);
        setAttemptsLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    if (!authReady || !user || approvalChecking) return;
    if (!hasFullAccess) return;
    refreshUserData(user.uid);
  }, [authReady, user, approvalChecking, hasFullAccess, refreshUserData]);

  // Open ApprovalsView automatically when the admin taps an ?approve= link
  useEffect(() => {
    if (!authReady || !pendingApproval || approvalChecking) return;

    if (isAdmin) {
      if (handledApprovalAdminRef.current === pendingApproval.email) return;
      handledApprovalAdminRef.current = pendingApproval.email;
      setLobbyQuiz(null);
      setSharedProjectView(null);
      setActiveDraft(null);
      setLobbyError(null);
      setCurrentView('approvals');
      window.scrollTo({ top: 0 });
    } else if (user) {
      setPendingApproval(null);
      clearApproveParamsFromUrl();
      notify('info', 'Only the developer admin can open approval links.');
    } else if (!notifiedApprovalGuestRef.current) {
      notifiedApprovalGuestRef.current = true;
      notify('info', 'Sign in with the admin Google account to review this approval request.');
    }
  }, [authReady, approvalChecking, user, isAdmin, pendingApproval, notify]);

  useEffect(() => {
    if (!authReady) return;
    const sharedQuizId = readSharedQuizIdFromUrl();
    const sharedProjectId = readSharedProjectIdFromUrl();

    if (!sharedQuizId && !sharedProjectId) return;

    let cancelled = false;
    (async () => {
      setLobbyLoading(true);
      setLobbyError(null);
      try {
        if (sharedQuizId) {
          const fetched = await fetchQuizFull(sharedQuizId);
          if (cancelled) return;
          if (!fetched) {
            setLobbyError('This shared CBT test could not be found or is set to private.');
          } else {
            setSharedProjectView(null);
            setLobbyQuiz(fetched);
          }
        } else if (sharedProjectId) {
          const prj = await fetchProject(sharedProjectId);
          if (cancelled) return;
          if (!prj) {
            setLobbyError(
              'This shared project could not be found or is set to private. Ask the owner to enable Public Sharing.'
            );
          } else {
            const mats = await listSharedProjectMaterials(sharedProjectId);
            if (cancelled) return;
            setLobbyQuiz(null);
            setSharedProjectView({ project: prj, materials: mats });
          }
        }
      } catch {
        if (!cancelled) {
          setLobbyError('Unable to load this shared item. It may be private or removed.');
        }
      } finally {
        if (!cancelled) setLobbyLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady]);

  async function handleSignIn() {
    if (isNativeCapacitor()) {
      notify(
        'info',
        'Google Sign-In is not supported inside this standalone WebView APK. Install TestForge from Chrome (or build a TWA APK via PWABuilder with your published URL) to sign in with Google.'
      );
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
      notify('success', 'Signed in with Google.');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      if (code === 'auth/unauthorized-domain') {
        notify('error', 'This domain is not authorized for Google Sign-In in Firebase.');
        return;
      }
      if (code === 'auth/popup-blocked') {
        notify('error', 'Popup was blocked by the browser. Please allow popups and try again.');
        return;
      }
      notify('error', 'Sign-in could not be completed. Please try again in Chrome.');
    }
  }

  async function handleSignOut() {
    try {
      await signOut(auth);
      setProjects([]);
      setQuizzes([]);
      setAttempts(loadLocalGuestAttempts());
      notify('info', 'Signed out.');
    } catch {
      notify('error', 'Failed to sign out.');
    }
  }

  const attemptCountsByQuiz = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of attempts) {
      map[a.quizId] = (map[a.quizId] ?? 0) + 1;
    }
    return map;
  }, [attempts]);

  const bestScoreByQuiz = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of attempts) {
      if (typeof map[a.quizId] !== 'number' || a.scorePercent > map[a.quizId]) {
        map[a.quizId] = a.scorePercent;
      }
    }
    return map;
  }, [attempts]);

  function handleNavigate(view: AppView) {
    const viewLabels: Record<AppView, string> = {
      studio: 'Studio (Generate CBT Tests)',
      projects: 'Subject Projects',
      library: 'Saved Tests Library',
      records: 'Records & Smart Retries',
      approvals: 'Approvals Admin Panel',
      settings: 'Settings',
      exam: 'Exam',
      results: 'Results',
    };

    if (view === 'approvals' && !isAdmin) {
      openPermissionModal(viewLabels[view]);
      return;
    }

    if (
      !isUpdateRequired &&
      !hasFullAccess &&
      (view === 'studio' ||
        view === 'projects' ||
        view === 'library' ||
        view === 'records')
    ) {
      openPermissionModal(viewLabels[view]);
      return;
    }

    setLobbyQuiz(null);
    setSharedProjectView(null);
    setLobbyError(null);
    setActiveDraft(null);
    clearSharedQuizParamFromUrl();
    clearSharedProjectParamFromUrl();
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleDraftReady(draft: GeneratedQuizDraft, from: 'studio' | 'projects') {
    setSharedProjectView(null);
    setDraftReturnView(from);
    setActiveDraft(draft);
    window.scrollTo({ top: 0 });
  }

  async function handleSaveAndShare(input: CreateQuizInput) {
    try {
      const created = await createQuiz(input);
      setQuizzes((prev) => [created, ...prev]);
      setShareQuiz(created);
      notify('success', 'CBT test saved! Your shareable link is ready.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save quiz.';
      notify('error', msg);
      throw err;
    }
  }

  function startSession(
    quiz: QuizFull,
    participantName: string,
    retryMode: RetryMode,
    overrideQuestions?: McqQuestion[]
  ) {
    const priorForQuiz = attempts.filter((a) => a.quizId === quiz.id);
    const isRetry = priorForQuiz.length > 0 || retryMode === 'incorrect_only';
    const baseQuestions =
      overrideQuestions && overrideQuestions.length > 0 ? overrideQuestions : quiz.questions;

    const prepared = prepareExamQuestions(
      baseQuestions,
      quiz.shuffleQuestions,
      quiz.shuffleOptions
    );

    const proportionalMinutes =
      overrideQuestions && overrideQuestions.length < quiz.questions.length
        ? Math.max(
            2,
            Math.ceil(
              (quiz.durationMinutes * overrideQuestions.length) / Math.max(1, quiz.questions.length)
            )
          )
        : quiz.durationMinutes;

    setLobbyQuiz(null);
    setLobbyError(null);
    setActiveDraft(null);
    setLatestResult(null);
    setActiveSession({
      quiz,
      questions: prepared,
      isRetry,
      retryMode,
      attemptNumber: priorForQuiz.length + 1,
      participantName: participantName.trim() || user?.displayName || 'Student',
      durationSeconds: proportionalMinutes * 60,
      startedAtMs: Date.now(),
    });
    setCurrentView('exam');
    window.scrollTo({ top: 0 });
  }

  function handleLaunchDraft(draft: {
    title: string;
    subject: string;
    description: string;
    durationMinutes: number;
    marksPerQuestion: number;
    marksPerMulti: number;
    negativeMarking: number;
    multiPartialCredit: boolean;
    passingPercent: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    difficulty: DifficultyLevel;
    sourceType: 'pdf' | 'text' | 'mixed';
    sourceFileName: string;
    projectId?: string;
    projectName?: string;
    paperPatternSummary?: string;
    questions: McqQuestion[];
  }) {
    const draftId = generateSafeId('draft');
    const previewQuiz: QuizFull = {
      id: draftId,
      ownerId: user?.uid ?? 'guest',
      creatorDisplayName: user?.displayName ?? 'Educator',
      title: draft.title,
      subject: draft.subject,
      description: draft.description,
      sourceType: draft.sourceType,
      sourceFileName: draft.sourceFileName,
      durationMinutes: draft.durationMinutes,
      questionCount: draft.questions.length,
      difficulty: draft.difficulty,
      negativeMarking: draft.negativeMarking,
      marksPerQuestion: draft.marksPerQuestion,
      marksPerMulti: draft.marksPerMulti,
      multiPartialCredit: draft.multiPartialCredit,
      passingPercent: draft.passingPercent,
      shuffleQuestions: draft.shuffleQuestions,
      shuffleOptions: draft.shuffleOptions,
      isShared: false,
      projectId: draft.projectId,
      projectName: draft.projectName,
      paperPatternSummary: draft.paperPatternSummary,
      createdAt: new Date(),
      updatedAt: new Date(),
      questions: draft.questions,
    };
    startSession(previewQuiz, user?.displayName || 'Student', 'full');
  }

  async function handleOpenQuizLobby(quizId: string) {
    setLobbyLoading(true);
    setLobbyError(null);
    try {
      const full = await fetchQuizFull(quizId);
      if (!full || full.questions.length === 0) {
        notify('error', 'This quiz has no questions or could not be loaded.');
        return;
      }
      setLobbyQuiz(full);
    } catch {
      notify('error', 'Could not open this quiz. Please try again.');
    } finally {
      setLobbyLoading(false);
    }
  }

  async function handleJoinQuiz(quizId: string): Promise<string | null> {
    setJoinLoading(true);
    try {
      const full = await fetchQuizFull(quizId);
      if (!full || full.questions.length === 0) {
        return 'This test could not be found or is set to private. Ask the creator to enable Public Sharing.';
      }
      setJoinModalOpen(false);
      setLobbyError(null);
      setSharedProjectView(null);
      setActiveDraft(null);
      setLobbyQuiz(full);
      window.scrollTo({ top: 0 });
      return null;
    } catch {
      return 'Unable to open this test. Double-check the link or code and make sure sharing is enabled.';
    } finally {
      setJoinLoading(false);
    }
  }

  async function handleJoinProject(projectId: string): Promise<string | null> {
    setJoinLoading(true);
    try {
      const prj = await fetchProject(projectId);
      if (!prj) {
        return 'This project could not be found or is set to private. Ask the owner to enable Public Sharing.';
      }
      const mats = await listSharedProjectMaterials(projectId);
      setJoinModalOpen(false);
      setLobbyError(null);
      setLobbyQuiz(null);
      setActiveDraft(null);
      setSharedProjectView({ project: prj, materials: mats });
      window.scrollTo({ top: 0 });
      return null;
    } catch {
      return 'Unable to open this project. Double-check the link or code and make sure sharing is enabled.';
    } finally {
      setJoinLoading(false);
    }
  }

  async function handleSubmitExam(answers: AttemptAnswer[], timeTakenSeconds: number) {
    if (!activeSession) return;
    setSubmittingExam(true);

    try {
      const { quiz, questions } = activeSession;
      const marksSingle = quiz.marksPerQuestion ?? 1;
      const marksMulti = quiz.marksPerMulti ?? marksSingle * 2;

      let correctCount = 0;
      let incorrectCount = 0;
      let unansweredCount = 0;
      let rawMarksSum = 0;
      let maxMarks = 0;

      for (let i = 0; i < answers.length; i++) {
        const a = answers[i];
        const q = questions[i];
        const qMax = q && isMultiSelectQuestion(q) ? marksMulti : marksSingle;
        maxMarks += qMax;
        rawMarksSum += a.scoreEarned ?? 0;

        const hasSelection =
          (Array.isArray(a.selectedIndices) && a.selectedIndices.length > 0) ||
          a.selectedIndex >= 0;

        if (!hasSelection) unansweredCount++;
        else if (a.isCorrect) correctCount++;
        else incorrectCount++;
      }

      const marksObtained = Math.max(0, Number(rawMarksSum.toFixed(2)));
      const scorePercent =
        maxMarks > 0 ? Number(((marksObtained / maxMarks) * 100).toFixed(1)) : 0;
      const passed = scorePercent >= quiz.passingPercent;

      const priorForQuiz = attempts.filter((a) => a.quizId === quiz.id);
      const previousScorePercent =
        priorForQuiz.length > 0 ? priorForQuiz[0].scorePercent : null;

      let savedRecord: AttemptRecord;
      if (quiz.id.startsWith('draft_')) {
        savedRecord = {
          id: generateSafeId('at'),
          ownerId: user?.uid ?? 'guest',
          quizId: quiz.id,
          quizTitle: quiz.title,
          quizSubject: quiz.subject,
          participantName: activeSession.participantName,
          attemptNumber: activeSession.attemptNumber,
          isRetry: activeSession.isRetry,
          retryMode: activeSession.retryMode,
          correctCount,
          incorrectCount,
          unansweredCount,
          totalQuestions: questions.length,
          scorePercent,
          marksObtained,
          maxMarks,
          passingPercent: quiz.passingPercent,
          passed,
          timeTakenSeconds,
          durationMinutes: Math.max(1, Math.round(activeSession.durationSeconds / 60)),
          answers,
          status: 'completed',
          createdAt: new Date(),
        };
      } else {
        savedRecord = await saveAttemptRecord({
          quizId: quiz.id,
          quizTitle: quiz.title,
          quizSubject: quiz.subject,
          participantName: activeSession.participantName,
          attemptNumber: activeSession.attemptNumber,
          isRetry: activeSession.isRetry,
          retryMode: activeSession.retryMode,
          correctCount,
          incorrectCount,
          unansweredCount,
          totalQuestions: questions.length,
          scorePercent,
          marksObtained,
          maxMarks,
          passingPercent: quiz.passingPercent,
          passed,
          timeTakenSeconds,
          durationMinutes: Math.max(1, Math.round(activeSession.durationSeconds / 60)),
          answers,
        });
        setAttempts((prev) => [savedRecord, ...prev]);
      }

      setLatestResult({
        attempt: savedRecord,
        quiz,
        questions,
        previousScorePercent,
      });
      setActiveSession(null);
      setCurrentView('results');
      window.scrollTo({ top: 0 });
    } catch {
      notify('error', 'Failed to save your attempt record. Please try again.');
    } finally {
      setSubmittingExam(false);
    }
  }

  async function handleRetryFromRecords(
    quizId: string,
    mode: RetryMode,
    attempt: AttemptRecord
  ) {
    try {
      const full = await fetchQuizFull(quizId);
      if (!full || full.questions.length === 0) {
        notify('error', 'This quiz is no longer available to retry.');
        return;
      }

      if (mode === 'incorrect_only') {
        const missedIds = new Set(
          attempt.answers.filter((a) => !a.isCorrect).map((a) => a.questionId)
        );
        const subset = full.questions.filter((q) => missedIds.has(q.id));
        if (subset.length === 0) {
          startSession(full, attempt.participantName, 'full');
          return;
        }
        startSession(full, attempt.participantName, 'incorrect_only', subset);
      } else {
        startSession(full, attempt.participantName, 'full');
      }
    } catch {
      notify('error', 'Could not load quiz questions for retry.');
    }
  }

  async function handleToggleShare(quizId: string, isShared: boolean) {
    try {
      await updateQuizSharing(quizId, isShared);
      setQuizzes((prev) =>
        prev.map((q) => (q.id === quizId ? { ...q, isShared, updatedAt: new Date() } : q))
      );
      setShareQuiz((prev) => (prev && prev.id === quizId ? { ...prev, isShared } : prev));
      notify(
        'success',
        isShared ? 'Public sharing enabled for this link.' : 'Test set to private.'
      );
    } catch {
      notify('error', 'Could not update sharing settings.');
    }
  }

  async function handleToggleProjectShare(projectId: string, isShared: boolean) {
    try {
      await updateProjectSharing(projectId, isShared);
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, isShared, updatedAt: new Date() } : p))
      );
      setShareProject((prev) =>
        prev && prev.id === projectId ? { ...prev, isShared } : prev
      );
      setSharedProjectView((prev) =>
        prev && prev.project.id === projectId
          ? { ...prev, project: { ...prev.project, isShared } }
          : prev
      );
      notify(
        'success',
        isShared ? 'Public project sharing enabled.' : 'Project set to private.'
      );
    } catch {
      notify('error', 'Could not update project sharing settings.');
    }
  }

  async function handleCloneSharedProject() {
    if (!sharedProjectView) return;
    if (!user) {
      handleSignIn();
      return;
    }
    setSharedProjectCloning(true);
    try {
      const cloned = await cloneSharedProjectToMyAccount(
        sharedProjectView.project,
        sharedProjectView.materials
      );
      setProjects((prev) => [cloned, ...prev]);
      setSharedProjectView(null);
      clearSharedProjectParamFromUrl();
      setCurrentView('projects');
      notify('success', `Saved a copy of "${cloned.name}" to your Projects.`);
      window.scrollTo({ top: 0 });
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Could not save a copy of this project.'
      );
    } finally {
      setSharedProjectCloning(false);
    }
  }

  async function handleDeleteQuiz(quizId: string) {
    try {
      await deleteQuiz(quizId);
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      notify('info', 'CBT test removed from your library.');
    } catch {
      notify('error', 'Could not delete quiz.');
    }
  }

  async function handleDeleteAttempt(attemptId: string) {
    try {
      await deleteAttempt(attemptId);
      setAttempts((prev) => prev.filter((a) => a.id !== attemptId));
      notify('info', 'Attempt record deleted.');
    } catch {
      notify('error', 'Could not delete attempt record.');
    }
  }

  const isActiveExam =
    currentView === 'exam' &&
    Boolean(activeSession) &&
    !lobbyQuiz &&
    !sharedProjectView &&
    !activeDraft;

  return (
    <div
      className={`min-h-screen min-h-[100dvh] bg-[#F6F8FB] flex flex-col ${
        isActiveExam ? '' : 'lg:pl-60'
      }`}
    >
      {!isActiveExam && (
        <SideMenu
          open={sideMenuOpen}
          onClose={() => setSideMenuOpen(false)}
          currentView={currentView}
          onNavigate={handleNavigate}
          onOpenJoin={() => setJoinModalOpen(true)}
          onOpenPermission={openPermissionModal}
          hasFullAccess={hasFullAccess}
          isAdmin={isAdmin}
          user={user}
          authLoading={!authReady}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          counts={{
            projects: projects.length,
            quizzes: quizzes.length,
            attempts: attempts.length,
          }}
          theme={theme}
          onChangeTheme={setTheme}
          soundPlaying={soundPlaying}
          soundLabel={soundLabel}
          onOpenFocusSounds={() => setFocusSoundModalOpen(true)}
        />
      )}

      {!isActiveExam && (
        <Header
          onNavigate={handleNavigate}
          onOpenJoin={() => setJoinModalOpen(true)}
          onOpenMenu={() => setSideMenuOpen(true)}
          user={user}
          authLoading={!authReady}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          theme={theme}
          onCycleTheme={handleCycleTheme}
          soundPlaying={soundPlaying}
          onOpenFocusSounds={() => setFocusSoundModalOpen(true)}
          unreadNotifications={notifications.filter((n) => !n.read).length}
          onOpenNotifications={() => setNotifDrawerOpen(true)}
        />
      )}

      {!isActiveExam && isUpdateRequired && (
        <UpdateRequiredBanner
          release={releaseConfig}
          onOpenNotifications={() => setNotifDrawerOpen(true)}
        />
      )}

      <main className={`flex-1 ${isActiveExam ? '' : 'pb-24 lg:pb-8'}`}>
        {lobbyLoading ? (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-24 text-center space-y-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8] mx-auto" />
            <p className="text-sm text-slate-600">Loading CBT test...</p>
          </div>
        ) : lobbyError ? (
          <div className="max-w-md mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-6 sm:p-8 text-center space-y-4">
              <div className="w-11 h-11 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
                <AlertCircle className="w-5 h-5" />
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Shared Item Unavailable
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">{lobbyError}</p>
              <button
                onClick={() => {
                  setLobbyError(null);
                  clearSharedQuizParamFromUrl();
                  clearSharedProjectParamFromUrl();
                  if (hasFullAccess) handleNavigate('studio');
                }}
                className="min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
              >
                {hasFullAccess ? 'Go to Studio' : 'Back to Join Screen'}
              </button>
            </div>
          </div>
        ) : lobbyQuiz ? (
          <QuizLobby
            quiz={lobbyQuiz}
            defaultName={user?.displayName || 'Student'}
            previousAttempts={attempts.filter((a) => a.quizId === lobbyQuiz.id)}
            onStartFull={(name) => startSession(lobbyQuiz, name, 'full')}
            onStartRetryMissed={(name, missedIds) => {
              const subset = lobbyQuiz.questions.filter((q) => missedIds.includes(q.id));
              startSession(lobbyQuiz, name, 'incorrect_only', subset);
            }}
            onOpenShare={lobbyQuiz.isShared ? () => setShareQuiz(lobbyQuiz) : undefined}
            onBack={() => {
              setLobbyQuiz(null);
              setLobbyError(null);
              clearSharedQuizParamFromUrl();
              if (hasFullAccess) handleNavigate(user ? 'library' : 'studio');
            }}
          />
        ) : sharedProjectView ? (
          <SharedProjectView
            project={sharedProjectView.project}
            materials={sharedProjectView.materials}
            isSignedIn={Boolean(user)}
            isOwner={Boolean(user && user.uid === sharedProjectView.project.ownerId)}
            cloning={sharedProjectCloning}
            onBack={() => {
              setSharedProjectView(null);
              clearSharedProjectParamFromUrl();
              if (hasFullAccess) handleNavigate(user ? 'projects' : 'studio');
            }}
            onOpenInMyProjects={() => handleNavigate('projects')}
            onCloneProject={() => {
              if (isUpdateRequired) {
                notify('info', `Please update to v${releaseConfig.versionName} to save copies.`);
                return;
              }
              if (!hasFullAccess) {
                openPermissionModal('Save Copy to My Projects');
                return;
              }
              handleCloneSharedProject();
            }}
            onSignIn={handleSignIn}
            onDraftReady={(draft) => {
              if (isUpdateRequired) {
                notify('info', `Please update to v${releaseConfig.versionName} to generate tests.`);
                return;
              }
              if (!hasFullAccess) {
                openPermissionModal('Generate CBT Test from Project');
                return;
              }
              handleDraftReady(draft, 'projects');
            }}
            onOpenShareModal={() => setShareProject(sharedProjectView.project)}
            onNotify={notify}
          />
        ) : activeDraft ? (
          <DraftEditorView
            initialDraft={activeDraft}
            isSignedIn={Boolean(user)}
            onRequestSignIn={handleSignIn}
            onBack={() => {
              setActiveDraft(null);
              setCurrentView(draftReturnView);
            }}
            onSaveAndShare={handleSaveAndShare}
            onLaunchDraft={handleLaunchDraft}
            onNotify={notify}
          />
        ) : currentView === 'exam' && activeSession ? (
          <ExamView
            session={activeSession}
            submitting={submittingExam}
            onSubmitExam={handleSubmitExam}
            onExitExam={() => {
              setActiveSession(null);
              setCurrentView(user ? 'library' : 'studio');
            }}
            soundPlaying={soundPlaying}
            onOpenFocusSounds={() => setFocusSoundModalOpen(true)}
          />
        ) : currentView === 'results' && latestResult ? (
          <ResultsView
            attempt={latestResult.attempt}
            quiz={latestResult.quiz}
            questions={latestResult.questions}
            previousScorePercent={latestResult.previousScorePercent}
            canShare={!latestResult.quiz.id.startsWith('draft_')}
            onRetryFull={() =>
              startSession(
                latestResult.quiz,
                latestResult.attempt.participantName,
                'full'
              )
            }
            onRetryMissed={() => {
              const missedIds = new Set(
                latestResult.attempt.answers
                  .filter((a) => !a.isCorrect)
                  .map((a) => a.questionId)
              );
              const subset = latestResult.questions.filter((q) => missedIds.has(q.id));
              startSession(
                latestResult.quiz,
                latestResult.attempt.participantName,
                'incorrect_only',
                subset
              );
            }}
            onShare={() => setShareQuiz(latestResult.quiz)}
            onViewRecords={() => handleNavigate('records')}
          />
        ) : currentView === 'settings' ? (
          <SettingsView
            theme={theme}
            onChangeTheme={setTheme}
            devicePermission={devicePermission}
            notificationsEnabled={notificationsEnabled}
            onToggleNotificationsEnabled={(enabled) => {
              setNotificationsEnabled(enabled);
              saveNotificationsEnabled(enabled);
              notify('info', enabled ? 'Notifications turned on.' : 'Notifications paused.');
            }}
            onRequestNotificationPermission={async () => {
              const res = await requestDeviceNotificationPermission();
              setDevicePermission(res);
              setNotifPromptOpen(false);
              if (res === 'granted') {
                setNotificationsEnabled(true);
                notify('success', 'Mobile notifications enabled!');
              } else if (res === 'denied') {
                notify('info', 'Notifications are blocked in your browser settings.');
              }
            }}
            onSendTestNotification={async () => {
              const ok = await showDeviceNotification(
                'TestForge by Hf',
                'Notifications are working! You will be alerted about approvals and admin notes.',
                'testforge_test'
              );
              notify(
                ok ? 'success' : 'info',
                ok
                  ? 'Test notification sent!'
                  : 'Could not display a device alert. Check browser notification settings.'
              );
            }}
            soundPlaying={soundPlaying}
            soundId={soundId}
            soundVolume={soundVolume}
            onToggleSound={handleToggleSound}
            onSelectSound={handleSelectSound}
            onChangeVolume={handleChangeVolume}
            user={user}
            hasFullAccess={hasFullAccess}
            isAdmin={isAdmin}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onRequestPermission={openPermissionModal}
            onOpenApprovals={() => handleNavigate('approvals')}
            adminNotes={adminNotes}
            releaseConfig={releaseConfig}
          />
        ) : approvalChecking ? (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-24 text-center space-y-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8] mx-auto" />
            <p className="text-sm text-slate-600">Checking your access...</p>
          </div>
        ) : isUpdateRequired ? (
          <UpdateRequiredView
            release={releaseConfig}
            featureName={
              currentView === 'studio'
                ? 'Studio'
                : currentView === 'projects'
                  ? 'Subject Projects'
                  : currentView === 'library'
                    ? 'Saved Tests Library'
                    : currentView === 'records'
                      ? 'Records'
                      : undefined
            }
            onOpenJoin={() => setJoinModalOpen(true)}
            onOpenNotifications={() => setNotifDrawerOpen(true)}
          />
        ) : !hasFullAccess ? (
          <GuestWelcomeView
            loadingJoin={joinLoading}
            isSignedIn={Boolean(user)}
            userEmail={user?.email ?? null}
            onJoinQuiz={handleJoinQuiz}
            onJoinProject={handleJoinProject}
            onRequestPermission={openPermissionModal}
            onSignIn={handleSignIn}
          />
        ) : currentView === 'approvals' && isAdmin ? (
          <ApprovalsView
            config={accessConfig}
            releaseConfig={releaseConfig}
            onReleaseConfigChange={setReleaseConfig}
            prefillApproval={pendingApproval}
            onClearPrefill={() => {
              setPendingApproval(null);
              handledApprovalAdminRef.current = null;
              clearApproveParamsFromUrl();
            }}
            onConfigChange={setAccessConfig}
            adminNotes={adminNotes}
            onNotify={notify}
          />
        ) : currentView === 'projects' ? (
          <ProjectsView
            isSignedIn={Boolean(user)}
            userUid={user?.uid ?? null}
            projects={projects}
            projectsLoading={projectsLoading}
            quizzes={quizzes}
            attemptCountsByQuiz={attemptCountsByQuiz}
            onSignIn={handleSignIn}
            onProjectsChange={setProjects}
            onDraftReady={(draft) => handleDraftReady(draft, 'projects')}
            onStartQuiz={handleOpenQuizLobby}
            onOpenShare={(quiz) => setShareQuiz(quiz)}
            onOpenShareProject={(project) => setShareProject(project)}
            onDeleteQuiz={handleDeleteQuiz}
            onNotify={notify}
          />
        ) : currentView === 'library' ? (
          <LibraryView
            isSignedIn={Boolean(user)}
            loading={quizzesLoading}
            quizzes={quizzes}
            attemptCountsByQuiz={attemptCountsByQuiz}
            bestScoreByQuiz={bestScoreByQuiz}
            onSignIn={handleSignIn}
            onGoToStudio={() => handleNavigate('studio')}
            onStartQuiz={handleOpenQuizLobby}
            onOpenShare={(quiz) => setShareQuiz(quiz)}
            onDeleteQuiz={handleDeleteQuiz}
          />
        ) : currentView === 'records' ? (
          <RecordsView
            isSignedIn={Boolean(user)}
            loading={attemptsLoading}
            attempts={attempts}
            onSignIn={handleSignIn}
            onRetryQuiz={handleRetryFromRecords}
            onDeleteAttempt={handleDeleteAttempt}
            onGoToStudio={() => handleNavigate('studio')}
          />
        ) : (
          <StudioView
            onDraftReady={(draft) => handleDraftReady(draft, 'studio')}
            onGoToProjects={() => handleNavigate('projects')}
            onOpenJoin={() => setJoinModalOpen(true)}
            onNotify={notify}
          />
        )}
      </main>

      {!isActiveExam && (
        <footer className="hidden lg:block border-t border-slate-200 bg-white mt-auto">
          <div className="max-w-7xl mx-auto px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span className="font-display font-semibold text-slate-800">TestForge by Hf</span>
            <span>Timed CBT Quiz Studio · Subject Projects · Multi-Select &amp; Records</span>
          </div>
        </footer>
      )}

      {!isActiveExam && (
        <BottomNav
          currentView={currentView}
          locked={!hasFullAccess}
          onNavigate={handleNavigate}
        />
      )}

      <JoinTestModal
        open={joinModalOpen}
        loading={joinLoading}
        onClose={() => setJoinModalOpen(false)}
        onJoinQuiz={handleJoinQuiz}
        onJoinProject={handleJoinProject}
      />

      <ShareModal
        quiz={shareQuiz}
        onClose={() => setShareQuiz(null)}
        onToggleShare={handleToggleShare}
        onOpenPreview={(quizId) => handleOpenQuizLobby(quizId)}
        onNotify={notify}
      />

      <ShareProjectModal
        project={shareProject}
        onClose={() => setShareProject(null)}
        onToggleShare={handleToggleProjectShare}
        onNotify={notify}
      />

      <FocusSoundModal
        open={focusSoundModalOpen}
        onClose={() => setFocusSoundModalOpen(false)}
        playing={soundPlaying}
        soundId={soundId}
        volume={soundVolume}
        onTogglePlay={handleToggleSound}
        onSelectSound={handleSelectSound}
        onChangeVolume={handleChangeVolume}
      />

      <AccessPermissionModal
        open={permissionModalOpen}
        onClose={() => setPermissionModalOpen(false)}
        config={accessConfig}
        featureLabel={permissionFeatureLabel}
        isSignedIn={Boolean(user)}
        userEmail={user?.email ?? null}
        userDisplayName={user?.displayName ?? null}
        onSignIn={handleSignIn}
        onOpenJoin={() => setJoinModalOpen(true)}
        onNotify={notify}
      />

      <NotificationsDrawer
        open={notifDrawerOpen}
        onClose={() => setNotifDrawerOpen(false)}
        items={notifications}
        devicePermission={devicePermission}
        notificationsEnabled={notificationsEnabled}
        onEnableNotifications={async () => {
          const res = await requestDeviceNotificationPermission();
          setDevicePermission(res);
          setNotifPromptOpen(false);
          if (res === 'granted') {
            setNotificationsEnabled(true);
            notify('success', 'Mobile notifications enabled!');
          } else if (res === 'denied') {
            notify('info', 'Notifications are blocked in your browser settings.');
          }
        }}
        onMarkAllRead={() => {
          setNotifications((prev) => {
            const next = prev.map((n) => ({ ...n, read: true }));
            saveNotificationInbox(next);
            return next;
          });
        }}
        onClearAll={() => {
          setNotifications([]);
          saveNotificationInbox([]);
        }}
        onOpenSettings={() => handleNavigate('settings')}
      />

      {!isActiveExam && (
        <NotificationPromptBanner
          open={notifPromptOpen}
          onAllow={async () => {
            setNotifPromptOpen(false);
            const res = await requestDeviceNotificationPermission();
            setDevicePermission(res);
            if (res === 'granted') {
              setNotificationsEnabled(true);
              notify('success', 'Notifications enabled! You will be alerted about updates.');
            } else if (res === 'denied') {
              notify('info', 'Notifications are blocked in browser settings.');
            }
          }}
          onDismiss={() => {
            markNotificationPromptSeen();
            setNotifPromptOpen(false);
          }}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TestForgeApp />
    </ErrorBoundary>
  );
}
