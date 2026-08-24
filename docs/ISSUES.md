# Bilinen Eksikler ve Hata Kayıtları

> Kaynak: 2026-08-24 tarihli tam depo incelemesi. Öncelik: P0 fonksiyonel hata · P1 parite/tutarlılık · P2 güvenlik/temizlik · P3 doküman.
> Kural: Bir madde düzeltildiğinde `[x]` işaretlenir; karar gerektiriyorsa DECISIONS'a not düşülür.

## P0 — Fonksiyonel hatalar

- [x] **I-001 — `/api/auth/refresh` rotası sunucuda yok.**
  UI sessiz token yenileme yapıyor (`packages/ui/src/api.ts:12`) ama `packages/server/src/http.ts` içinde böyle bir rota tanımlı değil. Sonuç: her istekte 404 → refresh her zaman başarısız → Supabase access token süresi (~1 sa) dolunca kullanıcı oturumdan düşer. Commit 79332a1'in sunucu tarafı hiç yazılmamış.
- [x] **I-002 — `ConfigStore.load()` `triggers` alanını geri yüklemez.**
  `packages/server/src/config.ts:42-45` yalnızca `schedules` ve `roles` okur. `feedbackAdded` tetikleyicisi dosyaya yazılıyor ama restart sonrası sessizce varsayılana (kapalı) dönüyor.
- [x] **I-014 — Ayarlar > PAT oluşturma sunucu sözleşmesiyle uyumsuz (kırık).**
  `Settings.tsx` `{ name }` gönderiyor, sunucu `{ label }` bekliyor (http.ts:497) → anahtar adı hep "anahtar". Ayrıca yanıtın `res.apiKey` alanını okuyor; sunucu `{ key }` döner → yeni anahtar ekranda HİÇ gösterilemez, `relay_active_key` akışı kopuk. Tablo `{ name, keyPrefix }` beklerken sunucu `{ label }` döner → Ad/Ön Ek kolonları boş. PAT temelli bulut kurulumun kalbi burası; acilen düzeltilmeli.
- [x] **I-017 — "Hesabı Sil" sahte.**
  Sunucuda hesap silme endpoint'i yok; buton yalnızca localStorage temizleyip sayfayı yeniliyor (Settings.tsx:123-127). KVKK/GDPR açısından da sorun.

## P1 — Store paritesi / tutarlılık

- [x] **I-003 — `PgStore.nextAction` JSON Store ile paritesiz.**
  `store.pg.ts:474-542`: `kb_onboard` adımı hiç yok, `relatedContext` (ilişkili görevler + son planlar) ve `analyze_task` yorumu pakete gömülmüyor. `STORE=db` modunda worker deneyimi zayıflar; smoke test yalnızca JSON store'u kapsıyor.
- [x] **I-004 — `PgStore.updateTask` imzası `IStore` sözleşmesinden sapyor.**
  3. opsiyonel parametre (`removeAttachmentId`) arayüzde yok (packages/shared/src/index.ts:235).
- [x] **I-005 — `PgStore.requestRun/runCycleSafe` ölü kod.**
  Scheduler sorumluluğu `Scheduler` sınıfında; store'da bu metodların yeri yok (store.pg.ts:99-108).
- [ ] **I-006 — Smoke test yalnızca JSON store'u doğruluyor.** PgStore için eşdeğer bir parite testi yok.

## P2 — Güvenlik / temizlik

- [x] **I-007 — Kodda gizli proje değerleri hardcoded.**
  Supabase URL + anon key fallback'leri: `http.ts:448-449`, `api/index.ts:12-14`; `.env.example` gerçek proje değerleriyle dolu. Anon key public olsa da gerçek değer repoda durmamalı; fallback'ler env'e taşınmalı.
- [x] **I-008 — `Access-Control-Allow-Origin: *`.**
  `http.ts:64` — Bearer/PAT kimlik doğrulamasıyla birlikte token sızıntısında her origin'in API'yi kullanabilmesini kolaylaştırır. Bilinen origin listesi veya en azından üretimde kısıtlanmalı.
- [x] **I-009 — Render içinde side effect.**
  `App.tsx:100` korunan sayfa yönlendirmesi render gövdesinde `window.location.hash` mutate ediyor; useEffect'e taşınmalı.
- [x] **I-010 — Küçük kod temizliği.** Board.tsx:7 iki import aynı satırda; `openDrawerFor`/`openDrawer` tanım sırası karışık.
- [x] **I-018 — Settings'te `mcpConfigFor` ölü kod (lokal stdio config üreticisi).**
  Guide/Landing uzak `https://relay-mcp.com/mcp` promptu üretir; Settings'teki lokal üretici hiç çağrılmıyor. İki farklı kurulum anlatısı karışıyor — bulut-first tekileştirilmeli.
- [x] **I-019 — Roller "Temizle" butonu yanlış gövde gönderiyor** (`{roles:{}}`) — zod strip sayesinde kazara çalışıyor; düzelt.

## P3 — Dokümantasyon drift

- [x] **I-011 — README "10 MCP aracı" diyor, gerçekte daha fazla kayıtlı** → tablo 15 araca (whoami dahil) güncellendi.
- [x] **I-012 — README sayfa tablosu eksik:** Guide, Schedule, Login/Register, Portal eklendi.
- [x] **I-013 — ROADMAP güncel değil:** v0.11 bölümü eklendi; auth maddesi kapanmış durumda not edildi.

