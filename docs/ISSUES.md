# Bilinen Eksikler ve Hata Kayıtları

> Kaynak: 2026-08-24 tarihli tam depo incelemesi. Öncelik: P0 fonksiyonel hata · P1 parite/tutarlılık · P2 güvenlik/temizlik · P3 doküman.
> Kural: Bir madde düzeltildiğinde `[x]` işaretlenir; karar gerektiriyorsa DECISIONS'a not düşülür.

## P0 — Fonksiyonel hatalar

- [ ] **I-001 — `/api/auth/refresh` rotası sunucuda yok.**
  UI sessiz token yenileme yapıyor (`packages/ui/src/api.ts:12`) ama `packages/server/src/http.ts` içinde böyle bir rota tanımlı değil. Sonuç: her istekte 404 → refresh her zaman başarısız → Supabase access token süresi (~1 sa) dolunca kullanıcı oturumdan düşer. Commit 79332a1'in sunucu tarafı hiç yazılmamış.
- [ ] **I-002 — `ConfigStore.load()` `triggers` alanını geri yüklemez.**
  `packages/server/src/config.ts:42-45` yalnızca `schedules` ve `roles` okur. `feedbackAdded` tetikleyicisi dosyaya yazılıyor ama restart sonrası sessizce varsayılana (kapalı) dönüyor.

## P1 — Store paritesi / tutarlılık

- [ ] **I-003 — `PgStore.nextAction` JSON Store ile paritesiz.**
  `store.pg.ts:474-542`: `kb_onboard` adımı hiç yok, `relatedContext` (ilişkili görevler + son planlar) ve `analyze_task` yorumu pakete gömülmüyor. `STORE=db` modunda worker deneyimi zayıflar; smoke test yalnızca JSON store'u kapsıyor.
- [ ] **I-004 — `PgStore.updateTask` imzası `IStore` sözleşmesinden sapyor.**
  3. opsiyonel parametre (`removeAttachmentId`) arayüzde yok (packages/shared/src/index.ts:235).
- [ ] **I-005 — `PgStore.requestRun/runCycleSafe` ölü kod.**
  Scheduler sorumluluğu `Scheduler` sınıfında; store'da bu metodların yeri yok (store.pg.ts:99-108).
- [ ] **I-006 — Smoke test yalnızca JSON store'u doğruluyor.** PgStore için eşdeğer bir parite testi yok.

## P2 — Güvenlik / temizlik

- [ ] **I-007 — Kodda gizli proje değerleri hardcoded.**
  Supabase URL + anon key fallback'leri: `http.ts:448-449`, `api/index.ts:12-14`; `.env.example` gerçek proje değerleriyle dolu. Anon key public olsa da gerçek değer repoda durmamalı; fallback'ler env'e taşınmalı.
- [ ] **I-008 — `Access-Control-Allow-Origin: *`.**
  `http.ts:64` — Bearer/PAT kimlik doğrulamasıyla birlikte token sızıntısında her origin'in API'yi kullanabilmesini kolaylaştırır. Bilinen origin listesi veya en azından üretimde kısıtlanmalı.
- [ ] **I-009 — Render içinde side effect.**
  `App.tsx:100` korunan sayfa yönlendirmesi render gövdesinde `window.location.hash` mutate ediyor; useEffect'e taşınmalı.
- [ ] **I-010 — Küçük kod temizliği.** Board.tsx:7 iki import aynı satırda; `openDrawerFor`/`openDrawer` tanım sırası karışık.

## P3 — Dokümantasyon drift

- [ ] **I-011 — README "10 MCP aracı" diyor, gerçekte 14 kayıtlı** (smoke test de 14 bekliyor).
- [ ] **I-012 — README sayfa tablosu eksik:** Guide, Schedule, Login/Register, Portal sayfaları listede yok.
- [ ] **I-013 — ROADMAP güncel değil:** v0.9'da eklenen HTTP-MCP auth'a rağmen "HTTP ucuna auth" maddesi ⬜ duruyor; v0.10 üstündeki bölümler "Sıradaki adımlar" listesiyle senkron değil.

## UI/UX — Yeniden tasarım ihtiyacı (kullanıcı kaydı)

> **Kullanıcı değerlendirmesi: mevcut UI/UX tatmin edici değil, oldukça eksik. Bu bölüm bir sonraki büyük işin girdisidir.**

- Görsel dil ve bileşen kalitesi: inline style yoğunluğu yüksek (Board.tsx boyunca), tasarım token kullanımı tutarsız; kart/diyalog kalabalığı.
- Bilgi mimarisi: pano tek ekranda çok şey taşıyor; görev→plan zinciri ilişkisi ilk bakışta anlaşılmıyor; boş durumlar zayıf.
- Eksik işlevsel UI: plan diff/karşılaştırma görünümü, audit akışına UI, worker/scheduler durum izleme (kilitler, tetiklenen cycle'lar), portal yönetim ekranı derinliği, bildirim yok.
- Erişilebilirlik/klavye: odak yönetimi, dialog trap, kısayollar neredeyse yok.
- Aksiyon geri bildirimi: uzun süreçli işler (ajan çalışıyor, plan sürüyor) için canlı ilerleme hissi yok; 4 sn polling tek mekanizma.
