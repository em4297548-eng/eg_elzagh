import { useCallback, useEffect, useState } from "react";
import { Globe, LogOut, ShieldCheck, UserCheck } from "lucide-react";
import { AIImageStudioView, type ImageAspectRatio } from "./components/AIImageStudioView";
import { AdminDashboard } from "./components/AdminDashboard";
import { AuthPanel } from "./components/AuthPanel";
import { CopyrightModal } from "./components/CopyrightModal";
import { CreationStudioView } from "./components/CreationStudioView";
import { ExportAndPublishModal } from "./components/ExportAndPublishModal";
import { PlansSection } from "./components/PlansSection";
import { SavedProjectsView } from "./components/SavedProjectsView";
import { VideoEditorWorkspace } from "./components/VideoEditorWorkspace";
import { UI_COPY, UI_LANGUAGES, type UiLang } from "./data/i18n";
import {
  deleteProjectFromDb,
  listProjectsFromDb,
  saveProjectToDb,
} from "./engine/projectStorage";
import type {
  AccountProfile,
  PlanDefinition,
  ReceivingChannel,
} from "./types/studio";
import type { VideoProject } from "./types/video";

type StudioRoute = "create" | "images" | "editor" | "library" | "plans" | "admin";

interface StudioConfigState {
  studioName: string;
  announcementText: string;
  allowGuestCreation: boolean;
  defaultUiLang: UiLang;
  plans: PlanDefinition[];
  receivingChannels: ReceivingChannel[];
  stripeEnabled: boolean;
}

