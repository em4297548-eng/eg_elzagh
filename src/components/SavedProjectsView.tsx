import { Film, FolderOpen, Plus, Trash2 } from "lucide-react";
import type { UiLang } from "../data/i18n";
import { PLATFORM_PRESETS } from "../data/studioPresets";
import { getTotalDuration } from "../engine/cinemaRenderer";
import type { VideoProject } from "../types/video";

interface SavedProjectsViewProps {
  uiLang: UiLang;
  projects: VideoProject[];
  onOpenProject: (project: VideoProject) => void;
  onDeleteProject: (id: string) => void;
  onCreateNew: () => void;
}

const LIB_COPY: Record<
  UiLang,
  {
    title: string;
    subtitle: string;
    newBtn: string;
    emptyTitle: string;
    emptySub: string;
    startFirst: string;
    storyMode: string;
    audioMode: string;
    scenesLabel: string;
    openBtn: string;
  }
> = {
  ar: {
    title: "مكتبة المشاريع المحفوظة",
    subtitle:
      "جميع مشاريعك محفوظة محلياً في متصفحك مع المسارات الصوتية والمشاهد لإعادة التعديل والتصدير في أي وقت.",
    newBtn: "مشروع فيديو جديد",
    emptyTitle: "لا توجد مشاريع محفوظة بعد",
    emptySub:
      "أنشئ أول فيديو من قصة مكتوبة أو تسجيل صوتي ليظهر هنا تلقائياً.",
    startFirst: "ابدأ مشروعك الأول",
    storyMode: "قصة مكتوبة",
    audioMode: "ملف صوتي",
    scenesLabel: "مشاهد",
    openBtn: "فتح في المونتاج",
  },
  en: {
    title: "Saved Projects Library",
    subtitle:
      "All your projects, audio tracks, and storyboards are saved locally in your browser for instant editing and export.",
    newBtn: "New Video Project",
    emptyTitle: "No Saved Projects Yet",
    emptySub:
      "Create your first video from a written story or voice recording to see it here.",
    startFirst: "Create First Project",
    storyMode: "Written Story",
    audioMode: "Audio Track",
    scenesLabel: "scenes",
    openBtn: "Open in Editor",
  },
  fr: {
    title: "Projets Enregistrés",
    subtitle:
      "Vos projets, pistes audio et scènes sont sauvegardés localement pour être modifiés et exportés à tout moment.",
    newBtn: "Nouveau Projet",
    emptyTitle: "Aucun projet enregistré",
    emptySub: "Créez votre première vidéo à partir d'une histoire ou d'un audio.",
    startFirst: "Créer mon premier projet",
    storyMode: "Histoire écrite",
    audioMode: "Audio",
    scenesLabel: "scènes",
    openBtn: "Ouvrir dans l'éditeur",
  },
  es: {
    title: "Biblioteca de Proyectos",
    subtitle:
      "Tus proyectos y pistas de audio se guardan localmente para editarlos y exportarlos cuando quieras.",
    newBtn: "Nuevo Proyecto",
    emptyTitle: "Sin proyectos guardados",
    emptySub: "Crea tu primer video desde una historia escrita o un audio.",
    startFirst: "Crear primer proyecto",
    storyMode: "Historia escrita",
    audioMode: "Audio",
    scenesLabel: "escenas",
    openBtn: "Abrir en editor",
  },
  tr: {
    title: "Kayıtlı Projeler",
    subtitle:
      "Tüm projeleriniz ve ses kanallarınız tarayıcınızda yerel olarak saklanır.",
    newBtn: "Yeni Video Projesi",
    emptyTitle: "Henüz Kayıtlı Proje Yok",
    emptySub: "İlk videonuzu hikayeden veya sesten oluşturun.",
    startFirst: "İlk Projeyi Başlat",
    storyMode: "Yazılı Hikaye",
    audioMode: "Ses Dosyası",
    scenesLabel: "sahne",
    openBtn: "Editörde Aç",
  },
};

export function SavedProjectsView({
  uiLang,
  projects,
  onOpenProject,
  onDeleteProject,
  onCreateNew,
}: SavedProjectsViewProps) {
  const t = LIB_COPY[uiLang] || LIB_COPY.ar;

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#262D40] pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F8FAFC]">
            {t.title}
          </h1>
          <p className="text-xs md:text-sm text-[#94A3B8]">{t.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.newBtn}</span>
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="bg-[#131722] border border-[#262D40] rounded-xl p-12 text-center space-y-4">
          <Film className="w-10 h-10 text-[#475569] mx-auto" />
          <div className="space-y-1">
            <p className="text-base font-semibold text-[#F8FAFC]">
              {t.emptyTitle}
            </p>
            <p className="text-xs text-[#94A3B8]">{t.emptySub}</p>
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg bg-[#F59E0B] text-[#0B0D12] text-xs font-bold hover:bg-[#D97706] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.startFirst}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {projects.map((proj) => {
            const preset =
              PLATFORM_PRESETS.find((p) => p.id === proj.platform) ||
              PLATFORM_PRESETS[0];
            const totalSec = getTotalDuration(proj.scenes);
            const firstPalette = proj.scenes[0]?.palette || {
              bgTop: "#0F172A",
              bgBottom: "#1E293B",
              accent: "#F59E0B",
              glow: "#38BDF8",
            };

            return (
              <div
                key={proj.id}
                className="bg-[#131722] border border-[#262D40] rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div
                  className="h-28 p-4 flex flex-col justify-between relative"
                  style={{
                    background: `linear-gradient(135deg, ${firstPalette.bgTop}, ${firstPalette.bgBottom})`,
                  }}
                >
                  <div className="flex items-center justify-between text-[11px] text-[#E2E8F0] font-mono tabular-nums">
                    <span>{preset.aspectLabel}</span>
                    <span>{totalSec.toFixed(1)}s</span>
                  </div>
                  <p className="font-display text-base font-bold text-white truncate">
                    {proj.projectTitle}
                  </p>
                </div>

                <div className="p-4 space-y-4">
                  <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                    <span>
                      {proj.sourceMode === "story" ? t.storyMode : t.audioMode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {proj.scenes.length} {t.scenesLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{preset.label}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#262D40]">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-[#1A1F2E] text-[#F8FAFC] text-xs font-semibold hover:bg-[#262D40] transition-colors cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#F59E0B]" />
                      <span>{t.openBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(proj.id)}
                      aria-label={`Delete ${proj.projectTitle}`}
                      className="p-2 min-h-[38px] min-w-[38px] rounded-lg border border-[#262D40] text-[#94A3B8] hover:text-[#FCA5A5] hover:border-[#DC2626]/50 transition-colors flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
