# AGENTS.md — Bu Depoda Çalışan AI Ajanları İçin

Bu dosya, depoda kod değişikliği yapan her AI ajanının (ve yeni katılan insanın) ilk okuması gereken talimattır.

## Proje ne? (2 cümle)

`ai-update-mcp`, proje bazlı görev/feedback toplar; AI ajanları MCP üzerinden bu ham görevleri çekip bölümlü planlara dönüştürür, insan panodan onaylar, ajan onaylı planı ilgili projenin reposunda uygular. Ajanlar bu sunucuya **MCP istemcisi olarak** bağlanır: `list_tasks` (proje+repoPath gömülü) → `submit_plan` → onaydan sonra `claim_task` → `report_result`.

## Zorunlu okuma sırası

1. `README.md` — mimari, akış, sayfalar, araç listesi
2. `docs/DECISIONS.md` — **neyi neden böyle yaptığımız** (bir şeyi değiştirmeden önce buradaki kararı oku; kararı tersine çeviriyorsan kaydı güncelle, silme)
3. `docs/ROADMAP.md` — ne bitti, ne eksik (yaptığın işe göre güncelle)

## Komutlar

```powershell
npm install
npm run build   # shared → server → ui (bu sırada; server/ui, shared'in dist çıktısına bağımlı)
npm run smoke   # uçtan uya doğrulama — HER anlamlı değişiklikten sonra koş, geçmeden bitirme
```

Lint/tip denetimi ayrı script yok: `tsc --noEmit` zaten build adımlarında çalışıyor.

## Mimari kurallar (bozma)

- **Durum makinesi tek kaynak:** Plan durum geçişleri yalnızca `packages/shared/src/index.ts` → `PLAN_TRANSITIONS` içinde. Rol ayrımı: insan (REST/UI) `draft|approved|rejected` geçişleri yapar; ajan (MCP) `in_progress|done|failed`. REST ucu `in_progress`'i reddeder — bu onay kapısının ta kendisi, gevşetme (D-014).
- **Red sebebini boş bırakma:** `rejected` geçişi sebep gerektirir; ajan revizyonda `supersedesPlanId` kullanır ve yalnızca rejected/failed plana işaret edebilir (D-013).
- **Şema = sözleşme:** `ProjectSchema`, `TaskSchema`, `PlanSchema` hem MCP hem REST hem UI'da paylaşılıyor. Alan eklerken üç tarafı da güncelle; eski store.json geriye dönük yüklenebilsin (v0.1 migrasyonu `store.ts:migrateV1` gibi).
- **Depo katmanı:** Tüm veri erişimi `server/src/store.ts` içinden; handler'lar doğrudan `fs`'ye dokunmaz. mtime tazeliği (`ensureFresh`) çok süreçli kullanım için şart — kaldırma (D-005).
- **stdio modunda stdout yasak:** `mcp` komutu stdout'ta JSON-RPC konuşur; o yolda `console.log` yok, log için `console.error`.
- Hata modeli: iş kuralı hataları `StoreError(status)`; MCP handler `isError:true` metin, REST 4xx/5xx döner.
- UI tek sayfa uygulaması hash router kullanır (`src/router.ts`); react-router gibi bağımlılık ekleme (D-015). Ayarlar sayfasındaki config üretimi `/api/meta` verisine dayanır — meta alanı değişirse Settings'i senkronla.

## Kod konvansiyonları

- ESM (`"type": "module"`), NodeNext resolution, import'larda `.js` uzantısı (TS kaynakta bile).
- Zod **v3 klasik API** (`import { z } from "zod"`) — SDK 1.x peer uyumu için bilinçli tercih (D-007). v4 subpath'e geçme.
- Kullanıcıya görünen mesajlar (StoreError mesajları, UI metinleri) **Türkçe**, ama Türkçe karakter kullanmadan ASCII yazılır (derleme/terminal uyumu); tanımlayıcılar ve tool açıklamaları İngilizce.
- Gereksiz yorum yok; karmaşık *neden* içerirse yaz (ne değil).

## Ortam notları

- Windows + PowerShell. Kabukta `&&` yok → `cmd1; if ($?) { cmd2 }`.
- **PowerShell 5.1 `Invoke-RestMethod`/`Set-Content` UTF-8 göndermez/yazmaz** — API testi ve seed için Node script kullan (`scripts/seed-demo.mjs` gibi); dosya yazarken `Write` aracını kullan.
- Yollar JSON config örneklerinde düz eğik çizgiyle (`D:/repos/...`) yazılır.
- Varsayılan veri dizini `<cwd>/.data`; testler geçici dizin kullanır, repoya `.data` commit edilmez (.gitignore'da).

## Bir değişikliği tamamlarken

1. `npm run build && npm run smoke` yeşil.
2. Davranış/karar değiştiyse → `docs/DECISIONS.md` güncelle (yeni D-XXX ya da mevcut kaydın "Güncelleme" satırı).
3. Kapsam değiştiyse → `docs/ROADMAP.md`'de ilgili maddeyi ✅ yap veya yeni ⬜ ekle.
4. README'deki tablolar (MCP araçları, REST API) etkilendiyse senkronla.
