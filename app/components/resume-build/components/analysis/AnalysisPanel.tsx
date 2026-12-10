"use client";

import { useMemo, useState } from 'react';
import { FiLoader, FiRefreshCw } from 'react-icons/fi';
import { resolveCategory, type RequirementResult, type ResumeScore } from '@/lib/resume/keywordMatch';
import type { MissingInfoIssue } from '@/lib/resume/missingInfo';
import { SUGGESTIONS_ENABLED } from '@/lib/resume/resumeRules';
import type { KeywordCategory, KeywordScoring, ResumeContent, SuggestionPass } from '@/lib/resume/schema';

import { KEYWORD_GROUPS, SCORE_RING_COLORS } from '../../constants';
import KeywordGroup from './KeywordGroup';
import Legend from './Legend';
import { coverageSummary, REQUIRED_GUIDE, requiredSummary } from './depthBands';
import ScoreRing from './ScoreRing';
import Switch from './Switch';

export type ResumeOverlayMode = 'none' | 'keywords' | 'missing-info' | 'suggestions';

type AnalysisPanelProps = {
  analysis: ResumeScore;
  jobTitle: string;
  overlayMode: ResumeOverlayMode;
  onOverlayModeChange: (mode: ResumeOverlayMode) => void;
  missingInfoIssues: readonly MissingInfoIssue[];
  suggestionCount: number;
  suggestionsStatus: SuggestionPass['status'];
  /** True once the editor's resume is not the one this analysis describes. */
  isStale: boolean;
  isScoring: boolean;
  scoredBy: KeywordScoring['scoredBy'];
  /** The resume `analysis` describes, which may differ from the one on screen. */
  scoredResume: ResumeContent;
  onReanalyze: () => void;
};

function groupByCategory(requirements: RequirementResult[]): Record<KeywordCategory, RequirementResult[]> {
  const groups: Record<KeywordCategory, RequirementResult[]> = { hard: [], soft: [], other: [] };
  for (const requirement of requirements) {
    groups[resolveCategory(requirement.best.keyword.category)].push(requirement);
  }
  return groups;
}

