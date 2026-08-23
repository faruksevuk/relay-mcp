export function Badge({ status, labels }: { status: string; labels: Record<string, string> }) {
  return (
    <span className={`badge b-${status}`}>
      {labels[status] ?? status}
    </span>
  );
}
