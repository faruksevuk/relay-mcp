// Sayfalar arasi gecislerde anlik bos-ekran yerine son veriyi gostermek icin
// hafif modul-seviyesi onbellek. Polling zaten canli tutuyor; bu yalnizca ilk boyamayi hizlandirir.
const mem = new Map<string, unknown>();

export function setCached<T>(key: string, value: T): void {
  mem.set(key, value);
}

export function getCached<T>(key: string): T | undefined {
  return mem.has(key) ? (mem.get(key) as T) : undefined;
}
