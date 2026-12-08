"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { KeywordMatchResult } from '@/lib/resume/keywordMatch';
import type { MissingInfoIssue } from '@/lib/resume/missingInfo';
import { DEFAULT_SECTION_ORDER, type BulletRef, type ResumeContent, type SectionId } from '@/lib/resume/schema';
import type { ActiveSuggestionsView, SuggestionItemTarget } from '@/lib/resume/suggestions';

import { PAPER_HEIGHT_PX, PAPER_WIDTH_PX } from '../../constants';
import type { ResumeEditorActions } from '../../hooks/useResumeEditor';
import { useResumeKeywordHighlights } from '../../hooks/useResumeKeywordHighlights';
import {
  useResumeSuggestionHighlights,
  useWidowBullets,
} from '../../hooks/useResumeSuggestionHighlights';
import { useSuggestionAnchor } from '../../hooks/useSuggestionAnchor';
import EducationSection from './EducationSection';
import ExperienceSection from './ExperienceSection';
import HeaderSection from './HeaderSection';
import HonorsSection from './HonorsSection';
import { MissingInfoProvider } from './MissingInfoContext';
import MissingInfoPopover, { type MissingInfoAnchor } from './MissingInfoPopover';
import ProjectsSection from './ProjectsSection';
import { SectionReorderProvider } from './SectionReorder';
import SkillsSection from './SkillsSection';
import SuggestionPopover from './SuggestionPopover';
import SummarySection from './SummarySection';

export type PaperSuggestionsProps = {
  enabled: boolean;
  active: ActiveSuggestionsView;
  onEditingTargetChange: (target: SuggestionItemTarget | null) => void;
  onWidowBulletsChange: (bullets: BulletRef[]) => void;
  onDismiss: (dismissKey: string) => void;
};

export type PaperMissingInfoProps = {
  enabled: boolean;
  issues: readonly MissingInfoIssue[];
};

type JakeResumePaperProps = {
  resume: ResumeContent;
  actions: ResumeEditorActions;
  /** Scored keywords to paint where they count. An empty list leaves the page unmarked. */
  highlightResults: KeywordMatchResult[];
  /** The resume `highlightResults` were scored against; their Entry indexes point into it. */
  scoredResume: ResumeContent;
  missingInfo: PaperMissingInfoProps;
  suggestions: PaperSuggestionsProps;
};

/**
 * Editable HTML copy of the Jake template on a US Letter page (0.5in margins, 11pt Computer Modern).
 * The page keeps its true size and is scaled down with a transform to fit narrower panels.
 */
