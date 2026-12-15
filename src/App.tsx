import { useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { HomeView } from "./components/HomeView";
import { QuizView } from "./components/QuizView";
import { ResultView } from "./components/ResultView";
import { ExamView } from "./components/ExamView";
import { ExamResultView } from "./components/ExamResultView";
import { AuthView } from "./components/AuthView";
import { MistakeReviewView } from "./components/MistakeReviewView";
import { ConceptQuizView } from "./components/ConceptQuizView";
import { supabase } from "./lib/supabase";
import { loadQuizHistory, saveQuizAttempt } from "./services/quizAttempts";
import { loadQuestionPerformance, saveQuestionAttempts } from "./services/questionPerformance";
import { loadStudyProgress, saveStudyProgress } from "./services/studyProgress";
import { COURSES, type Course, type CourseDomain } from "./constants/courses";
import { Brand } from "./components/Brand";
import type {
  Answers,
  ExamAnswers,
  HistoryItem,
  Question,
  QuestionCount,
  QuestionFormat,
  QuestionPerformance,
  QuestionStatus,
  StudyProgress,
  View,
} from "./types/quiz";
import { answerIsCorrect, createExamQuiz, createQuiz, isAnswered, maximumExamScore, scoreQuestion } from "./utils/quiz";
import { getQuestionStatus } from "./utils/questionStatus";
import { matchesQuestionFormat } from "./utils/questionFormat";

type PracticePool = "new" | "needs_practice" | "mastered" | "all";

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthLoading(false);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  if (authLoading) {
    return <main className="auth-page"><p>Loading…</p></main>;
  }

  if (!session) return <AuthView />;

  return <StudyApp key={session.user.id} userId={session.user.id} email={session.user.email} />;
}

