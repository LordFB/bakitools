import { IssueSet } from "@/lib/types";

export default function LegalStatus({ issues }: { issues: IssueSet }) {
  const errors = issues.errors ?? [];
  const warnings = issues.warnings ?? [];
  if (errors.length === 0 && warnings.length === 0) {
    return null;
  }
  return (
    <>
      {errors.length > 0 && (
        <div className="legal err">
          <h3>Verplichte gegevens ontbreken — label is niet wettelijk</h3>
          <ul>
            {errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div className="legal warn">
          <h3>Tips / optioneel</h3>
          <ul>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
