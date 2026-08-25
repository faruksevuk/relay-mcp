# Karar Kayıtları (DECISIONS)

Bu dosya, projedeki önemli mimari/ürün kararlarını **bağlam + gerekçe** ile kaydeder. Amaç: sonraki AI'lar ve insanlar "neden böyle?" sorusunu koda bakarak değil, buraya bakarak cevaplasın. Bir karar tersine çevrilirse kayıt silinmez; üzerine "Güncelleme" notu düşülür.

Format (ADR-lite): **Bağlam / Karar / Gerekçe / Alternatifler / Sonuçlar**

---

## D-001 — MCP sunucusu mimarisi (ajandan sunucuya, sunucu ajandan)

**Bağlam:** Not → plan → onay → uygulama hattında ajanlara iş nasıl iletilir? İki seçenek vardı: (a) uygulamamız ajanları headless CLI'dan sürer (`claude -p`, `codex exec`...), (b) uygulamamız MCP sunucusu olur, ajanlar istemci olarak bağlanır.

**Karar:** (b) MCP sunucusu. Uygulama araç sunar (`claim_task`, `submit_plan`...), ajan kendi ritminde çeker.

**Gerekçe:** Her ajanın CLI'ı farklı; MCP ortak dil. Ajan başına adapter yazmak yerine tek sunucu beş ajana yetiyor. Kontrol tersine döner: "kim çalıştırdı" derdi yok. Ayrıca insan zaten ajanla etkileşimde (planlatırken/uygulatarken); ayrı bir sürücü katmanı gereksiz karmaşıklık.

**Alternatifler:** Headless sürücü (reddedildi: N ajan × N CLI farkı = bakım yükü; ileride "otomatik dispatch" özelliği olarak EKLENEBİLİR — bkz. ROADMAP).

**Sonuçlar:** Ajan davranışı tool açıklamalarıyla yönlendirilir; sunucu ajanı zorlayamaz (insan onayı `claim_task` içinde zorunlu kılınarak telafi edildi).

---

## D-002 — Dil: TypeScript/Node (Python değil)

**Bağlam:** Resmi MCP SDK'ları hem TS hem Python (FastMCP) olgun durumda.

**Karar:** TypeScript/Node, npm workspaces monorepo.

**Gerekçe:** Web UI zorunluydu; UI zaten JS olacak. Tek dil → paylaşılan tipler (Zod şeması hem MCP tool input şeması hem REST doğrulaması hem UI tipi). TS SDK referans implementasyon; dağıtım `node` komutuyla her ajan config'ine doğal oturuyor (`npx` uyumlu).

**Alternatifler:** Python/FastMCP — server yazımı daha zarif ama proje iki dilli olurdu, tipler paylaşılıamazdı.

**Sonuçlar:** Tüm repo ESM + NodeNext; Node ≥ 20 şartı.

---

## D-003 — Planı kim üretir? Bağlı ajan üretir (sunucu LLM çağırmaz)

**Bağlam:** Dağınık notun yapılandırılmış plana dönüşmesi için bir akıl gerekli. Sunucu kendi LLM API anahtarıyla mı plansın, bağlı coding ajanı mı?

**Karar:** Bağlı ajan. Akış: `list_notes` → ajan notu okur → `submit_plan` ile yapılandırılmış taslak gönderir.

**Gerekçe:** Sıfır ek API anahtarı/maliyet; planı üreten zaten kodu yazacak ajan olduğu için bağlam (repo bilgisi) elinde; "hangi dosyalar etkilenecek" gibi alanları gerçekçi doldurabilir.