export default function JakeResumePaper({
  resume,
  actions,
  highlightResults,
  scoredResume,
  missingInfo,
  suggestions,
}: JakeResumePaperProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [frameWidth, setFrameWidth] = useState(PAPER_WIDTH_PX);
  const [paperHeight, setPaperHeight] = useState(PAPER_HEIGHT_PX);
  const [summaryOpen, setSummaryOpen] = useState(resume.summary !== '');
  const [missingInfoAnchor, setMissingInfoAnchor] = useState<MissingInfoAnchor | null>(null);

  const handleInspectMissingInfo = useCallback((issue: MissingInfoIssue, element: HTMLElement) => {
    const frame = frameRef.current;
    if (!frame) return;
    const frameRect = frame.getBoundingClientRect();
    const fieldRect = element.getBoundingClientRect();
    setMissingInfoAnchor({
      issue,
      rect: {
        top: fieldRect.top - frameRect.top,
        bottom: fieldRect.bottom - frameRect.top,
        left: fieldRect.left - frameRect.left,
      },
    });
  }, []);

  const handleLeaveMissingInfo = useCallback((fieldKey: string) => {
    setMissingInfoAnchor((prev) => (prev?.issue.fieldKey === fieldKey ? null : prev));
  }, []);

  const activeMissingInfoAnchor = useMemo(() => {
    if (!missingInfo.enabled || !missingInfoAnchor) return null;
    const current = missingInfo.issues.find((issue) => issue.fieldKey === missingInfoAnchor.issue.fieldKey);
    return current ? { ...missingInfoAnchor, issue: current } : null;
  }, [missingInfo.enabled, missingInfo.issues, missingInfoAnchor]);

  useResumeKeywordHighlights(paperRef, highlightResults, scoredResume, resume);
  useWidowBullets(paperRef, resume, scale, paperHeight, suggestions.onWidowBulletsChange);
  useResumeSuggestionHighlights(paperRef, suggestions.active, suggestions.enabled, resume);
  const { activeAnchor, popoverHandlers } = useSuggestionAnchor(
    frameRef,
    paperRef,
    suggestions.active,
    suggestions.enabled,
    resume,
    scale,
    suggestions.onEditingTargetChange,
  );

  const visibleOrder = useMemo(() => {
    const visible: Record<SectionId, boolean> = {
      summary: summaryOpen,
      education: resume.education.length > 0,
      experience: resume.experience.length > 0,
      projects: resume.projects.length > 0,
      skills: resume.skills.length > 0,
      honors: resume.honors.length > 0,
    };
    return resume.sectionOrder.filter((id) => visible[id]);
  }, [resume, summaryOpen]);

  // Empty sections show only their "add" button, so they gather at the bottom in the default order.
  const renderOrder = useMemo(
    () => [...visibleOrder, ...DEFAULT_SECTION_ORDER.filter((id) => !visibleOrder.includes(id))],
    [visibleOrder],
  );

  const sections: Record<SectionId, ReactNode> = {
    summary: (
      <SummarySection summary={resume.summary} open={summaryOpen} onOpenChange={setSummaryOpen} actions={actions} />
    ),
    education: <EducationSection entries={resume.education} actions={actions} />,
    experience: <ExperienceSection entries={resume.experience} actions={actions} />,
    projects: <ProjectsSection entries={resume.projects} actions={actions} />,
    skills: <SkillsSection entries={resume.skills} actions={actions} />,
    honors: <HonorsSection entries={resume.honors} actions={actions} />,
  };

  useEffect(() => {
    const frame = frameRef.current;
    const paper = paperRef.current;
    if (!frame || !paper) return;

    // offsetHeight ignores transforms, so this is the unscaled height of the content.
    const observer = new ResizeObserver(() => {
      setFrameWidth(frame.clientWidth);
      setScale(Math.min(1, frame.clientWidth / PAPER_WIDTH_PX));
      setPaperHeight(paper.offsetHeight);
    });
    observer.observe(frame);
    observer.observe(paper);
    return () => observer.disconnect();
  }, []);

  const overflowsPage = paperHeight > PAPER_HEIGHT_PX;

  return (
    // The transform doesn't shrink the layout box, so the frame reserves the scaled height itself.
    <div ref={frameRef} className="relative w-full" style={{ height: paperHeight * scale }}>
      <MissingInfoProvider
        enabled={missingInfo.enabled}
        issues={missingInfo.issues}
        onInspect={handleInspectMissingInfo}
        onLeave={handleLeaveMissingInfo}
      >
        <div
          ref={paperRef}
          className="jake-paper group/paper relative mx-auto origin-top-left bg-white p-[0.5in] shadow-lg ring-1 ring-black/5"
          style={{ width: PAPER_WIDTH_PX, minHeight: PAPER_HEIGHT_PX, transform: `scale(${scale})` }}
        >
          <HeaderSection header={resume.header} actions={actions} />
          <SectionReorderProvider visibleOrder={visibleOrder} onMove={actions.moveSection}>
            {renderOrder.map((id) => (
              <Fragment key={id}>{sections[id]}</Fragment>
            ))}
          </SectionReorderProvider>

          {/* Jake's format targets one page, so flag where the PDF would break onto page 2. */}
          {overflowsPage && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-red-400"
              style={{ top: PAPER_HEIGHT_PX }}
            >
              <span className="absolute right-3 top-0 -translate-y-1/2 bg-white px-1.5 font-sans text-[10px] font-medium uppercase tracking-wide text-red-500">
                Page 1 ends here
              </span>
            </div>
          )}
        </div>
      </MissingInfoProvider>

      {activeMissingInfoAnchor && (
        <MissingInfoPopover anchor={activeMissingInfoAnchor} frameWidth={frameWidth} />
      )}

      {suggestions.enabled && activeAnchor && (
        <SuggestionPopover
          anchor={activeAnchor}
          frameWidth={frameWidth}
          onDismiss={suggestions.onDismiss}
          onPointerEnter={popoverHandlers.onPointerEnter}
          onPointerLeave={popoverHandlers.onPointerLeave}
        />
      )}
    </div>
  );
}
