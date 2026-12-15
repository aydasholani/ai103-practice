import type { Course, CourseDomain } from "../constants/courses";
import type { HistoryItem, Question, QuestionCount, QuestionFormat, QuestionPerformance, StudyProgress } from "../types/quiz";
import { getQuestionStatus } from "../utils/questionStatus";
import { matchesQuestionFormat } from "../utils/questionFormat";

type HomeViewProps = {
  course: Course;
  domains: Record<string, CourseDomain>;
  questionsLoading: boolean;
  examQuestionCount: number;
  questionsError: boolean;
  progressLoading: boolean;
  progressError: boolean;
  questions: Question[];
  history: HistoryItem[];
  selectedDomain: string;
  questionCount: QuestionCount;
  questionFormat: QuestionFormat;
  onDomainChange: (domain: string) => void;
  onQuestionCountChange: (count: QuestionCount) => void;
  onQuestionFormatChange: (format: QuestionFormat) => void;
  onStart: (domain?: string) => void;
  onStartNeedsPractice: () => void;
  onStartAllQuestions: () => void;
  onStartExam: () => void;
  onStartConcepts: () => void;
  masteredQuestionIds: number[];
  questionPerformance: QuestionPerformance[];
  studyProgress: StudyProgress[];
  onStartDomainReview: (domain: string) => void;
  onOpenMistakes: () => void;
  onStartDueReview: () => void;
  onStartMasteredReview: () => void;
};

const QUESTION_COUNTS: { value: QuestionCount; label: string }[] = [
  { value: "10", label: "10 questions" },
  { value: "25", label: "25 questions" },
  { value: "50", label: "50 questions" },
  { value: "all", label: "All questions" },
];

const QUESTION_FORMATS: { value: QuestionFormat; label: string }[] = [
  { value: "all", label: "All formats" },
  { value: "graded", label: "Automatically graded" },
  { value: "recall", label: "Recall cards" },
  { value: "single", label: "Single choice" },
  { value: "multiple", label: "Multiple choice" },
  { value: "dropdown", label: "Dropdown" },
  { value: "drag_drop", label: "Drag-and-drop / ordering" },
  { value: "yes_no_table", label: "Yes / No tables" },
  { value: "hotspot", label: "HOTSPOT" },
  { value: "case_study", label: "Case studies only" },
  { value: "solution_set", label: "Locked solution sets only" },
];