**Alternatifler:** Sunucu tarafında LLM planlayıcı (ertelendi: anahtar yönetimi + maliyet + bağlam sorunu; ROADMAP'te opsiyon).

**Sonuçlar:** Plan kalitesi ajana bağlı; insan incelemesi bu yüzden zorunlu adım.

---

## D-004 — İnsan onayı zorunlu ve `claim_task` içinde teknik olarak dayatılmış

**Bağlam:** Projenin varlık sebebi: ajanın kötü anlaşılmış notu yanlış uygulamasını engellemek.

**Karar:** Plan `draft` olarak doğar; yalnızca insan (REST/UI) `approved` yapabilir; `claim_task` yalnızca `approved` planda çalışır ve durumu `in_progress`e çeker.

**Gerekçe:** Kuralı sadece dokümanda bırakmak yeterli değil; ihlali protokol seviyesinde imkânsız kılmak gerekiyor.

**Sonuçlar:** Smoke testte "onaysız claim reddedilir" senaryosu kalıcı regresyon testidir.

---

## D-005 — Depo: JSON dosyası + mtime tabanlı çok süreç tazeliği

**Bağlam:** `serve` (REST/UI) ve `mcp` (stdio) ayrı süreçler olarak aynı veriye çalışmalı. SQLite mı, JSON mu?

**Karar:** Tek JSON dosya (`<data>/store.json`), atomik yazma (tmp+rename). Her süreç bellekte tutar; her public işlemden önce dosyanın mtime'ına bakılıp değişmişse yeniden yüklenir (`Store.ensureFresh`).

**Gerekçe:** MVP ölçeğinde (yüzlerce kayıt) JSON yeterli, sıfır native bağımlılık (Windows'ta derleme derdi yok), insan okuyabilir/hata ayıklayabilir. mtime kontrolü sayesinde smoke testte kanıtlanan gerçek senaryo çalışır: REST süreci stdio sürecinin yazdığını görür.

**Alternatifler:** SQLite/better-sqlite3 (reddedildi: native modül riski; kabul edilir yol: Store sınıfı arayüzü korunarak ileride takas — ROADMAP).

**Sonuçlar/Sınırlar:** İki sürecin milisaniye aralığında üst üste yazması halinde son yazan kazanır (lost-update penceresi). MVP için kabul edildi; eşzamanlılık artarsa SQLite'a geçilecek.

---

## D-006 — Durum makinesi tasarımı

**Karar:** Not: `new → planned → archived`. Plan: `draft → approved → in_progress → done`; yan yollar: `draft→rejected`, `rejected→draft|approved`, `approved→draft` (geri çekme), `failed→draft|approved` (yeniden deneme), `done` terminali.

**Gerekçe:** Geri çekme yolları insan hatasına tolerans için; `failed`'ın kapanmaması yeniden deneme döngüsünü destekler; `done`'ın geri dönmemesi tamamlanan işin kazara yeniden açılmasını engeller.

**Sonuçlar:** Tablo `shared` paketinde tek kaynak; UI butonları ve REST geçiş ucu bu tabloya göre davranır.

---

## D-007 — Zod v3 klasik API (v4 subpath değil)

**Bağlam:** `@modelcontextprotocol/sdk@1.x` peer: `zod ^3.25 || ^4`. SDK'nın `registerTool` girdi şeması ZodRawShape bekler.

**Karar:** `zod@^3.25`, klasik `import { z } from "zod"`.

**Gerekçe:** Stabil 1.x hattıyla en geniş uyum; v3 API'sinde `.shape` erişimi tool şemalarını `PlanInputSchema.shape` gibi doğrudan paylaşmayı sağlıyor.

**Sonuçlar:** SDK 2.x'e çıkılırsa bu karar gözden geçirilecek.

---

## D-008 — Çift transport: stdio + stateless Streamable HTTP

**Karar:** Ajanlar iki şekilde bağlanabilir: subprocess stdio (`ai-update-mcp mcp`) veya `serve` sürecinin `POST /mcp` ucu (stateless: istek başına yeni transport+server).

**Gerekçe:** stdio tüm yerel ajanların standart yolu; HTTP ise URL alanı olan istemciler (Antigravity `serverUrl`, Codex `url`) ve uzak kullanım için. Stateless tercih edildi çünkü oturum yönetimi olmadan ölçekleme/yeniden başlatma sorunsuz.

**Sonuçlar:** HTTP ucu şu an kimlik doğrulamasızdır → sadece localhost kullanımına yönelik (bkz. ROADMAP güvenlik maddesi).

---

## D-009 — Express 5 + statik UI servis; tek port

**Karar:** `serve` tek portta (3777) REST + `/mcp` + üretilmiş UI dist'ini servis eder. Geliştirmede Vite dev sunucusu proxy ile aynı backend'e bağlanır.

**Gerekçe:** Kurulum ve kullanım sadeliği: tek komut, tek adres. Express bilindik; SPA fallback route-pattern yerine middleware ile yazıldı (Express 5 path-to-regexp değişikliği `"*"` desenini bozduğu için — bu tuzak bilinçli atlandı).

---

## D-010 — Dokümantasyon disiplini ve dil

**Karar:** README + AGENTS.md + docs/DECISIONS.md + docs/ROADMAP.md dörtlüsü ürünün parçasıdır. Dokümantasyon dili Türkçe (ASCII güvenli), kod tanımlayıcıları ve MCP tool açıklamaları İngilizce (ajan uyumluluğu).

**Gerekçe:** Proje sahibinin açık gereksinimi: hedefler, yapılanlar, eksikler ve gerekçeler sonraki AI'lar/insanlar için izlenebilir olmalı. Tool açıklamalarının İngilizce olması farklı ajanların talimat uyumunu artırır.

---

# v0.2 — Platform dönüşümü

## D-011 — Not'tan Proje+Görev modeline; feedback-first tasarım

**Bağlam:** v0.1'de notlar globaldi. Ürünün geleceği platform: projeler (A, B...), her projenin reposu, müşteri feedback'leri (ileride WhatsApp/widget ile otomatik akacak) proje altına düşecek.

**Karar:** Yeni varlıklar: `Project` (ad, açıklama, repoPath) ve `Task` (projectId'li ham feedback; `source: manual|widget|whatsapp|...`). Eski `Note` kaldırıldı.

**Gerekçe:** Ajanın işe başlarken "hangi repo" bilmesi gerekir; feedback'in kaynağını ayırt etmek otomatik kanallar için şart. Source enum'u serbest string olarak bırakıldı ki yeni kanallar şema değişikliği olmadan eklenebilsin.

**Sonuçlar:** v0.1 store.json otomatik migrasyonla yüklenir (tüm eski notlar tek bir "Genel Proje" altına taşınır; steps/criteria bölümlere dönüştürülür).

## D-012 — Plan gövdesi esnek bölümler (`sections[]`)

**Bağlam:** Sabit alanlı plan (steps/acceptanceCriteria) AI'ın anlatımını zorluyordu; kullanıcı "daha kısa/uzun/karmaşık, daha fazla bölüm" istiyordu.

**Karar:** Plan = `summary` + `sections: [{title, body}]`. Başlıkları AI kendisi belirler (örn. Gelen Feedback / Anlamlandırma / Çözüm Yaklaşımı / Riskler). UI dinamik render + bölüm bölüm düzenleme.

**Gerekçe:** Görev tipine göre yapı değişebilir; sabit şablon bu çeşitliliği karşılamaz. Bölüm yapısı markdown'dan daha okunur ve düzenlenebilir.

## D-013 — Red döngüsü: sebep zorunlu + her revizyon yeni kayıt

**Karar:** `rejected` geçişi sebep gerektirir (REST ve store seviyesinde zorunlu). Reddedilen plan arşivde kalır; ajan `list_plans(status=rejected)` ile sebebi okur, `submit_plan(supersedesPlanId=...)` ile YENİ taslak verir. `supersedesPlanId` yalnızca rejected/failed plana işaret edebilir.

**Gerekçe:** Kullanıcının net isteği: red sebebini verecek, AI tekrardan planlayacak. Sürüm kaydı tutmak hem karşılaştırma hem öğrenme sağlar; tek-kayıt revizyon geçmişi yok ederdi.

**Sonuçlar:** Görev kartında zincir görülebilir (`revizyon` etiketi).

## D-014 — Onay kapısı güçlendirildi: REST `in_progress`'e geçemez

**Karar:** `in_progress` geçişi yalnızca ajanın `claim_task` aracıyla olur; REST transition ucu bu değeri reddeder.

**Gerekçe:** v0.1'de insan yanlışlıkla REST ile in_progress'e çekebilirdi. Durum makinesinde kim ne yapabilir ayrımı netleşti: insan = draft/approved/rejected/draft'a dönüş; ajan = in_progress/done/failed.

## D-015 — UI çok sayfalı platform kabuğu; hash router

**Karar:** Landing (#/) + Projeler + Pano (+proje filtresi) + Ayarlar sayfaları; sıfır bağımlılıklı hash router (`#/board/:id`). Ayarlar sayfası `/api/meta`'dan gerçek serverRoot/dataDir alıp 5 ajana özel kopyala-hazır config üretir.

**Gerekçe:** Kullanıcı platform algısı istedi: landing, proje yönetimi, ilk kurulumdan sonra görünen kurulum rehberi. react-router gibi bağımlılık eklemeye değer görülmedi; hash router statik SPA servis ile en sorunsuz çalışır.

**Sonuçlar:** Üyelik/auth bilinçli olarak yok (tek lokal kullanıcı); ileri faz.

## D-016 — Repo bağlama ilk fazda yalnızca lokal yol

**Karar:** `Project.repoPath` tek alan; GitHub URL/klonlama otomasyonu sonraki faz (ROADMAP).

**Gerekçe:** claim_task yanıtındaki repoPath'i ajan doğrudan çalışma dizini olarak kullanabilir; GitHub entegrasyonunun asıl maliyeti klon/sync/gizli bilgi yönetiminde.

---

# v0.3 — Orkestrasyon katmanı

## D-017 — Beyin sunucuda: `overview` + `next_action` ile context ekonomisi

**Bağlam:** Tek ajan çok projeyi tek oturumda yönetirse context şişer ve karışır. Ayrıca akışı sürmek için her seferinde kullanıcıdan adım adım komut almak gerekiyordu ("/myupdates gibi tek komut olsun" talebi).

**Karar:** İki yeni araç:
- `overview`: proje başına yalnızca sayaçlar (içerik yüklemez).
- `next_action(projectId?)`: sunucu önceliklendirmesiyle TEK iş paketi — `continue_work → apply → replan → plan → done` sırasıyla. Ajan bu aracı döngüde çağırır, talimatı uygular.

Orkestrasyon protokolü `/myupdates` komut dosyasıdır (`commands/myupdates.md`, üç ajana aynı içerik): orchestrator overview okur → iş olan proje başına ayrı worker oturumu açar (headless, **cwd=repoPath**) → worker next_action döngüsünde işi tüketir.

**Gerekçe:** Durum zaten diskte bizde; ajanın planını tutmak yerine "sıradaki iş" dağıtımı yapmak hem izolasyonu hem az context'i garantiler. Worker'ın ayrı süreç ve repo dizininde olması şarttır — native subagent'lar parent cwd'sini paylaşır, oysa hedef repolar farklıdır.

**Alternatifler:** Native subagent kullanımı (reddedildi: cwd paylaşımı farklı repolara dokunmayı zorlaştırır); sunucu tarafında headless süreç spawn etme (reddedildi: orkestrasyon kullanıcı agent'ına ait kalır, sunucu saf veri/kural katmanı kalır).

**Sonuçlar:** Reddedilen/başarısız plan zinciri kuralı netleşti: bir kez üstlenilen (`supersedesPlanId` ile hedeflenmiş) plan açık iş değildir; en uçtaki failed/rejected kayıt yeniden iş çıkarılır. Smoke test bu kuralı korur.

---

# v0.4 - Relay markalasmasi + Frontend v3

## D-018 - Urun adi: Relay (eski ad: ai-update-mcp)

**Karar:** Urun adi **Relay**; paketler @relay/*; sunucu adi relay (serverInfo/meta); env degiskenleri RELAY_DATA_DIR/RELAY_PORT; komut /relay. Eski /myupdates dosyalari tek satirlik yonlendirme alias olarak birakildi. Klasor yolu ve mevcut store.json verisi bilinclli olarak degismedi.

**Gerekce:** Relay, feedbacki koda aktaran role metaforudur; kisa, protokolden bagimsiz, komutla ayni kelime (/relay).

## D-019 - Ajan Kayit Defteri + Frontend v3

**Karar:** packages/shared/src/agentRegistry.ts - her ajann {id,name,icon,mcpFormat,mcpConfigPath,commandFormat?,commandPath?,headlessCmd?} kaydi; Ayarlar sayfasi bu registryden logo-grid + accordion render eder. FE: bos-hash 404 fix, light/dark tema token setleri + navbar toggle (localStorage), kart tiklamasini DetailDrawera tasiyan detay gorunumu, pollingde veri degismemisse re-render atlayan perf guard.

**Gerekce:** Yeni ajan eklemek Settingste if/else buyutmek yerine tek kayittir. Detay ihtiyaci inline expandin otesine gecti; tema tercihi ilk boyamadan once uygulanir (flash yok).

---

# v0.6

## D-020 - Zamanlayici sunucuda, orkestrasyon iki dalga

**Karar:** relay serve icine cron-lite: schedules config.jsonda, parseSchedule serbest metni gun/saat listesine cevirir. Tetiklenince iki dalga: planner rolleri once (plan/kb_onboard/replan), bitince applier rolleri (apply). Her proje icin 1 worker; task basina agent YASAK.

**Gerekce:** Kullanicinin hizi talebi + ayni projede paralel ajanlar birbirini bozar; farkli projeler izoledir. Roller config.json ile opsiyonel: tanimliysa planner guclu modelde apply ucuz modelde kosabilir.

## D-021 - Paralel /relay guvenligi: TTLli proje kilidi

**Karar:** acquireLock(projectId,TTL=90dk) token doner; next_action kilitli projeleri atlar; lock uzerinden ikinci /relay bos kalir. TTL coken workerin kilidini otomatik dusurur.

**Gerekce:** Task seviyesi status etiketleri apply tarafini zaten korur ama planlama asamasinda iki taze agent ayni goreve girebilir; proje granular kilit kullanici kuralini birebir kodlar.

---

# v0.9 - Supabase / Postgres Entegrasyonu + Guvenlik ve Tip Sertlestirmesi

## D-022 - Asenkron IStore Arayuzu ve Store / PgStore Birebir Uyumu

**Karar:** `Store` (JSON dosyasi) ve `PgStore` (Supabase / Postgres), `@relay/shared` icindeki tekil ve asenkron `IStore` arayuzunu implement eder. Tum `http.ts`, `mcp.ts` ve `scheduler.ts` cagrilari `await` ile calisir.

**Gerekce:** `STORE=db` secildiginde tum REST API, MCP stdio/HTTP ve scheduler rotalari hicbir degisiklik gerekmeden sorunsuz calisir. `project.lock` Zod semasina eklenerek dosya yuklemesinde kilit bilgisinin silinmesi onlendi.

## D-026 — Cihaz-akisi hesap baglama (Faz A, 2026-08-24)

**Karar:** Kurulum artik API anahtari gerektirmez. Anahtarsiz ajan `auth_login` aracini cagirir; sunucu tek-kullanimlik kod uretip `/#/connect/<code>` onay sayfasini verir. Insan taraycida Relay (Supabase) hesabiyla girip onaylar; ajan `auth_poll` ile bekleyip hesaba-bound PAT alir ve kendi config'ine yazar. Handshake'ler Postgres'te (`0005`, 10 dk TTL, tek kullanim); `/mcp` kapisi `auth_login/auth_poll`'u kimliksiz allowlist'te tutar.

## D-027 — Gercek OAuth 2.1 yetkilendirme sunucusu (Faz B, 2026-08-24)

**Karar:** Relay, kendi AS'ini barindirir: ES256 imzali kisa-omurlu access JWT (`aud=https://relay-mcp.com/mcp`, RFC 8707), donen refresh tokenlari aile bazinda rotasyonlu (reuse tespitinde tum aile iptal), PKCE-S256 zorunlu, acik DCR (redirect_uri yalniz https veya localhost loopback), tek kapsam `relay:use`. Uclar: `/.well-known/oauth-authorization-server` + `/jwks.json` + `/api/oauth/register|token|client|authorize/approve`; PRM'nin `authorization_servers` alani dolduruldu boylece Claude Code/Cursor native "Authenticate" akisini kesfeder. `/mcp` dogrulamasi `PAT || Relay JWT || Supabase session` kabul eder; issuer sabittir (`RELAY_PUBLIC_ORIGIN`) — preview ortamlarda OAuth devre disi, PAT/cihaz akisi gecerli. Onay ucu tarayici oturumu VEYA hesaba-bound PAT kabul eder (E2E programatik onay icin).

## D-023 - HTTP MCP ve REST Guvenlik Sertlestirmesi

**Karar:** `POST /mcp` rotasina `authRequired=true` durumunda Bearer token / PAT (`rk_...`) zorunlulugu eklendi. `/api/hooks/:slug` genel webhook'u `HOOK_SECRET` yoksa fail-closed calisir. IP tabanli rate-limit Map'leri periyodik TTL temizleyicisi ile bellek sizintisina karsi korumaya alindi. Supabase veritabanina `0003_security_and_rls.sql` ile RLS politikalari uygulandi.

## D-024 — Relay uretimde saf MCP sunucusudur; CLI spawn etmez (2026-08-24)

**Karar:** Uretim modeli netlesti: ajanlar relay-mcp.com/mcp'ye kendi CLI oturumlarindan baglanir; sunucu HICBIR headless CLI spawn etmez. Scheduler + worker spawn uretim kapsamindan cikarildi; yerel deneysel kullanim icin acikca `RELAY_ENABLE_WORKERS=1` gerekir (bulutta hicbir kosulda acilmaz). Is dagitimi kullanici ajaninin `next_action` dongusundedir — bu, D-001/D-003'teki ozgun tasarıma donustur.

**Sonuclar:** /relay-schedule ve /relay-model komutlari yalnizca workers modunda anlam tasir; bulutta config roles/triggers uyku modundadir.

## D-025 — Coklu-kullanici sahipligi, DB ekleri ve protokol sertlestirmesi (2026-08-24)

**Karar:**
1. **Sahiplik:** Dogrulanmis her istek bir `ActorCtx.actorId` tasir (Supabase JWT kullanici'si ya da PAT'in `owner_id`'si). Store katmani kayitlari bu kimlikle damgalar ve listeleri sahiplige gore filtreler. Yerel modda actorId tanimsizdir, tum veri gorunur kalir.
2. **Ekler:** PgStore ek icerigini diskten degil `attachment_files` (bytea) tablosunda saklar (`0004_attachment_files.sql`) — serverless FS efemerliginden bagimsiz.
3. **CORS/Origin:** ACAO yildizi kaldirildi; yalnizca `RELAY_CORS_ORIGINS` allowlist'i doluysa eslesen origin aciklanir. localhost'ta capraz-Origin istekleri 403 (DNS rebinding).
4. **MCP protokol uyumu:** kimliksiz tool cagrisi artik RFC 6750/9728 uyumlu `401 + WWW-Authenticate` doner (mesaj metni kurulum rehberi tasimaya devam eder); `/.well-known/oauth-protected-resource` yayinda. Tam OAuth akisi PAT yeterli olmadiginda faz olarak degerlendirilecek — kullanici login'i icin YENI auth sistemi gereksiz (Supabase mevcut).

---

## D-028 — Kurulum Kapanış Turu Disiplini ve Katı Beyaz Liste (2026-08-25)

**Bağlam:** Ajanlar kurulum kapanışında JSON/TOML yapılandırmasını düzenlerken güvenli olsun diye `node -e` scriptleri koşturuyor ve "whoami ile doğrula" yönergesi nedeniyle gereksiz test scriptleri, endpoint yoklamaları ve curl istekleri devreye giriyordu (11 gereksiz komuta varan gecikme).

**Karar:** Kurulum kapanış turu kesin bir **katı beyaz liste** haline getirildi.
1. Kapanışta YALNIZCA 2 işlem serbesttir: (a) config dosyasına Authorization header satırını ekle, (b) skill dosyasını indirip kaydet.
2. Test komutları koşmak, `node -e`/python/shell scripti yazıp çalıştırmak, `whoami` veya endpoint yoklamak, başka dosyalara dokunmak KESİNLİKLE YASAKLANDI.
3. Erken token ağırlığı prensibiyle yasaklar hem prompt'un en başında hem de kapanış talimatı öncesinde tekrarlandı.
4. Bitiş cümlesi doğrudan `'Relay bağlı ✅'` olarak kilitlendi.

---

## D-029 — Global Skill Hedefi ve Birleşik Komut Ailesi (Unified Super-Skill) (2026-08-25)

**Bağlam:** Kurulum promptu Antigravity için göreli `.agents/skills/relay/SKILL.md` (proje-özel) yoluna yazıyordu; bu nedenle başka projelerde veya yeni oturumlarda `/relay` görünmüyordu. Ayrıca sadece tek dosya indirildiği için `/relay-prepare`, `/relay-status`, `/relay-schedule` alt komutları istemcilere ulaşmıyordu.

**Karar:**
1. Antigravity skill hedef yolu kesin olarak kullanıcı-global dizinine çekildi: `~/.gemini/config/skills/relay/SKILL.md`. Böylece tüm projelerdeki oturumlarda `/relay` anında keşfedilir.
2. `SKILL.md` ve `commands/relay.md`, tek bir **Birleşik Komut Ailesi (Unified Super-Skill)** olarak yeniden yapılandırıldı: `/relay`, `/relay-prepare`, `/relay-status`, `/relay-schedule`, `/relay-model` akışları tek dosya indirmeyle modele öğretildi.

---

## D-030 — `relay connect` CLI Otomasyonu ve Güvenli Env İndirection (`--key-env`) (2026-08-25)

**Bağlam:** Ajan sohbetine prompt yapıştırarak kurulum yapmak insan etkileşimi gerektiriyor ve modellerin JSON/TOML yapılandırmasını tahrif etme riski taşıyordu. Ayrıca API anahtarlarının düz metin olarak dosyalarda saklanması güvenlik açığı oluşturuyordu.

**Karar:**
1. `relay connect [agent]` komutu eklendi: Terminalden tek satırla (`npx relay connect antigravity`, `npx relay connect cursor` vb.) çalışır; mevcut MCP konfigürasyonlarını (JSON/TOML) `.bak` yedeği alarak güvenle birleştirir ve global skill dosyasını ilgili dizine yazar.
2. `--key-env <VAR>` desteği getirildi: PAT anahtarı düz metin yazılmak yerine `headers: { Authorization: "Bearer ${RELAY_API_KEY}" }` (Codex'te `bearer_token_env_var`, OpenCode'da `${env:VAR}`) olarak endireksiyon ile kaydedilir.
3. Web arayüzünde (Settings, Guide, Landing) tek-satır CLI kopyalama butonu ve env kılavuzu sunuldu.

---

## D-031 — Canlı SSE Senkronizasyonu, İnteraktif Diff/Kod Görüntüleyici ve KB Sağlık Görünürlüğü (2026-08-25)

**Bağlam:** Panonun 4 saniyede bir polling yapması gecikmeye ve gereksiz HTTP trafiğine yol açıyordu; plan ve sonuçlardaki markdown/kod/diff çıktıları düz metin olarak sunulduğundan insan onayında değişiklikleri okumak zordu; ayrıca projelerin `.relay/kb` hafıza durumunun doluluk ve sağlık oranı panoda görünmüyordu.

**Karar:**
1. **Server-Sent Events (SSE) Live Sync:** Sunucuya hafif olay dağıtıcısı (`events.ts`) ve `GET /api/events` uç noktası eklendi. REST ve MCP üzerinden gerçekleşen her mutasyonda (yeni plan, claim, görev tamamlama, KB güncelleme) olay fırlatılır; web panosu anında tetiklenir, canlı yeşil rozet ve ajan bildirim toast'ları gösterilir.
2. **İnteraktif Diff & Kod Görüntüleyici (`FormattedContent.tsx`):** Planlarda ve sonuçlarda yer alan `diff` blokları renkli GitHub tarzı satırlarla (`+` yeşil, `-` kırmızı, `@@` mavi), diğer kod blokları ise dil etiketi ve kopyalama butonuyla formatlanarak sunulur.
3. **`.relay/kb` Sağlık ve Doluluk Görünürlüğü:** Proje listesinde `.relay/kb` doluluk durumu rozet olarak gösterilir; `KbModal` içinde doluluk yüzdesi (`5/7 hazır`), eksik anahtar uyarıları ve "Düzenle / Önizle" çift modlu görünüm desteği sağlandı; `report_result` adımında ajanın self-healing KB kontratı pekiştirildi.

---

## D-032 — Web Arayüzünden Tek Tıkla IDE Bağlantısı (Deep Links) ve Konfigürasyon İndirme (2026-08-25)

**Bağlam:** Ajan sohbeti içinden dosya düzenletmek (in-chat setup) modellerin kendi konfigürasyonlarını düzenlerken gecikmesine ve hataya düşmesine neden oluyordu. Kullanıcının hiçbir komut yazmadan tek tıkla editörüne Relay MCP'sini ekleyebilmesi gerekiyordu.

**Karar:**
1. **IDE Deep Links Entegrasyonu (`getAgentDeepLink`):** Cursor ve Windsurf için standart derin bağlantı protokolleri (`cursor://anysphere.cursor-deeplink/mcp/install?name=relay&config=...` ve `windsurf://...`) üretildi. Web arayüzünde (Settings, Guide, Landing) tek tıkla doğrudan ilgili masaüstü uygulamasını tetikleyen butonlar sunuldu.
2. **Doğrudan Konfigürasyon İndirme (`downloadAgentConfigFile`):** Seçilen ajanın formatına göre (`mcp.json` veya `config.toml`) API anahtarı ve endpoint'i içeren hazır dosya tarayıcıdan tek tıkla indirilebilir hale getirildi.
3. **Hiyerarşik Kurulum Akışı:** Kurulum arayüzü 3 net kademeye ayrıldı: (1) Tek Tıkla IDE'ye Ekle / Dosya İndir, (2) Terminalden Tek Satır CLI (`npx relay connect`), (3) Manuel JSON / Sohbet Promptu (katlanabilir).

---

## D-033 — Atomik Onboarding (`prepare_project`), Hibrit KB Hafıza Depolama ve Çoklu Slash Komut Keşfi (2026-08-25)

**Bağlam:**
1. `/relay-prepare` çalışırken ajanın `add_project` ve 7 ayrı `kb_put` çağrısı yapması, IDE içinde kullanıcıya 8 kez ayrı onay penceresi çıkartarak sürtünmeye yol açıyordu.
2. `kb_put` ve `kbList` yalnızca sunucunun yerel dosya sistemine (`fs.existsSync`) baktığı için uzak sunucu / web arayüzünde repo diskte bulunmadığında hafıza "%0 hazır" veya boş görünüyordu.
3. Portal sayfasında açılışta `loading` durumu olmadığından API yanıtı gelene kadar birkaç saniye kırmızı "Portal bulunamadı" hatası yanıp sönüyordu.
4. Antigravity ve IDE'lerde yalnızca `~/.gemini/config/skills/relay` dizini yazıldığından `/relay-prepare`, `/relay-status`, `/relay-schedule`, `/relay-model` slash komutları autocomplete menüsünde görünmüyordu.

**Karar:**
1. **Atomik Batch Onboarding (`prepare_project`):** `prepare_project({ name, repoPath, docs })` MCP aracı eklendi. Ajan projenin keşfini tamamladıktan sonra tek bir araç çağrısıyla projeyi kaydeder ve 7 KB belgesini tek onayda sisteme yazar (8 izin yerine 1 izin).
2. **Hibrit KB Hafıza Depolama (DB + FS Fallback):** `kbWrite`, `kbList`, `kbRead` işlevleri hem DB'ye (JSON store `project.kb` / PostgreSQL) yazar hem de yerel dosya sistemi varsa diskteki `.relay/kb/*.md` dosyalarına yazar. Web arayüzü ve uzak sunucularda repo diskte olmasa bile hafıza eksiksiz ve anında okunur.
3. **Portal Yükleme Durumu İyileştirmesi:** `PortalPage.tsx` bileşenine `loading` durumu eklendi; meta verisi yüklenirken şık bir yükleniyor durumu gösterilir, yalnızca kesin 404 durumunda hata mesajı verilir.
4. **Çoklu Global Skill/Komut Kaydı (`installAgentCommands`):** `relay connect` komutu tüm 5 ana komutu (`/relay`, `/relay-prepare`, `/relay-status`, `/relay-schedule`, `/relay-model`) ilgili IDE'lerin global skill/command dizinlerine ayrı ayrı kaydeder; IDE'lerde `/` yazıldığında tüm komutlar otomatik tamamlamada listelenir.

---

## D-034 — Sıfır-Bilgi Gizliliği (Zero-Knowledge) Yerel Proje Hafızası (`.relay/memory/`) ve IDE Entegrasyonu (2026-08-25)

**Bağlam:** Projenin iş mantığı, mimarisi, akışları ve özel domain kuralları fikri mülkiyet (IP) açısından en hassas verilerdir. Bu verilerin merkezi SaaS veritabanında depolanması güvenlik ve gizlilik endişesi yaratır. Ayrıca hafızanın doğrudan projenin kendi Git reposunda bulunması, ekiple versiyonlanması ve diskten okunması en doğal geliştirici deneyimidir.

**Karar:**
1. **Local-First & Zero-Knowledge Mimarisi:** Proje hafızası (`overview`, `stack`, `structure`, `screens`, `flows`, `conventions`, `glossary`) merkezi DB'de tutulmaz; doğrudan ilgili projenin yerel Git reposundaki `<repoPath>/.relay/memory/*.md` dosyalarında barınır.
2. **`kb` → `relay-project-memory` İsimlendirme Evrimi:** "KB" kısaltması yerine modern ve anlaşılır **"🧠 Proje Hafızası (Project Memory)"** terimine geçildi; `.relay/kb` geriye dönük uyumlu olarak desteklenmeye devam eder.
3. **Web Panosu IDE Entegrasyonu (`KbModal` / `MemoryModal`):** Proje hafızası modalı güncellendi:
   - 🔒 Sıfır-bilgi gizlilik garantisi ve açıklaması sunuldu.
   - Yerel dosya yoluna tek tıkla kopyalama ve **"🚀 Cursor'da Aç"** (`cursor://file/.../.relay/memory`) / **"VS Code'da Aç"** derin bağlantıları eklendi.
   - Ajanın hafızayı sıfırdan oluşturması için tek satırlık `/relay-prepare this` komut kopyalayıcısı sağlandı.









