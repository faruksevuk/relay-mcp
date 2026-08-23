import { useEffect, useState } from "react";

export function useHashRoute(): string[] {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const clean = hash.replace(/^#\/?/, "");
  return clean.length ? clean.split("/").filter(Boolean) : [];
}

export function navigate(path: string): void {
  window.location.hash = path;
}
