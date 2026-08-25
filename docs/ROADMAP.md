## v0.12 — Kimlik katmanı: cihaz-akışı + OAuth 2.1 AS + Kurulum Disiplini (2026-08-25)

- ✅ **Faz A — anahtarsız bağlanma**: `auth_login`/`auth_poll` MCP araçları; ajan tarayıcı onay URL'i üretir (`/#/connect/<code>`), onayda tek kullanımlık hesaba-bound PAT döner (0005 handshake tablosu, 10 dk TTL). Setup promptu artık anahtar şartı koşmuyor.
- ✅ **Faz B — OAuth 2.1 AS**: ES256 access JWT (aud-bound) + JWKS, açık DCR (redirect_uri https/loopback kısıtlı), `/authorize` consent sayfası (login gömülü), `/token` code+refresh grant'ları, rotasyon + reuse'te aile iptali, PRM `authorization_servers` dolumu → Claude Code/Cursor native "Authenticate" akışı hazır.
- ✅ **Kurulum Kapanış Disiplini (D-028)**: Erken token yasak listesi + 2 adımlı katı beyaz liste kapanış yönergesi (test/script/whoami yasak; doğrudan header ekleme + skill indirme).
- ✅ **Global Skill ve Birleşik Komut Ailesi (D-029)**: Antigravity skill hedefi `~/.gemini/config/skills/relay/SKILL.md` (global scope); `SKILL.md` ve `commands/relay.md` birleşik super-skill olarak `/relay`, `/relay-prepare`, `/relay-status`, `/relay-schedule`, `/relay-model` akışlarını tek dosyada kapsar.
- ✅ **`relay connect` CLI ve Güvenli Env İndirection (D-030)**: `npx relay connect [agent] [--key-env VAR]` tek satırda otomatik MCP konfig birleştirme (.bak yedekli) ve global skill yazımı; UI tek tık kopyalama butonları.
- ✅ **Canlı SSE Pano Senkronizasyonu & Diff Görüntüleyici & KB Sağlığı (D-031)**: `GET /api/events` SSE akışı + canlı yeşil rozet; Markdown/Diff satır renklendirmeli (`+`/`-`/`@@`) `FormattedContent` bileşeni; `.relay/kb` doluluk oranları ve eksik belge uyarıları.
- ✅ **Web Arayüzünden Tek Tıkla IDE Bağlantısı (Deep Links) ve Konfigürasyon İndirme (D-032)**: Cursor (`cursor://`) ve Windsurf (`windsurf://`) tek tıkla doğrudan aç/ekle butonları; `mcp.json` / `config.toml` doğrudan dosya indirme aksiyonları.
- ✅ **Atomik Onboarding (`prepare_project`), Hibrit KB Hafıza ve Çoklu Komut Keşfi (D-033)**: 8 izin yerine 1 onayda tüm projeyi ve 7 KB belgesini oluşturan atomik MCP aracı; DB+FS hibrit hafıza; Portal ilk yükleme görsel düzeltmesi; Antigravity ve IDE'lerde 5 ayrı slash komutunun otomatik tamamlanması.
- ✅ **Sıfır-Bilgi Gizliliği (Zero-Knowledge) Yerel Proje Hafızası (`.relay/memory/`) ve IDE Entegrasyonu (D-034)**: Proje mimarisinin merkezi DB'de değil, yalnızca yerel repoda tutulması; modal içinde Cursor/VS Code tek tıkla açma derin bağlantıları ve `/relay-prepare this` çalıştırma rehberi.
- ✅ `/mcp` doğrulama üçlüsü: PAT ‖ Relay JWT ‖ Supabase session; Ayarlar'da "Bağlı uygulamalar" (iptal dahil).
- ✅ Smoke'a uçtan uca OAuth E2E'si: DCR→onay→code exchange→JWT'li MCP çağrısı→rotasyon+reuse iptali.

## v0.11 — Uretim sertlestirmesi: sahiplik, DB ekleri, protokol uyumu (2026-08-24)

