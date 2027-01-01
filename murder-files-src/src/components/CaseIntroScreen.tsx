import type { CaseTruth } from '../types/case';
import { PortraitSvg } from './PortraitSvg';

interface CaseIntroScreenProps {
  truth: CaseTruth;
  onBegin: () => void;
  onBack: () => void;
}

export function CaseIntroScreen({ truth, onBegin, onBack }: CaseIntroScreenProps) {
  const crimeRoom = truth.rooms.find((r) => r.id === truth.solution.murderLocationId);

  return (
    <div className="min-h-screen bg-[#0e0c0a] mf-desk-glow flex flex-col">
      <div className="relative h-48 sm:h-60 overflow-hidden border-b border-[#332c24]">
        <img
          src={truth.heroImageUrl}
          alt={truth.venueName}
          className="w-full h-full object-cover object-center opacity-60"
        />
        <div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(180deg, rgba(14,12,10,0.45) 0%, rgba(14,12,10,0.92) 100%)',
          }}
        />
        <div className="absolute inset-x-0 bottom-0 max-w-4xl mx-auto px-5 sm:px-8 pb-5">
          <div className="mf-mono text-xs uppercase tracking-[0.2em] text-[#c8964a] mb-1">
            {truth.caseNumber} · {truth.eraLabel} · {truth.scenarioLabel}
          </div>
          <h1 className="mf-display text-3xl sm:text-4xl text-[#f3eadb] leading-tight">
            {truth.title}
          </h1>
          <div className="text-sm text-[#c7baa5] mt-1">
            {truth.venueName} · {truth.dateLabel} · {truth.weatherLabel}
          </div>
        </div>
      </div>

      <main className="flex-1 w-full max-w-4xl mx-auto px-5 sm:px-8 py-8">
        {/* Manila dossier brief */}
        <article className="mf-paper rounded-sm p-6 sm:p-8 border border-[#c7b698]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#bda986] pb-4 mb-5">
            <div>
              <div className="mf-mono text-[11px] uppercase tracking-[0.2em] text-[#6d593e] mb-1">
                Preliminary Incident Report
              </div>
              <h2 className="mf-display text-2xl text-[#1e1812]">
                {truth.victim.name}, {truth.victim.age}
              </h2>
              <div className="text-sm text-[#4e4233]">
                {truth.victim.occupation} · Found in {crimeRoom?.name ?? 'main hall'}
              </div>
            </div>
            <PortraitSvg spec={truth.victim.portrait} name={truth.victim.name} size={68} />
          </div>

          <p className="text-[15px] leading-relaxed text-[#2c241c] mb-5">
            {truth.openingBrief}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#c7b698] text-sm">
            <div>
              <div className="mf-mono text-[11px] uppercase tracking-[0.14em] text-[#6d593e]">
                Estimated Window
              </div>
              <div className="font-semibold text-[#1e1812] mt-0.5 mf-mono">
                {truth.solution.murderTimeSlot}
              </div>
            </div>
            <div>
              <div className="mf-mono text-[11px] uppercase tracking-[0.14em] text-[#6d593e]">
                Suspects on Scene
              </div>
              <div className="font-semibold text-[#1e1812] mt-0.5 mf-mono">
                {truth.suspects.length} individuals
              </div>
            </div>
            <div>
              <div className="mf-mono text-[11px] uppercase tracking-[0.14em] text-[#6d593e]">
                Case Seed
              </div>
              <div className="font-semibold text-[#1e1812] mt-0.5 mf-mono">
                {truth.seed}
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#c7b698] text-xs text-[#544636] flex flex-wrap justify-between gap-2">
            <span>{truth.settingDescription}</span>
            <span className="mf-mono">
              {truth.rooms.length} locations · {truth.evidence.length} cataloged clues
            </span>
          </div>
        </article>

        <div className="mt-7 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[46px] px-5 border border-[#3d342a] hover:bg-[#1b1713] text-[#c7baa5] text-sm rounded-sm transition-colors cursor-pointer"
          >
            Return to Office
          </button>
          <button
            type="button"
            onClick={onBegin}
            className="min-h-[48px] px-8 bg-[#c8964a] hover:bg-[#dca95c] text-[#14100b] font-semibold text-sm tracking-wide rounded-sm transition-colors cursor-pointer"
          >
            Begin Investigation
          </button>
        </div>
      </main>
    </div>
  );
}