export function HomeView({
  course,
  domains: domainMeta,
  questionsLoading,
  examQuestionCount,
  questionsError,
  progressLoading,
  progressError,
  questions,
  history,
  selectedDomain,
  questionCount,
  questionFormat,
  onDomainChange,
  onQuestionCountChange,
  onQuestionFormatChange,
  onStart,
  onStartNeedsPractice,
  onStartAllQuestions,
  onStartExam,
  onStartConcepts,
  masteredQuestionIds,
  questionPerformance,
  studyProgress,
  onStartDomainReview,
  onOpenMistakes,
  onStartDueReview,
  onStartMasteredReview,
}: HomeViewProps) {
  const masteredSet = new Set(masteredQuestionIds);
  const performanceMap = new Map(questionPerformance.map((item) => [item.questionId, item]));
  const statusOf = (question: Question) => getQuestionStatus(performanceMap.get(question.id));
  const filteredQuestions = questions.filter((question) => matchesQuestionFormat(question, questionFormat));
  const overallNewCount = questions.filter((question) => statusOf(question) === "new").length;
  const overallWeakCount = questions.filter((question) => statusOf(question) === "needs_practice").length;
  const overallMasteredCount = questions.filter((question) => masteredSet.has(question.id)).length;
  const newCount = filteredQuestions.filter((question) => statusOf(question) === "new").length;
  const weakCount = filteredQuestions.filter((question) => statusOf(question) === "needs_practice").length;
  const masteredCount = filteredQuestions.filter((question) => masteredSet.has(question.id)).length;
  const domains = Object.entries(domainMeta).map(([name, meta]) => {
    const domainQuestions = filteredQuestions.filter((question) => question.category === name);
    const mastered = domainQuestions.filter((question) => masteredSet.has(question.id)).length;
    const needsPractice = domainQuestions.filter((question) => statusOf(question) === "needs_practice").length;
    const count = domainQuestions.filter((question) => statusOf(question) === "new").length;
    const performance = domainQuestions
      .map((question) => performanceMap.get(question.id))
      .filter((item): item is QuestionPerformance => Boolean(item));
    const earnedPoints = performance.reduce((total, item) => total + item.earnedPoints, 0);
    const maximumPoints = performance.reduce((total, item) => total + item.maximumPoints, 0);
    return {
      name,
      total: domainQuestions.length,
      mastered,
      needsPractice,
      count,
      accuracy: maximumPoints ? Math.round((earnedPoints / maximumPoints) * 100) : null,
      ...meta,
    };
  });
  const selectedDomainRemaining = domains.find((domain) => domain.name === selectedDomain)?.count ?? 0;
  const hasRecallCards = questions.some((question) => question.type === "recall");
  const filteredIds = new Set(filteredQuestions.map((question) => question.id));
  const dueCount = studyProgress.filter((item) => filteredIds.has(item.questionId) && item.nextReviewAt && new Date(item.nextReviewAt) <= new Date()).length;
  const mistakeCount = studyProgress.filter((item) => filteredIds.has(item.questionId) && !item.wasCorrect).length;

  const countSelect = (
    <label className="select-label">
      Number of questions
      <select
        value={questionCount}
        onChange={(event) =>
          onQuestionCountChange(event.target.value as QuestionCount)
        }
      >
        {QUESTION_COUNTS.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );

  const formatSelect = (
    <label className="select-label">
      Question format
      <select value={questionFormat} onChange={(event) => onQuestionFormatChange(event.target.value as QuestionFormat)}>
        {QUESTION_FORMATS.filter(({ value }) => (
          (value !== "graded" || course.defaultQuestionFormat === "graded" || hasRecallCards)
          && (value !== "recall" || hasRecallCards)
        )).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );

  return (
    <main className="app-shell">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">{course.provider} certification</span>
          <h1>Prepare for {course.label} with focused practice.</h1>
          <p>
            Work through exam-style questions by topic.
            Check each answer instantly and sync your progress across devices.
          </p>
          <div className="hero-stats">
            <span><strong>{overallNewCount}</strong> New</span>
            <span><strong>{overallWeakCount}</strong> Needs practice</span>
            <span><strong>{overallMasteredCount}</strong> Mastered</span>
          </div>
        </div>
        <div className="exam-card">
          <div>
            <small>Certification exam</small><strong>{course.label}</strong>
            <p>{course.title}</p>
          </div>
        </div>
      </section>

      <section className="practice-section">
        <div className="section-heading">
          <span className="eyebrow">Start practicing</span>
          <h2>Choose your study mode</h2>
        </div>
        {(questionsLoading || progressLoading) && <p role="status">Loading course questions and progress…</p>}
        {questionsError && <p role="alert">The question bank could not be loaded. Refresh to try again.</p>}
        {progressError && <p role="alert">Some saved progress could not be loaded. Refresh to try again.</p>}
        {!questionsLoading && !questionsError && !questions.length && <p>No practice questions are available for this course yet.</p>}
        <div className="practice-filters">{formatSelect}<span>{filteredQuestions.length} questions match this format</span></div>
        <fieldset className="mode-grid course-modes" aria-label="Study modes" disabled={progressLoading}>
          {course.conceptBankPath && <article className="mode-card concept-mode-card">
            <div className="mode-icon concept-icon">⇄</div>
            <span className="card-kicker concept-kicker">Learn concepts</span>
            <h3>Concept matching</h3>
            <p>Match key terms with what they do and when they should be used.</p>
            <div className="mode-detail"><span>Format</span><strong>Drag and drop</strong></div>
            <div className="mode-detail"><span>Concept bank</span><strong>Curated concepts and code</strong></div>
            <div className="mode-detail"><span>Questions</span><strong>10 per round</strong></div>
            <div className="mode-detail"><span>Affects mastery</span><strong>No</strong></div>
            <button className="primary-button full concept-button" onClick={onStartConcepts}>
              Learn concepts <span>→</span>
            </button>
          </article>}
          {newCount > 0 && <article className="mode-card featured">
            <div className="mode-icon">✦</div>
            <span className="card-kicker">Recommended</span>
            <h3>New questions</h3>
            <p>Practice questions you have not answered before across all domains.</p>
            <div className="mode-detail"><span>Excluded</span><strong>Answered questions</strong></div>
            <div className="mode-detail"><span>Available</span><strong>{newCount} questions</strong></div>
            <div className="mode-detail"><span>Format</span><strong>Random order</strong></div>
            {countSelect}
            <button
              className="primary-button full"
              disabled={!questions.length || newCount === 0}
              onClick={() => onStart()}
            >
              Start quiz <span>→</span>
            </button>
          </article>}

          <article className="mode-card needs-practice-card">
            <div className="mode-icon needs-practice-icon">↻</div>
            <span className="card-kicker practice-kicker">Adaptive study</span>
            <h3>Needs practice</h3>
            <p>Retry every answered question that has not reached Mastered yet.</p>
            <div className="mode-detail"><span>Questions identified</span><strong>{weakCount}</strong></div>
            <div className="mode-detail"><span>Mastered excluded</span><strong>Yes</strong></div>
            {countSelect}
            <button
              className="primary-button full practice-button"
              disabled={weakCount === 0}
              onClick={onStartNeedsPractice}
            >
              Practice weak questions <span>→</span>
            </button>
          </article>

          <article className="mode-card">
            <div className="mode-icon outline">⌁</div>
            <span className="card-kicker muted">Focused study</span>
            <h3>Domain mode</h3>
            <p>Practice questions from a specific topic area.</p>
            <label className="select-label">
              Select domain
              <select
                value={selectedDomain}
                onChange={(event) => onDomainChange(event.target.value)}
              >
                <option value="">Choose a domain…</option>
                {domains.map((domain) => (
                  <option value={domain.name} key={domain.name}>
                    {domain.short} ({domain.count} remaining)
                  </option>
                ))}
              </select>
            </label>
            {countSelect}
            <button
              className="secondary-button full"
              disabled={!selectedDomain || selectedDomainRemaining === 0}
              onClick={() => onStart(selectedDomain)}
            >
              Start domain quiz <span>→</span>
            </button>
          </article>

          {course.exam && <article className="mode-card exam-mode-card">
            <div className="mode-icon exam-icon">◷</div>
            <span className="card-kicker exam-kicker">Exam simulation</span>
            <h3>Exam mode</h3>
            <p>Simulate a full exam without feedback until you submit.</p>
            <div className="mode-detail"><span>Questions</span><strong>{course.exam.count}{course.exam.domainWeights ? " weighted" : ""}</strong></div>
            <div className="mode-detail"><span>Domain mix</span><strong>{course.exam.domainWeights ? "Weighted by domain" : "Mixed domains"}</strong></div>
            <div className="mode-detail"><span>Time limit</span><strong>{course.exam.minutes} minutes</strong></div>
            <div className="mode-detail"><span>Practice target</span><strong>80%</strong></div>
            <button
              className="primary-button full exam-button"
              disabled={examQuestionCount < course.exam.count}
              onClick={onStartExam}
            >
              Start exam <span>→</span>
            </button>
          </article>}

        </fieldset>
      </section>

      <section className="domains-section">
        <div className="section-heading row">
          <div><span className="eyebrow">Exam coverage</span><h2>Study domains</h2></div>
          {course.coverageNote && <span className="subtle">{course.coverageNote}</span>}
        </div>
        <div className="domain-list">
          {domains.map((domain, index) => (
            <button
              className="domain-row"
              onClick={() => onStart(domain.name)}
              key={domain.name}
              disabled={progressLoading || domain.count === 0}
            >
              <span className={`domain-number ${domain.tone ?? "blue"}`}>0{index + 1}</span>
              <span className="domain-name">
                <strong>{domain.name}</strong>
                <small>{domain.count} new · {domain.needsPractice} needs practice · {domain.mastered} mastered</small>
                <small className={domain.accuracy !== null && domain.accuracy < 70 ? "weak-accuracy" : ""}>
                  Accuracy: {domain.accuracy === null ? "Not tested" : `${domain.accuracy}%`}
                </small>
              </span>
              <span className="domain-arrow">→</span>
            </button>
          ))}
        </div>
      </section>

      <section className="insights-section">
        <div className="section-heading"><span className="eyebrow">Adaptive learning</span><h2>Weak areas</h2></div>
        <div className="insight-grid">
          {domains.filter((domain) => domain.accuracy !== null).sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0)).map((domain) => <article className="insight-card" key={domain.name}>
            <span>{domain.short}</span><strong>{domain.accuracy}%</strong>
            <button className="secondary-button" disabled={domain.needsPractice === 0} onClick={() => onStartDomainReview(domain.name)}>Practice this area ({domain.needsPractice})</button>
            {domain.learnUrl && <a href={domain.learnUrl} target="_blank" rel="noreferrer">Study this domain ↗</a>}
          </article>)}
        </div>
        <div className="review-actions">
          <button className="secondary-button" disabled={progressLoading || !filteredQuestions.length} onClick={onStartAllQuestions}>All questions ({filteredQuestions.length})</button>
          <button className="secondary-button" disabled={!mistakeCount} onClick={onOpenMistakes}>Mistake review ({mistakeCount})</button>
          <button className="secondary-button" disabled={!dueCount} onClick={onStartDueReview}>Due for review ({dueCount})</button>
          <button className="secondary-button" disabled={!masteredCount} onClick={onStartMasteredReview}>Review mastered ({masteredCount})</button>
        </div>
      </section>

      {course.resources?.length && <section className="resources-section">
        <div className="section-heading"><span className="eyebrow">Official resources</span><h2>Microsoft Learn</h2></div>
        <div className="resource-links">
          {course.resources.map(({ label, url }) => <a key={url} href={url} target="_blank" rel="noreferrer">{label} ↗</a>)}
        </div>
      </section>}

      <section className="history-section">
        <div className="section-heading">
          <span className="eyebrow">Your progress</span><h2>Quiz history</h2>
        </div>
        {history.length ? (
          <div className="history-list">
            {history.map((item, index) => (
              <div className="history-row" key={`${item.date}-${index}`}>
                <span>{item.label}</span>
                <span>{new Date(item.date).toLocaleDateString()}</span>
                <strong>{item.score}/{item.total} · {Math.round((item.score / item.total) * 100)}%</strong>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-history"><span>◷</span><p>Your completed quizzes will appear here.</p></div>
        )}
      </section>

      <footer>
        <span>Exam Practice</span>
        <span>Independent study tool · Not affiliated with Microsoft</span>
      </footer>
    </main>
  );
}
