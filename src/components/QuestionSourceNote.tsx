import type { Question } from "../types/quiz";

export function QuestionSourceNote({ question }: { question: Question }) {
  const { sourceNote, sourceReferences } = question;
  if (!sourceReferences?.length) {
    return sourceNote ? <p className="subtle">{sourceNote}</p> : null;
  }

  return (
    <aside className="community-notes open-note disputed">
      <strong>Source needs verification</strong>
      {sourceNote && <p>{sourceNote}</p>}
      <ul>
        {sourceReferences.map(({ label, url }) => (
          <li key={url}><a className="learn-link" href={url} target="_blank" rel="noreferrer">{label} ↗</a></li>
        ))}
      </ul>
    </aside>
  );
}
