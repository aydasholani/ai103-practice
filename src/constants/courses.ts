import { AI103_COURSE_URL, AI103_STUDY_GUIDE_URL, DOMAIN_META, questionLearnUrl } from "./domains";
import type { Question, QuestionFormat } from "../types/quiz";

export type CourseDomain = { short: string; tone?: string; learnUrl?: string };

export type Course = {
  id: string;
  label: string;
  title: string;
  provider: string;
  questionsPath: string;
  conceptBankPath?: string;
  defaultQuestionFormat?: QuestionFormat;
  domains?: Record<string, CourseDomain>;
  coverageNote?: string;
  resources?: { label: string; url: string }[];
  questionLearnUrl?: (question: Question) => string;
  exam?: {
    count: number;
    minutes: number;
    domainWeights?: Record<string, number>;
  };
};

export const COURSES: readonly Course[] = [
  {
    id: "ai-103",
    label: "AI-103",
    title: "Azure AI Apps and Agents Developer Associate",
    provider: "Microsoft Azure",
    questionsPath: "questions.json",
    conceptBankPath: "concept-bank.json",
    domains: DOMAIN_META,
    coverageNote: "Based on the April 2026 skills outline",
    resources: [
      { label: "AI-103 course", url: AI103_COURSE_URL },
      { label: "Official study guide", url: AI103_STUDY_GUIDE_URL },
    ],
    questionLearnUrl,
    exam: {
      count: 60,
      minutes: 100,
      domainWeights: {
        "Plan and manage an Azure AI solution": 17,
        "Implement generative AI and agentic solutions": 20,
        "Implement computer vision solutions": 8,
        "Implement text analysis solutions": 7,
        "Implement information extraction solutions": 8,
      },
    },
  },
  {
    id: "dp-600",
    label: "DP-600",
    title: "Fabric Analytics Engineer Associate",
    provider: "Microsoft Fabric",
    questionsPath: "courses/dp-600/questions.json",
    conceptBankPath: "courses/dp-600/concept-bank.json",
    defaultQuestionFormat: "graded",
    domains: {
      "Maintain a data analytics solution": { short: "Maintain analytics", tone: "violet" },
      "Prepare data": { short: "Prepare data", tone: "blue" },
      "Implement and manage semantic models": { short: "Semantic models", tone: "green" },
    },
    coverageNote: "Skills outline from October 2026",
    resources: [
      { label: "DP-600 certification", url: "https://learn.microsoft.com/en-us/credentials/certifications/fabric-analytics-engineer-associate/" },
      { label: "Official study guide", url: "https://learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/dp-600" },
    ],
    questionLearnUrl: ({ subcategory }) =>
      `https://learn.microsoft.com/en-us/search/?terms=${encodeURIComponent(`Microsoft Fabric ${subcategory}`)}`,
    exam: {
      count: 40,
      minutes: 100,
      domainWeights: {
        "Maintain a data analytics solution": 11,
        "Prepare data": 18,
        "Implement and manage semantic models": 11,
      },
    },
  },
];