- ✅ **Faz 0 P0'lar kapandi**: `/api/auth/refresh` rota eklendi (sessiz token yenileme artik calisir); ConfigStore `triggers` persist; hardcoded Supabase degerleri koddan silindi (yalnizca env).
- ✅ **PAT ekranı onarıldı**: Ayarlar `{label}` gonderir, yanitin `key` alanini okur, listede `keyPrefix` + `label` gosterir; yeni anahtar `relay_active_key` akisina baglandi.
- ✅ **Sahiplik (ActorCtx)**: REST ve HTTP-MCP istekleri hesaba/PAT sahibine baglanir; store damga + filtre yapar. Yerel mod davranisi degismedi.
- ✅ **Ekler DB'de**: PgStore `attachment_files` (bytea, `0004`) — Vercel efemer FS veri kaybi kapatildi.
- ✅ **Guvenlik**: CORS allowlist (`RELAY_CORS_ORIGINS`), localhost Origin dogrulamasi, `/mcp` 401+WWW-Authenticate+rate limit, PRM dokumu (`/.well-known/oauth-protected-resource`), gercek hesap silme ucu (`DELETE /api/auth/me`, PAT'larla birlikte).
- ✅ **PgStore paritesi**: nextAction'a kb_onboard + relatedContext + analyze_task paketi geldi; olü kod temizligi; updateTask imzasi IStore ile ayni.
- ✅ **whoami MCP araci** (15. arac): ajan kurulum sonrasi baglanti/hesap teyidi.
- ✅ **D-024**: scheduler/spawn uretim kapsami disi (`RELAY_ENABLE_WORKERS=1` yerel deneysel bayrak).

- ✅ **Frontend v2 — sıfırdan tasarım sistemi** ("sıcak verimli", koyu-öncelikli; PRODUCT.md + DESIGN.md sözleşmesi): OKLCH token seti, emoji yerine 30'luk stroke ikon seti, native `<dialog>` modalları (odak tuzağı + Esc), ⌘K komut paleti, toast bildirimleri (alert() kaldırıldı), durum pill'leri, iskelet/boş-durum dili, landing ürün-kanıtı düzenine çekildi (pipeline şeması + etkileşimli demo). Sıfır yeni bağımlılık; fontlar sistem stack (0 ağ isteği); CSS 33KB → 7.1KB gzip.

## v0.10 — Portal v2, zamanlama sayfasi, stabilite (paralel ajan batch'i)

- ✅ Portal v2: kategori etiketleri, Ctrl+V ekran goruntusu yapistirma, surukle-birak ekleme
- ✅ Bagimsiz Zamanlama sayfasi (#/schedule) + korumali view listesi
- ✅ Global ErrorBoundary (App.tsx icinde) - beyaz ekran riski kapandi
- ✅ MCP handshake: token'siz ilk temasta cokcetmeyen rehber mesaj (initialize/tools/list her zaman acik)
- ✅ Antigravity SKILL.md repo icine gomuldu
- ✅ Segmented proje filtre cubugu; cikis/hesap silme Ayarlar altina tasindi

## v0.9 — Supabase calisma zamani hazir + RLS & Guvenlik Sertlestirmesi (2026-08-24)

- ✅ **Asenkron IStore & Tam Parite**: `Store` ve `PgStore` birebir ayni asenkron `IStore` sozlesmesini gerceklestirir; `STORE=db` tum MCP ve REST uclarinda calisir.
- ✅ **Supabase Veritabani & RLS**: `0001_init.sql`, `0002_runtime_columns.sql`, `0003_security_and_rls.sql` migration'lari Supabase projesine uygulandi; `api_keys` tablosu, `owner_id` ve RLS politikalari aktif.
- ✅ **Guvenlik Sertlestirmesi**: `POST /mcp` rotasina Bearer/PAT auth korumasi, `/api/hooks/:slug` fail-closed kontrolu, rate-limit Map temizleyicisi, `trust proxy` destegi.
- ✅ **Tip Guvenligi & UI**: Supabase types (`database.types.ts`) guncellendi; UI Vite chunk import uyarisi temizlendi; `LockSchema` entegrasyonu tamamlandi.

## v0.7 — Komut ailesi + token ekonomisi (2026-08-23 tamamlandı)

- ✅ **Komut ailesi**: /relay · /relay-status · /relay-schedule · /relay-model (md/toml/prompts kopyalarıyla); Ayarlar + Landing'de tanıtım
- ✅ **Rol/model komutu**: get_relay_config + set_role MCP araçları; config.json roles; scheduler iki dalgada rolleri kullanır; varsayılan = /relay'i yazdığın CLI/model
- ✅ **Token ekonomisi**: MCP çıktıları kompakt JSON; list_tasks body önizlemesi (400kr); analyze_task 8K / kb_put 100K cap
- ✅ **UI**: detay çekmecesi → merkezî geniş kart; proje KB dropdown → 'Hafıza' modal; tıklanabilir proje kartı

## v0.6 — Zamanlayıcı, kilitler, roller (2026-08-23 tamamlandı)

- ✅ **/relay-schedule**: serbest metin zamanlaması (`every day at 10am`, `pzt-cuma 09:00-17:00`, `weekends 11am`); Ayarlar'dan yönetim
- ✅ **Sunucu içi zamanlayıcı**: tetiklenince işi olan projeler için PARALEL worker spawn — proje başına 1 agent (task başına agent yasak)
- ✅ **İki dalga**: planner rolü önce (plan/kb/replan), bitince apply rolü; roller config.json'dan opsiyonel ayrılır (farklı ajan/model)
- ✅ **TTL'li proje kilidi**: kilitli projeler next_action'dan atlanır → çift /relay güvenli
- ✅ **Frontend düzeltmeleri**: koyu temada monokrom beyaz + büyütülmüş logolar, tıklanabilir proje kartı, light kontrast iyileştirmeleri

# ROADMAP — Durum ve Eksikler

> Kural: Her anlamlı iş bitiminde bu dosya güncellenir. ✅ tamam, 🚧 kısmi, ⬜ yapılmadı.
> "Neden" soruları için `docs/DECISIONS.md`'e bak.

## v0.5 — Hafıza, ekler, logolar (2026-08-23 tamamlandı)

- ✅ **Proje Bilgi Tabanı**: repoda `.relay/kb/*.md` (overview/stack/structure/screens/flows/conventions/glossary); `kb_get/kb_put` araçları; `kb_onboard` aksiyonu; `structure.md` hız referans katmanı; UI'da KB editörü
- ✅ **Doğrulama Sözleşmesi**: retrieve → verify → act; "KB'de yok ≠ kodda yok"; zorunlu Doğrulama bölümü; kendini iyileştiren RAG döngüsü (bulgunu kb_put ile geri yaz)
- ✅ **Görev ekleri**: disk tabanlı (`attachments/<taskId>/`), REST yükle/sun/sil, UI çoklu dosya + thumbnail + Drawer galerisi, ajan paketlerinde mutlak yol (Read ile görüntü açma), `analyze_task` yorum önbelleği
- ✅ **Gerçek marka logoları**: simpleicons SVG'leri gömülü (offline), registry `logoFile`, Ayarlar grid + Landing şeridi
- ✅ **/relay paralel orkestrasyon**: proje başına 1 worker, hepsi paralel (task başına agent yasak)

## v0.4 — Relay markalaşması + Frontend v3 (2026-08-23 tamamlandı)

- ✅ **Relay rebrand**: paketler `@relay/*`, sunucu adı `relay`, env `RELAY_*`, komut `/relay` (eski `/myupdates` alias), UI markası; klasör/veri yolu korundu
- ✅ **Ajan Kayıt Defteri** (`agentRegistry.ts`): 7 araç (Claude Code, Cursor, OpenCode, Codex, Antigravity, Windsurf, Copilot CLI); Ayarlar registry'den dinamik render
- ✅ **Cursor + Antigravity /relay dosyaları** (`.cursor/commands/*.md`, Gemini-soyu `.toml`)
- ✅ **Frontend v3**: boş-hash 404 fix, light/dark tema sistemi (toggle + localStorage + flash yok), DetailDrawer (görev + tüm plan zinciri + sonuç tek ekranda), Ayarlar logo-grid accordion tasarımı
- ✅ **Perf**: polling'de veri değişmediyse re-render atlanıyor

## v0.3 — Orkestrasyon katmanı (2026-08-23 tamamlandı)

- ✅ **`overview` aracı**: proje başına kompakt sayaçlar (context ekonomisi)
- ✅ **`next_action` aracı**: önceliklendirilmiş tek iş paketi (`continue_work → apply → replan → plan → done`); `projectId` filtresiyle per-proje worker desteği
- ✅ **/myupdates komutu**: tek komutta tam döngü; `commands/myupdates.md` kaynak + Claude Code / OpenCode / Codex kurulum kopyaları; Ayarlar sayfasında kopyala-butonlu rehber
- ✅ Orchestrator→worker modeli: proje başına headless worker (cwd=repoPath), sıralı çalışma
- ✅ Zincir kuralı: superseded planlar açık iş sayılmaz; uçtaki failed/rejected yeniden iş çıkar
- ✅ Canlı tur: gerçek feedback → MCP ile plan → insan onayı → claim → implement → report_result döngüsü ürünün kendisinde koştu (delete-onay diyaloğu + kart genişleme bu yolla geliştirildi)

## v0.2 — Platform dönüşümü (2026-08-23 tamamlandı)

- ✅ **Projeler**: ad/açıklama/lokal repo yolu; kart görünümü + istatistikler; cascade silme
- ✅ **Görevler (feedback-first)**: proje altına ham feedback; `source` alanı ileride whatsapp/widget için hazır
- ✅ **Esnek bölümlü planlar** (`sections[]`): AI başlıkları kendisi belirliyor; UI bölüm bölüm düzenleme
- ✅ **Red döngüsü**: sebep zorunlu → `rejectionReason` kaydı → ajan okur → `supersedesPlanId` ile yeni taslak; eski sürüm arşivde
- ✅ **Onay kapısı v2**: REST üzerinden `in_progress` engellendi (yalnızca `claim_task`)
- ✅ **MCP 8 araç**: list_projects/add_project/list_tasks/add_task/submit_plan/list_plans/claim_task/report_result; `list_tasks` yanıtına proje+repoPath gömülü
- ✅ **UI platform kabuğu**: Landing / Projeler / Pano (proje filtresi) / Ayarlar; hash router; navbar + sunucu sağlık göstergesi
- ✅ **Ayarlar sayfası**: gerçek serverRoot/dataDir ile 5 ajana kopyala-hazır MCP config üretimi (`/api/meta`)
- ✅ **v0.1 → v0.2 otomatik migrasyon** (notlar → Genel Proje görevleri; sabit alanlar → bölümler)
- ✅ Smoke test büyütüldü: red-sebep + revizyon zinciri + REST in_progress koruması dahil tam yaşam döngüsü

## v0.1 — MVP (2026-08-22)

- ✅ Monorepo, JSON depo (atomik + mtime çok süreç tazeliği), stdio+HTTP MCP, REST API,
  üç sütunlu pano, uçtan uya smoke test, dokümantasyon altyapısı

## Sıradaki adımlar (öncelik sırasıyla)

1. 🚧 **Gerçek ajanla canlı tur** — ürünün kendisi üzerinde koştu (2 görev uçtan uca tamamlandı); sıra farklı ajanların (Cursor/Codex/Antigravity) bağlanıp `/myupdates` ile sürülmesinde.
2. ⬜ **Feedback kanalları** — widget/embed (butonla hata bildirimi) ve WhatsApp webhook girişi; hepsi `add_task(source=...)` üzerine biner.
3. ⬜ **Schedule (ajan tarafı)** — periyodik çalışan oturum: her saat `/myupdates` mantığını koşturur.
4. ⬜ **GitHub entegrasyonu** — repo URL alanı, clone/sync, PR linki report_result'a ekleme.
5. ⬜ **HTTP ucuna auth** — paylaşılan token; localhost dışına kapatma.
6. ⬜ **Üyelik/kullanıcı sistemi** — çok kullanıcıya açılışta auth + proje sahipliği.
7. ⬜ **Test katmanı** — smoke'i Vitest'e taşıma + store birim testleri.
8. ⬜ **SQLite seçeneği** — Store arayüzü korunarak takas (eşzamanlılık artarsa).
9. ⬜ **Bildirimler** — plan hazır/tamamlandı durumunda web push veya e-posta.

## Bilinen sınırlamalar (bilinçli kabul edilmiş)

- **Lost-update penceresi:** İki sürecin milisaniye aralığında üst üste yazması (D-005). MVP ölçeğinde ihmal edilebilir.
- **Auth yok:** REST ve HTTP MCP açık; makineyi dinler. Ağ paylaşımı öncesi madde 5 zorunlu.
- **Plan içerik düzenlemesi yalnızca draft/rejected'da:** Onaydan sonra değişiklik için geri çekme gerekir (onayın anlamı korunuyor).
- **UI polling (4 sn):** WebSocket/SSE yok; lokal tek kullanıcıda yeterli.
- **repoPath doğrulaması yok:** Sunucu yolun var olduğunu kontrol etmez; ajan claim'de yol yoksa kullanıcıya sorar.

## Sürüm notları

- 0.2.0 (2026-08-23): Platform dönüşümü — projeler, feedback-first görevler, bölümlü planlar, red-revizyon döngüsü, landing/settings sayfaları.
- 0.1.0 (2026-08-22): İlk çalışan MVP.
