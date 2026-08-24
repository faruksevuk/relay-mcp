export function Badge({ status, labels }: { status: string; labels: Record<string, string> }) {
  return (
    <span className={`badge b-${status}`}>
      <span className="dot" aria-hidden="true" />
      {labels[status] ?? status}
    </span>
  );
}