export default function AnalysisPanel({
  analysis,
  jobTitle,
  overlayMode,
  onOverlayModeChange,
  missingInfoIssues,
  suggestionCount,
  suggestionsStatus,
  isStale,
  isScoring,
  scoredBy,
  scoredResume,
  onReanalyze,
}: AnalysisPanelProps) {
  const { score, label, requirements } = analysis;
  const groups = useMemo(() => groupByCategory(requirements), [requirements]);
  const summary = useMemo(() => coverageSummary(requirements.map(({ best }) => best)), [requirements]);
  const requiredShown = useMemo(() => requiredSummary(requirements), [requirements]);
  const [highlightRequired, setHighlightRequired] = useState(false);
  const isKeywordFallback = scoredBy === 'keyword';
  const suggestionsUnavailable = suggestionsStatus === 'unavailable';
  const canReanalyze = (isStale || suggestionsUnavailable) && !isScoring;
  const missingInfoCount = missingInfoIssues.length;
  const scoreAffectingCount = missingInfoIssues.filter((issue) => issue.affectsScore).length;
  const missingInfoSubtitle =
    scoreAffectingCount > 0
      ? `${scoreAffectingCount} ${scoreAffectingCount === 1 ? 'field affects' : 'fields affect'} your Match Score`
      : missingInfoCount > 0
        ? 'Highlight unfilled bracketed blanks on the resume'
        : 'Flag missing dates and unfilled blanks';

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex items-start gap-4">
          <ScoreRing score={score} colorClassName={SCORE_RING_COLORS[label]} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold leading-snug text-slate-900 dark:text-white">
              {label} for <em className="break-words">{jobTitle.trim() || 'this role'}</em>
            </h2>
            <p className="mt-1 text-sm text-slate-700 dark:text-gray-400">{summary}</p>
            {!isKeywordFallback && (
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    void onReanalyze();
                  }}
                  disabled={!canReanalyze}
                  aria-busy={isScoring}
                  title={
                    isScoring
                      ? 'Scoring your resume'
                      : isStale
                        ? 'Score the resume again'
                        : suggestionsUnavailable
                          ? 'Retry suggestions'
                          : 'No edits since the last score'
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-gray-200 dark:hover:bg-slate-700 ${
                    isScoring ? 'disabled:cursor-wait' : 'disabled:cursor-not-allowed'
                  }`}
                >
                  {isScoring ? (
                    <FiLoader className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <FiRefreshCw className="h-3.5 w-3.5" aria-hidden />
                  )}
                  {isScoring ? 'Re-analyzing...' : 'Re-analyze'}
                </button>
              </div>
            )}
          </div>
        </div>

        {isKeywordFallback && (
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2.5 rounded-lg border border-coral-200 bg-coral-50 px-3 py-2.5 dark:border-btnDark/40 dark:bg-btnDark/15">
            <div className="min-w-[min(100%,13rem)] flex-1">
              <p className="text-balance text-xs font-semibold text-slate-900 dark:text-white">
                Quick score: keyword match (AI scoring unavailable)
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                Matched skills are counted as found, not as hands-on use. Try again to restore depth
                scoring.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                void onReanalyze();
              }}
              disabled={isScoring}
              aria-busy={isScoring}
              title={isScoring ? 'Scoring your resume' : 'Try meaning-based scoring again'}
              className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-md border border-coral-300 bg-white px-3 py-1.5 text-xs font-semibold text-coral-700 shadow-sm transition-colors hover:bg-coral-50 disabled:opacity-50 dark:border-btnDark/45 dark:bg-btnDark/15 dark:text-indigo-300 dark:hover:bg-btnDark/25 ${
                isScoring ? 'disabled:cursor-wait' : 'disabled:cursor-not-allowed'
              }`}
            >
              {isScoring ? (
                <FiLoader className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <FiRefreshCw className="h-3.5 w-3.5" aria-hidden />
              )}
              {isScoring ? 'Retrying...' : 'Retry scoring'}
            </button>
          </div>
        )}
      </div>

      {requiredShown && (
        <section
          className={
            isKeywordFallback
              ? 'rounded-lg border border-coral-200 bg-coral-50 px-4 py-3.5 dark:border-btnDark/40 dark:bg-btnDark/15'
              : 'rounded-lg border border-yellow-400/80 bg-yellow-50 px-4 py-3.5 dark:border-yellow-400/50 dark:bg-yellow-950/40'
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={
                  isKeywordFallback
                    ? 'inline-flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-coral-500 dark:bg-btnDark text-[11px] font-bold leading-none text-white'
                    : 'inline-flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-yellow-400 text-[11px] font-bold leading-none text-slate-900'
                }
                aria-hidden
              >
                !
              </span>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{REQUIRED_GUIDE.title}</h3>
            </div>
            <span
              className={
                isKeywordFallback
                  ? 'flex-shrink-0 rounded-full border border-coral-200 bg-coral-100/80 px-2 py-0.5 text-xs font-medium tabular-nums text-coral-800 dark:border-btnDark/25 dark:bg-btnDark/20 dark:text-indigo-200'
                  : 'flex-shrink-0 rounded-full border border-yellow-400/40 bg-yellow-100/80 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-700 dark:border-yellow-400/20 dark:bg-yellow-900/40 dark:text-gray-300'
              }
            >
              {requiredShown}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-gray-400">{REQUIRED_GUIDE.meaning}</p>
          <label
            className={
              isKeywordFallback
                ? 'mt-3 flex items-center justify-between gap-3 border-t border-coral-200 pt-3 text-sm font-medium text-slate-800 dark:border-btnDark/25 dark:text-gray-100'
                : 'mt-3 flex items-center justify-between gap-3 border-t border-yellow-300/80 pt-3 text-sm font-medium text-slate-800 dark:border-yellow-400/20 dark:text-gray-100'
            }
          >
            Highlight required
            <Switch
              checked={highlightRequired}
              onChange={setHighlightRequired}
              tone={isKeywordFallback ? 'indigo' : 'amber'}
            />
          </label>
        </section>
      )}

      {KEYWORD_GROUPS.map(({ category, title, subtitle }) =>
        groups[category].length > 0 ? (
          <KeywordGroup
            key={category}
            title={title}
            subtitle={subtitle}
            requirements={groups[category]}
            scoredResume={scoredResume}
            highlightRequired={highlightRequired}
            matchStyle={isKeywordFallback}
          />
        ) : null,
      )}

      <div className="space-y-4 border-t border-slate-200 pt-4 dark:border-slate-700">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-white">Highlight keywords</p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-gray-400">
              Mark matched keywords on the resume
            </p>
          </div>
          <Switch
            checked={overlayMode === 'keywords'}
            onChange={(enabled) => onOverlayModeChange(enabled ? 'keywords' : 'none')}
            label="Highlight keywords"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-slate-900 dark:text-white">Missing Info</p>
              {missingInfoCount > 0 ? (
                <span className="rounded-full border border-amber-300/70 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
                  {missingInfoCount}
                </span>
              ) : (
                <span className="text-[11px] font-medium text-slate-500 dark:text-gray-400">
                  No issues
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-gray-400">{missingInfoSubtitle}</p>
          </div>
          <Switch
            checked={overlayMode === 'missing-info'}
            onChange={(enabled) => onOverlayModeChange(enabled ? 'missing-info' : 'none')}
            label="Missing Info"
            tone="amber"
          />
        </div>

        {SUGGESTIONS_ENABLED && (
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-slate-900 dark:text-white">Suggestions</p>
              {suggestionsUnavailable ? (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-700 dark:text-gray-300">
                  Unavailable
                </span>
              ) : suggestionCount > 0 ? (
                <span className="rounded-full border border-amber-300/70 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
                  {suggestionCount}
                </span>
              ) : (
                <span className="text-[11px] font-medium text-slate-500 dark:text-gray-400">
                  No suggestions
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-gray-400">
              {suggestionsUnavailable
                ? 'Unavailable — try Re-analyze'
                : 'Highlight items to improve against our Resume Rules'}
            </p>
          </div>
          <Switch
            checked={overlayMode === 'suggestions'}
            onChange={(enabled) => onOverlayModeChange(enabled ? 'suggestions' : 'none')}
            label="Suggestions"
            tone="amber"
          />
        </div>
        )}
      </div>

      <Legend variant={isKeywordFallback ? 'match' : 'depth'} />
    </div>
  );
}