export default function App() {
  const [route, setRoute] = useState<StudioRoute>("create");
  const [uiLang, setUiLang] = useState<UiLang>("ar");
  const [langInitialized, setLangInitialized] = useState<boolean>(false);

  const [studioConfig, setStudioConfig] = useState<StudioConfigState>({
    studioName: "مَشْهَد استوديو",
    announcementText: "",
    allowGuestCreation: true,
    defaultUiLang: "ar",
    plans: [],
    receivingChannels: [],
    stripeEnabled: false,
  });

  // Security: Bearer auth token kept strictly in React memory (never persisted to localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [authModalMode, setAuthModalMode] = useState<
    "login" | "register" | null
  >(null);
  const [showCopyrightModal, setShowCopyrightModal] = useState<boolean>(false);

  const [pendingStripeSessionId, setPendingStripeSessionId] = useState<
    string | null
  >(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get("stripe_session_id");
    } catch {
      return null;
    }
  });
  const [stripeFeedback, setStripeFeedback] = useState<string | null>(null);
  const [stripeError, setStripeError] = useState<string | null>(null);

  const [activeProject, setActiveProject] = useState<VideoProject | null>(null);
  const [savedProjects, setSavedProjects] = useState<VideoProject[]>([]);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);

  const copy = UI_COPY[uiLang] || UI_COPY.ar;
  const langMeta =
    UI_LANGUAGES.find((l) => l.id === uiLang) || UI_LANGUAGES[0];

  // Sync document direction & language dynamically
  useEffect(() => {
    document.documentElement.lang = langMeta.id;
    document.documentElement.dir = langMeta.dir;
  }, [langMeta]);

  const loadStudioConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/studio/config");
      if (!res.ok) return;
      const data = await res.json();
      setStudioConfig({
        studioName: data.studioName || "مَشْهَد استوديو",
        announcementText: data.announcementText || "",
        allowGuestCreation: data.allowGuestCreation !== false,
        defaultUiLang: data.defaultUiLang || "ar",
        plans: Array.isArray(data.plans) ? data.plans : [],
        receivingChannels: Array.isArray(data.receivingChannels)
          ? data.receivingChannels
          : [],
        stripeEnabled: Boolean(data.stripeEnabled),
      });
      if (
        !langInitialized &&
        data.defaultUiLang &&
        UI_LANGUAGES.some((l) => l.id === data.defaultUiLang)
      ) {
        setUiLang(data.defaultUiLang as UiLang);
        setLangInitialized(true);
      }
    } catch {
      // keep fallback config
    }
  }, [langInitialized]);

  const refreshLibrary = useCallback(async () => {
    try {
      const items = await listProjectsFromDb();
      setSavedProjects(items);
    } catch {
      // ignore IndexedDB errors in restricted contexts
    }
  }, []);

  useEffect(() => {
    loadStudioConfig();
    refreshLibrary();
  }, [loadStudioConfig, refreshLibrary]);

  // Verify pending Stripe Checkout session once authenticated
  useEffect(() => {
    if (!pendingStripeSessionId) return;
    if (!token) {
      setRoute("plans");
      setAuthModalMode("login");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/stripe/verify-session", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ sessionId: pendingStripeSessionId }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setStripeError(data.error || "تعذّر تأكيد عملية الدفع.");
        } else {
          if (data.account) setAccount(data.account);
          setStripeFeedback("تم تفعيل اشتراكك بنجاح وتحديث رصيد الباقة.");
          setRoute("plans");
        }
      } catch {
        if (!cancelled) {
          setStripeError("تعذّر الاتصال للتحقق من حالة الدفع.");
        }
      } finally {
        if (!cancelled) {
          setPendingStripeSessionId(null);
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete("stripe_session_id");
            window.history.replaceState({}, "", url.toString());
          } catch {
            // ignore
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pendingStripeSessionId, token]);

  const handleProjectCreated = async (project: VideoProject) => {
    setActiveProject(project);
    setRoute("editor");
    try {
      await saveProjectToDb(project);
      await refreshLibrary();
    } catch {
      // non-fatal
    }
  };

  const handleSaveCurrent = async () => {
    if (!activeProject) return;
    await saveProjectToDb(activeProject);
    await refreshLibrary();
  };

  const handleDeleteProject = async (id: string) => {
    await deleteProjectFromDb(id);
    if (activeProject?.id === id) {
      setActiveProject(null);
      if (route === "editor") setRoute("create");
    }
    await refreshLibrary();
  };

  const handleSignOut = () => {
    setToken(null);
    setAccount(null);
    if (route === "admin") {
      setRoute("create");
    }
  };

  const handleInsertImageToVideo = async (
    imageDataUrl: string,
    promptTitle: string,
    aspectRatio: ImageAspectRatio
  ) => {
    const targetPlatform =
      aspectRatio === "9:16"
        ? "reels_9_16"
        : aspectRatio === "1:1"
          ? "square_1_1"
          : "youtube_16_9";

    if (activeProject) {
      const nextIndex = activeProject.scenes.length;
      const newScene = {
        id: `scene-${Date.now()}`,
        index: nextIndex,
        title: promptTitle || `Scene ${nextIndex + 1}`,
        chapterLabel: uiLang === "ar" ? "مشهد سينمائي" : "Cinema Scene",
        narration: promptTitle,
        overlayHeadline: promptTitle.slice(0, 36),
        kineticKeywords: [],
        durationSec: 6,
        atmosphere: "cosmos" as const,
        particleEffect: "stardust" as const,
        cameraMotion: "zoom-in" as const,
        transition: "crossfade" as const,
        motif: "sun-orb" as const,
        visualSubject: "abstract" as const,
        visualCue: promptTitle,
        palette: {
          bgTop: "#0B1020",
          bgBottom: "#1E293B",
          accent: "#F59E0B",
          glow: "#38BDF8",
        },
        mediaDataUrl: imageDataUrl,
        mediaKind: "image" as const,
        mediaName: "AI Cinema Image",
      };
      const updated: VideoProject = {
        ...activeProject,
        scenes: [...activeProject.scenes, newScene],
        updatedAt: new Date().toISOString(),
      };
      setActiveProject(updated);
      setRoute("editor");
      try {
        await saveProjectToDb(updated);
        await refreshLibrary();
      } catch {
        // non-fatal
      }
      return;
    }

    const freshProject: VideoProject = {
      id: `proj-${Date.now()}`,
      sourceMode: "story",
      platform: targetPlatform,
      stylePreset: "cinematic_documentary",
      projectTitle: promptTitle || "AI Cinema Project",
      hookLine: promptTitle,
      youtubeTitle: promptTitle,
      youtubeDescription: promptTitle,
      hashtags: ["#MashhadStudio", "#AICinema"],
      musicMood: "cinematic-epic",
      captionStyle: targetPlatform === "youtube_16_9" ? "youtube-lower" : "tiktok-pop",
      colorGrade: "cinema-warm",
      captionAccentColor: "#F59E0B",
      captionFontScale: 1,
      showWaveformVisualizer: false,
      showSafeZones: targetPlatform === "reels_9_16",
      narrationVolume: 1,
      musicVolume: 0.45,
      languageId: "ar",
      dialectId: "ar-msa",
      voiceName: "Charon",
      toneId: "documentary",
      ttsModel: "gemini-3.8-flash-lite-tts",
      sourceStoryText: promptTitle,
      scenes: [
        {
          id: `scene-${Date.now()}-1`,
          index: 0,
          title: promptTitle || "Scene 1",
          chapterLabel: uiLang === "ar" ? "البداية" : "Opening",
          narration: promptTitle,
          overlayHeadline: promptTitle.slice(0, 36),
          kineticKeywords: [],
          durationSec: 6,
          atmosphere: "cosmos",
          particleEffect: "stardust",
          cameraMotion: "zoom-in",
          transition: "crossfade",
          motif: "sun-orb",
          visualSubject: "abstract",
          visualCue: promptTitle,
          palette: {
            bgTop: "#0B1020",
            bgBottom: "#1E293B",
            accent: "#F59E0B",
            glow: "#38BDF8",
          },
          mediaDataUrl: imageDataUrl,
          mediaKind: "image",
          mediaName: "AI Cinema Image",
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await handleProjectCreated(freshProject);
  };

  const navLinkClass = (active: boolean, disabled = false) =>
    `whitespace-nowrap shrink-0 transition-colors text-xs md:text-sm font-medium ${
      disabled
        ? "text-[#475569] cursor-not-allowed"
        : active
          ? "text-[#F59E0B] underline underline-offset-8 cursor-pointer"
          : "text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0D12] text-[#F1F5F9]">
      {/* Top Bar Contract: strictly 3 zones */}
      <header className="border-b border-[#262D40] bg-[#0B0D12]/95 backdrop-blur-xs sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 md:px-6 py-3 flex items-center justify-between gap-4">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => setRoute("create")}
            className="font-display text-base md:text-xl font-extrabold text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {studioConfig.studioName}
          </button>

          {/* Zone 2: Navigation */}
          <nav
            aria-label="Studio Navigation"
            className="hidden lg:flex items-center gap-6"
          >
            <button
              type="button"
              onClick={() => setRoute("create")}
              className={navLinkClass(route === "create")}
            >
              {copy.navCreate}
            </button>
            <button
              type="button"
              onClick={() => setRoute("images")}
              className={navLinkClass(route === "images")}
            >
              {copy.navImages}
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeProject) setRoute("editor");
              }}
              disabled={!activeProject}
              className={navLinkClass(route === "editor", !activeProject)}
            >
              {copy.navEditor}
            </button>
            <button
              type="button"
              onClick={() => {
                refreshLibrary();
                setRoute("library");
              }}
              className={navLinkClass(route === "library")}
            >
              {copy.navLibrary}
            </button>
            <button
              type="button"
              onClick={() => {
                loadStudioConfig();
                setRoute("plans");
              }}
              className={navLinkClass(route === "plans")}
            >
              {copy.navPlans}
            </button>
            {account?.role === "admin" && (
              <button
                type="button"
                onClick={() => setRoute("admin")}
                className={`inline-flex items-center gap-1.5 ${navLinkClass(
                  route === "admin"
                )}`}
              >
                <ShieldCheck className="w-4 h-4 text-[#F59E0B]" />
                <span>{copy.navAdmin}</span>
              </button>
            )}
          </nav>

          {/* Zone 3: Language + Account / Export Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-[#262D40] bg-[#131722] text-xs text-[#CBD5E1]">
              <Globe className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
              <select
                value={uiLang}
                aria-label="UI Language"
                onChange={(e) => {
                  setLangInitialized(true);
                  setUiLang(e.target.value as UiLang);
                }}
                className="bg-transparent text-xs font-medium text-[#F8FAFC] focus:outline-none cursor-pointer"
              >
                {UI_LANGUAGES.map((l) => (
                  <option
                    key={l.id}
                    value={l.id}
                    className="bg-[#0B0D12] text-[#F8FAFC]"
                  >
                    {l.nativeName}
                  </option>
                ))}
              </select>
            </label>

            {account ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setRoute(account.role === "admin" ? "admin" : "plans")
                  }
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#262D40] bg-[#131722] text-xs font-semibold text-[#F8FAFC] hover:border-[#F59E0B] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span>{account.displayName || account.username}</span>
                </button>
                {activeProject && (
                  <button
                    type="button"
                    onClick={() => setShowExportModal(true)}
                    className="px-3.5 py-1.5 min-h-[36px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {copy.exportBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  title={copy.logoutBtn}
                  className="p-2 min-h-[36px] min-w-[36px] rounded-lg border border-[#262D40] bg-[#131722] text-[#94A3B8] hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setAuthModalMode("login")}
                  className="px-3 py-1.5 min-h-[36px] rounded-lg border border-[#262D40] bg-[#131722] text-xs font-semibold text-[#F8FAFC] hover:border-[#3B4664] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copy.loginBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setAuthModalMode("register")}
                  className="px-3.5 py-1.5 min-h-[36px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copy.registerBtn}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile / Tablet Navigation Bar */}
        <div className="lg:hidden border-t border-[#1E2433] px-4 py-2 flex items-center gap-4 overflow-x-auto">
          <button
            type="button"
            onClick={() => setRoute("create")}
            className={navLinkClass(route === "create")}
          >
            {copy.navCreate}
          </button>
          <button
            type="button"
            onClick={() => setRoute("images")}
            className={navLinkClass(route === "images")}
          >
            {copy.navImages}
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeProject) setRoute("editor");
            }}
            disabled={!activeProject}
            className={navLinkClass(route === "editor", !activeProject)}
          >
            {copy.navEditor}
          </button>
          <button
            type="button"
            onClick={() => {
              refreshLibrary();
              setRoute("library");
            }}
            className={navLinkClass(route === "library")}
          >
            {copy.navLibrary}
          </button>
          <button
            type="button"
            onClick={() => {
              loadStudioConfig();
              setRoute("plans");
            }}
            className={navLinkClass(route === "plans")}
          >
            {copy.navPlans}
          </button>
          {account?.role === "admin" && (
            <button
              type="button"
              onClick={() => setRoute("admin")}
              className={navLinkClass(route === "admin")}
            >
              {copy.navAdmin}
            </button>
          )}
        </div>
      </header>

      {/* Owner Announcement Strip (when configured) */}
      {studioConfig.announcementText && (
        <div className="border-b border-[#262D40] bg-[#131722] px-4 py-2 text-center text-xs text-[#FCD34D]">
          {studioConfig.announcementText}
        </div>
      )}

      {/* Quiet Inline Account / Quota Bar */}
      {account && (
        <div className="border-b border-[#1E2433] bg-[#0B0D12] px-4 md:px-6 py-2">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-[#94A3B8]">
            <span>
              {account.role === "admin"
                ? `${copy.ownerBadge} — ${account.username}`
                : `${account.displayName || account.username} · ${account.plan}`}
            </span>
            {account.role === "admin" ? (
              <button
                type="button"
                onClick={() => setRoute("admin")}
                className="text-[#F59E0B] font-semibold hover:underline cursor-pointer"
              >
                {copy.navAdmin}
              </button>
            ) : (
              <span className="font-mono tabular-nums">
                {copy.videosQuota}: {account.clipsUsed} / {account.clipsLimit} ·{" "}
                {copy.charsQuota}: {account.charsUsed.toLocaleString()} /{" "}
                {account.charLimit.toLocaleString()}
              </span>
            )}
          </div>
        </div>
      )}

      <main className="flex-1">
        {route === "create" && (
          <CreationStudioView
            uiLang={uiLang}
            token={token}
            account={account}
            allowGuestCreation={studioConfig.allowGuestCreation}
            onRequireAuth={(mode) => setAuthModalMode(mode || "login")}
            onOpenPlans={() => {
              loadStudioConfig();
              setRoute("plans");
            }}
            onAccountUpdated={setAccount}
            onProjectCreated={handleProjectCreated}
          />
        )}

        {route === "images" && (
          <AIImageStudioView
            uiLang={uiLang}
            token={token}
            allowGuestCreation={studioConfig.allowGuestCreation}
            hasActiveProject={Boolean(activeProject)}
            onRequireAuth={(mode) => setAuthModalMode(mode || "login")}
            onInsertIntoVideo={handleInsertImageToVideo}
          />
        )}

        {route === "editor" && activeProject && (
          <VideoEditorWorkspace
            uiLang={uiLang}
            token={token}
            project={activeProject}
            onChangeProject={setActiveProject}
            onSaveProject={handleSaveCurrent}
            onOpenExport={() => setShowExportModal(true)}
            onBackToCreate={() => setRoute("create")}
            onAccountUpdated={setAccount}
            onRequireAuth={() => setAuthModalMode("login")}
          />
        )}

        {route === "library" && (
          <SavedProjectsView
            uiLang={uiLang}
            projects={savedProjects}
            onOpenProject={(proj) => {
              setActiveProject(proj);
              setRoute("editor");
            }}
            onDeleteProject={handleDeleteProject}
            onCreateNew={() => setRoute("create")}
          />
        )}

        {route === "plans" && (
          <PlansSection
            plans={studioConfig.plans}
            receivingChannels={studioConfig.receivingChannels}
            stripeEnabled={studioConfig.stripeEnabled}
            account={account}
            token={token}
            uiLang={uiLang}
            externalFeedback={stripeFeedback}
            externalError={stripeError}
            onRequireAuth={() => setAuthModalMode("register")}
            onAccountUpdated={setAccount}
          />
        )}

        {route === "admin" && account?.role === "admin" && token && (
          <div className="max-w-[1440px] mx-auto px-4 md:px-6 py-8">
            <AdminDashboard
              token={token}
              uiLang={uiLang}
              onConfigUpdated={loadStudioConfig}
              onOwnerTokenUpdated={(nextToken, nextAccount) => {
                setToken(nextToken);
                setAccount(nextAccount);
              }}
            />
          </div>
        )}
      </main>

      <footer className="border-t border-[#262D40] bg-[#0B0D12] mt-auto">
        <div className="max-w-[1440px] mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <span>
            {studioConfig.studioName} — {copy.footerLeft}
          </span>
          <div className="flex items-center gap-4">
            <span>{copy.footerRight}</span>
            <button
              type="button"
              onClick={() => setShowCopyrightModal(true)}
              className="text-[#94A3B8] hover:text-[#F59E0B] underline underline-offset-4 cursor-pointer"
            >
              ©
            </button>
          </div>
        </div>
      </footer>

      {showExportModal && activeProject && (
        <ExportAndPublishModal
          project={activeProject}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {authModalMode && (
        <AuthPanel
          isModal
          initialMode={authModalMode}
          uiLang={uiLang}
          onSuccess={(nextToken, nextAccount) => {
            setToken(nextToken);
            setAccount(nextAccount);
            setAuthModalMode(null);
            if (nextAccount.role === "admin") {
              setRoute("admin");
            }
          }}
          onClose={() => setAuthModalMode(null)}
          onOpenCopyright={() => setShowCopyrightModal(true)}
        />
      )}

      {showCopyrightModal && (
        <CopyrightModal
          uiLang={uiLang}
          studioName={studioConfig.studioName}
          onClose={() => setShowCopyrightModal(false)}
        />
      )}
    </div>
  );
}