## UI/UX — Yeniden tasarım ihtiyacı (kullanıcı kaydı)

> **2026-08-24 GÜNCELLEME: Frontend v2 sıfırdan yazıldı (PRODUCT.md + DESIGN.md sözleşmesiyle).** Emoji ikonografi → stroke ikon seti; inline-style kartlar → tek token tabanlı tasarım sistemi; alert() → toast; native dialog + odak yönetimi; ⌘K paleti; landing ürün-kanıtı düzenine çekildi. Aşağıdaki liste bir sonraki polish turlarının girdisi olarak durur.

> **Kullanıcı değerlendirmesi: mevcut UI/UX tatmin edici değil, oldukça eksik. Bu bölüm bir sonraki büyük işin girdisidir.**

- Görsel dil ve bileşen kalitesi: inline style yoğunluğu yüksek (Board.tsx boyunca), tasarım token kullanımı tutarsız; kart/diyalog kalabalığı.
- Bilgi mimarisi: pano tek ekranda çok şey taşıyor; görev→plan zinciri ilişkisi ilk bakışta anlaşılmıyor; boş durumlar zayıf.
- Eksik işlevsel UI: plan diff/karşılaştırma görünümü, audit akışına UI, worker/scheduler durum izleme (kilitler, tetiklenen cycle'lar), portal yönetim ekranı derinliği, bildirim yok.
- Erişilebilirlik/klavye: odak yönetimi, dialog trap, kısayollar neredeyse yok.
- Aksiyon geri bildirimi: uzun süreçli işler (ajan çalışıyor, plan sürüyor) için canlı ilerleme hissi yok; 4 sn polling tek mekanizma.

## Düzeltme Planı v2 (2026-08-24, mimari netlesti)

Mimari karar (kullanici): **Relay saf uzak MCP sunucusudur** (relay-mcp.com/mcp). Ajanlar kendi CLI oturumlarindan MCP istemcisi olarak baglanir; uygulama HICBIR CLI'i spawn etmez. Supabase zaten bagli (DB + Auth). Login icin yeni OAuth GEREKMEZ; ajan/baglanti kimligi PAT uzerinden guclenir.

### Sonuc: kapsam disi
- [x] **Scheduler + headless worker spawn uretim kapsami disina cikarildi** (scheduler.ts, config roles/triggers, /relay-schedule spawn akisi). Yerel deneysel kullanim icin env bayragi arkinda durur (`RELAY_ENABLE_WORKERS=1`); bulutta hicbir kosulda calismaz. DECISIONS'a D-024 olarak yazilacak; silme karari sonraki fazda.
- Bu kapsamdisilikle birlikte `next_action` dongusu değişmeden kalır: is dağıtımı artık kullanıcının KENDİ ajan oturumunun döngüsüdür (ajan next_action'u cagirir, talimati uygular).

### Faz 0 — Canlıyı engelleyen P0'lar — ✅ 2026-08-24 tamamlandı
- [x] I-001 `/api/auth/refresh` uygula (Supabase refresh grant).
- [x] I-002 ConfigStore triggers persist.
- [x] I-007 Hardcoded anahtarları kaldır; yalnızca env.

### Faz 1 — relay-mcp.com üretim sertleştirmesi (MCP-first) — ✅ 2026-08-24 tamamlandı
- [x] Ekler PgStore'da DB'ye (bytea, `0004_attachment_files.sql`) — Storage bucket yerine daha basit ve serverless-güvenli çözüm.
- [x] Owner bağlama: `ActorCtx.actorId` ile damga + filtre; PAT'lar `owner_id` ile hesaba bağlandı.
- [x] CORS origin allowlist + localhost Origin dogrulamasi.
- [x] I-003..I-005 PgStore paritesi + olu kod temizligi.
- [x] `/mcp` uretim davranisi: 401 + WWW-Authenticate + IP rate limit; PRM dokumu; initialize/tools/list acik (AX).
- [x] `whoami` MCP araci (15. arac).
- [x] /api/health'e depo tipi + surum.

### Faz 2 — Otomatik kurulum (`relay connect`) — hedef CANLI sunucu
- [ ] `relay connect [agent] --remote https://relay-mcp.com --key-env RELAY_KEY`: CLI tespiti + dogru formatta config yazimi (backup + dry-run + drift kontrolu; vsync/mcpup deseni). Stdio yerel secenek olarak kalir; varsayilan uzak HTTP.
- [ ] Token asla duz metin yazilmaz: Codex `bearer_token_env_var`, OpenCode `{env:VAR}`, Claude `${VAR}` endireksiyonu.
- [ ] Ayarlar sayfasi: kopyala rehberinin yanina tek satirlik `npx relay connect ...` uretimi.
- [ ] PAT guclendirme: kapsam (read/write), dondurme (rotate), son kullanim kaydi; audit satirlarina aktor kimligi.

### Faz 3 — Protokol ve UX ilerisi
- [x] RFC 9728 PRM dokumu (`/.well-known/oauth-protected-resource`) — Faz 1'de devreye alindi; tam OAuth akisi istege bagli faz.
- [ ] report_result'a diff ozeti + onay ekraninda diff goruntuleme.
- [ ] SSE/WebSocket canli akis (polling'in yerine).