function StudyApp({ userId, email }: { userId: string; email?: string }) {
  const storageKey = `study-course:${userId}`;
  const [course, setCourse] = useState(() =>
    COURSES.find(({ id }) => id === localStorage.getItem(storageKey)) ?? COURSES[0],
  );
  const [view, setView] = useState<View>("home");

  return <>
    {view === "home" && <>
      <header className="topbar">
        <Brand />
        <div className="account-menu">
          <span>{email ?? "Signed in"}</span>
          <button className="text-button" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </header>
      <div className="course-picker">
        <div className="select-label">
          <label htmlFor="study-course">Course</label>
          <select id="study-course" value={course.id} onChange={(event) => {
            const nextCourse = COURSES.find(({ id }) => id === event.target.value);
            if (!nextCourse) return;
            localStorage.setItem(storageKey, nextCourse.id);
            setCourse(nextCourse);
          }}>
            {COURSES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
      </div>
    </>}
    <CourseStudy key={course.id} course={course} userId={userId} view={view} setView={setView} />
  </>;
}

function CourseStudy({ course, userId, view, setView }: {
  course: Course;
  userId: string;
  view: View;
  setView: (view: View) => void;
}) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [selectedDomain, setSelectedDomain] = useState("");
  const [questionCount, setQuestionCount] = useState<QuestionCount>("25");
  const [questionFormat, setQuestionFormat] = useState<QuestionFormat>(course.defaultQuestionFormat ?? "all");
  const [quiz, setQuiz] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [quizLabel, setQuizLabel] = useState("All domains");
  const [activeDomain, setActiveDomain] = useState<string>();
  const [examAnswers, setExamAnswers] = useState<ExamAnswers>({});
  const [flaggedQuestions, setFlaggedQuestions] = useState<number[]>([]);
  const [questionPerformance, setQuestionPerformance] = useState<QuestionPerformance[]>([]);
  const [studyProgress, setStudyProgress] = useState<StudyProgress[]>([]);
  const [activePracticePool, setActivePracticePool] = useState<PracticePool>("new");
  const examQuestions = useMemo(() => questions.filter((question) => question.type !== "recall" && !question.practiceOnly), [questions]);
  const performanceMap = useMemo(() => new Map(questionPerformance.map((item) => [item.questionId, item])), [questionPerformance]);
  const questionStatus = (questionId: number): QuestionStatus => getQuestionStatus(performanceMap.get(questionId));
  const masteredQuestionIds = useMemo(() => questions
    .filter((question) => getQuestionStatus(performanceMap.get(question.id)) === "mastered")
    .map((question) => question.id), [questions, performanceMap]);

  const [questionsLoading, setQuestionsLoading] = useState(true);
  const [questionsError, setQuestionsError] = useState(false);
  const [progressLoading, setProgressLoading] = useState(true);
  const [progressError, setProgressError] = useState(false);
  const domains = useMemo<Record<string, CourseDomain>>(() => course.domains ?? Object.fromEntries(
    [...new Set(questions.map((question) => question.category))].map((name) => [name, { short: name }]),
  ), [course, questions]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(import.meta.env.BASE_URL + course.questionsPath, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Question bank unavailable");
        const bank: Question[] = await response.json();
        if (!Array.isArray(bank)) throw new Error("Invalid question bank");
        setQuestions(bank);
      })
      .catch(() => { if (!controller.signal.aborted) setQuestionsError(true); })
      .finally(() => { if (!controller.signal.aborted) setQuestionsLoading(false); });
    return () => controller.abort();
  }, [course]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      loadQuizHistory(userId, course.id).then((items) => { if (active) setHistory(items); }),
      loadQuestionPerformance(userId, course.id).then((items) => { if (active) setQuestionPerformance(items); }),
      loadStudyProgress(userId, course.id).then((items) => { if (active) setStudyProgress(items); }),
    ]).then((results) => {
      if (!active) return;
      const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
      if (errors.length) console.error("Could not load course progress", errors);
      setProgressError(errors.length > 0);
      setProgressLoading(false);
    });
    return () => { active = false; };
  }, [course, userId]);

  function startQuiz(domain?: string, pool: PracticePool = "new") {
    const eligible = (question: Question) => {
      if (!matchesQuestionFormat(question, questionFormat)) return false;
      const status = questionStatus(question.id);
      if (pool === "all") return true;
      if (pool === "new") return status === "new";
      return status === pool;
    };
    const includedGroups = new Set(questions
      .filter(eligible)
      .flatMap((question) => question.examGroup ? [`solution:${question.examGroup.id}`]
        : question.caseStudy ? [`case:${question.caseStudy.id}`] : []));
    const practiceQuestions = questions.filter((question) =>
      eligible(question)
      || Boolean(question.examGroup && includedGroups.has(`solution:${question.examGroup.id}`))
      || Boolean(question.caseStudy && includedGroups.has(`case:${question.caseStudy.id}`)));
    const selectedQuestions = createQuiz(practiceQuestions, questionCount, domain);
    if (!selectedQuestions.length) {
      window.alert(pool === "needs_practice"
        ? "No questions need extra practice right now."
        : pool === "mastered"
        ? "No questions are mastered yet."
        : domain
        ? "No new questions remain in this domain."
        : "No questions are available in this study mode.");
      return;
    }
    setQuiz(selectedQuestions);
    setQuizLabel(pool === "needs_practice" ? "Needs practice"
      : pool === "mastered" ? "Mastered review"
      : pool === "all" ? "All questions"
      : domain ? (domains[domain]?.short ?? domain) : "New questions");
    setActiveDomain(domain);
    setActivePracticePool(pool);
    setIndex(0);
    setScore(0);
    setAnswers({});
    setSubmitted(false);
    setView("quiz");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startMasteredReview() {
    startQuiz(undefined, "mastered");
  }

  function setAnswer(key: string, value: string | string[]) {
    if (!submitted) {
      setAnswers((current) => ({ ...current, [key]: value }));
    }
  }

  function startExam() {
    if (!course.exam) return;
    const exam = createExamQuiz(examQuestions, course.exam.count, course.exam.domainWeights);
    if (!exam.length) return;
    setQuiz(exam);
    setExamAnswers({});
    setFlaggedQuestions([]);
    setIndex(0);
    setView("exam");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setExamAnswer(key: string, value: string | string[]) {
    const questionId = quiz[index].id;
    setExamAnswers((current) => ({
      ...current,
      [questionId]: { ...current[questionId], [key]: value },
    }));
  }

  function toggleFlag(questionId: number) {
    setFlaggedQuestions((current) => current.includes(questionId)
      ? current.filter((id) => id !== questionId)
      : [...current, questionId]);
  }

  function finishExam() {
    const finalScore = quiz.reduce(
      (total, question) => total + scoreQuestion(question, examAnswers[question.id] ?? {}).earned,
      0,
    );
    const maximumScore = maximumExamScore(quiz);
    setScore(finalScore);
    const entry: HistoryItem = {
      date: new Date().toISOString(),
      score: finalScore,
      total: maximumScore,
      label: "Exam mode",
    };
    const updated = [entry, ...history].slice(0, 8);
    setHistory(updated);
    saveQuizAttempt(userId, course.id, "exam", entry).catch((error) => {
      console.error("Could not save exam result", error);
    });
    const attempts = quiz.map((question) => {
      const result = scoreQuestion(question, examAnswers[question.id] ?? {});
      return {
        questionId: question.id,
        category: question.category,
        mode: "exam" as const,
        isCorrect: result.earned === result.maximum,
        earnedPoints: result.earned,
        maximumPoints: result.maximum,
      };
    });
    applyPerformance(attempts);
    saveQuestionAttempts(userId, course.id, attempts).catch((error) => {
      console.error("Could not save exam question performance", error);
    });
    setView("exam-result");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function submitAnswer(recalled?: boolean) {
    const question = quiz[index];
    const submittedAnswers = recalled === undefined ? answers : { recall: recalled ? "Recalled" : "Needs practice" };
    if (recalled === undefined && !isAnswered(question, answers)) return;
    if (recalled !== undefined) setAnswers(submittedAnswers);
    const correct = recalled ?? answerIsCorrect(question, answers);
    if (correct) {
      setScore((current) => current + 1);
    }
    const attempt = {
      questionId: question.id,
      category: question.category,
      mode: "practice" as const,
      isCorrect: correct,
      earnedPoints: correct ? 1 : 0,
      maximumPoints: 1,
    };
    applyPerformance([attempt]);
    saveQuestionAttempts(userId, course.id, [attempt]).catch((error) => {
      console.error("Could not save question performance", error);
    });
    saveProgress(question, correct, submittedAnswers);
    setSubmitted(true);
  }

  async function saveProgress(question: Question, correct: boolean, submittedAnswers: Answers) {
    const previous = studyProgress.find((item) => item.questionId === question.id);
    try {
      const saved = await saveStudyProgress(userId, course.id, question.id, submittedAnswers, correct, previous?.reviewStep);
      setStudyProgress((current) => [...current.filter((item) => item.questionId !== question.id), saved]);
    } catch (error) {
      console.error("Could not save study progress", error);
    }
  }

  function startReview(filter: (item: StudyProgress) => boolean, label: string) {
    const ids = new Set(studyProgress.filter(filter).map((item) => item.questionId));
    const selected = createQuiz(questions.filter((question) => ids.has(question.id) && matchesQuestionFormat(question, questionFormat)), questionCount);
    if (!selected.length) return;
    setQuiz(selected); setQuizLabel(label); setActiveDomain(undefined); setIndex(0); setScore(0);
    setAnswers({}); setSubmitted(false); setView("quiz");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function applyPerformance(attempts: {
    questionId: number;
    isCorrect: boolean;
    earnedPoints: number;
    maximumPoints: number;
  }[]) {
    setQuestionPerformance((current) => {
      const next = new Map(current.map((item) => [item.questionId, { ...item }]));
      for (const attempt of attempts) {
        const item = next.get(attempt.questionId) ?? {
          questionId: attempt.questionId,
          attempts: 0,
          correctAttempts: 0,
          earnedPoints: 0,
          maximumPoints: 0,
          correctStreak: 0,
          lastWasCorrect: false,
        };
        item.attempts += 1;
        item.correctAttempts += attempt.isCorrect ? 1 : 0;
        item.earnedPoints += attempt.earnedPoints;
        item.maximumPoints += attempt.maximumPoints;
        item.correctStreak = attempt.isCorrect ? item.correctStreak + 1 : 0;
        item.lastWasCorrect = attempt.isCorrect;
        next.set(attempt.questionId, item);
      }
      return [...next.values()];
    });
  }

  function nextQuestion() {
    if (index < quiz.length - 1) {
      setIndex((current) => current + 1);
      setAnswers({});
      setSubmitted(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const entry: HistoryItem = {
      date: new Date().toISOString(),
      score,
      total: quiz.length,
      label: quizLabel,
    };
    const updated = [entry, ...history].slice(0, 8);
    setHistory(updated);
    saveQuizAttempt(userId, course.id, "practice", entry).catch((error) => {
      console.error("Could not save quiz result", error);
    });
    setView("result");
  }

  if (view === "quiz" && quiz[index]) {
    return (
      <QuizView
        domain={domains[quiz[index].category]}
        question={quiz[index]}
        index={index}
        total={quiz.length}
        answers={answers}
        submitted={submitted}
        learnUrl={course.questionLearnUrl?.(quiz[index]) ?? domains[quiz[index].category]?.learnUrl}
        onAnswer={setAnswer}
        onSubmit={() => submitAnswer()}
        onRecall={submitAnswer}
        onNext={nextQuestion}
        onExit={() => setView("home")}
        status={questionStatus(quiz[index].id)}
        performance={performanceMap.get(quiz[index].id)}
      />
    );
  }

  if (view === "result") {
    return (
      <ResultView
        score={score}
        total={quiz.length}
        onRetry={() => startQuiz(activeDomain, activePracticePool)}
        onHome={() => setView("home")}
      />
    );
  }

  if (view === "mistakes") {
    return <MistakeReviewView questions={questions} progress={studyProgress}
      questionLearnUrl={(question) => course.questionLearnUrl?.(question) ?? domains[question.category]?.learnUrl}
      onPractice={() => startReview((item) => !item.wasCorrect, "Mistake review")}
      onHome={() => setView("home")} />;
  }

  if (view === "concepts" && course.conceptBankPath) {
    return <ConceptQuizView userId={userId} courseId={course.id} bankPath={course.conceptBankPath} onHome={() => setView("home")} />;
  }


  if (view === "exam" && course.exam && quiz[index]) {
    return (
      <ExamView
        domain={domains[quiz[index].category]}
        durationMinutes={course.exam.minutes}
        question={quiz[index]}
        questions={quiz}
        index={index}
        answers={examAnswers[quiz[index].id] ?? {}}
        allAnswers={examAnswers}
        flaggedQuestions={flaggedQuestions}
        onAnswer={setExamAnswer}
        onNavigate={setIndex}
        onToggleFlag={() => toggleFlag(quiz[index].id)}
        onFinish={finishExam}
        onExit={() => setView("home")}
      />
    );
  }

  if (view === "exam-result") {
    return (
      <ExamResultView
        questions={quiz}
        answers={examAnswers}
        score={score}
        maximumScore={maximumExamScore(quiz)}
        onRetry={startExam}
        onHome={() => setView("home")}
      />
    );
  }

  return (
    <HomeView
      course={course}
      domains={domains}
      questions={questions}
      examQuestionCount={examQuestions.length}
      questionsLoading={questionsLoading}
      questionsError={questionsError}
      progressLoading={progressLoading}
      progressError={progressError}
      history={history}
      selectedDomain={selectedDomain}
      questionCount={questionCount}
      questionFormat={questionFormat}
      onDomainChange={setSelectedDomain}
      onQuestionCountChange={setQuestionCount}
      onQuestionFormatChange={setQuestionFormat}
      onStart={startQuiz}
      onStartNeedsPractice={() => startQuiz(undefined, "needs_practice")}
      onStartAllQuestions={() => startQuiz(undefined, "all")}
      onStartExam={startExam}
      onStartConcepts={() => { setView("concepts"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
      masteredQuestionIds={masteredQuestionIds}
      questionPerformance={questionPerformance}
      studyProgress={studyProgress}
      onStartDomainReview={(domain) => startQuiz(domain, "needs_practice")}
      onOpenMistakes={() => setView("mistakes")}
      onStartDueReview={() => startReview(
        (item) => Boolean(item.nextReviewAt) && new Date(item.nextReviewAt!) <= new Date(),
        "Due review",
      )}
      onStartMasteredReview={startMasteredReview}
    />
  );
}
