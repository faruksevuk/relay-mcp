# Relay (relay-mcp.com)

Çoklu proje geliştirenler için **AI-Native Geri Bildirim ve Görev Orkestrasyon Platformu**:
Müşterilerden, kullanıcılardan ve ekipten gelen dağınık geri bildirimleri (hata bildirimleri, UI revizyonları, ekran görüntüleri) **projelere bağlı ham görevlerde** toplar. AI ajanları MCP protokolü üzerinden bu görevleri çekip, yerel kod ve hafıza ile anlamlandırarak **bölümlü, doğrulanmış planlara** dönüştürür; insan panodan onaylar; onaylanan planı ajan **doğrudan yerel repoda** uygular, testlerini koşar ve sonucu panoya yazar.

---

### 🔒 Sıfır-Bilgi Gizliliği (Zero-Knowledge Memory)
- **Kodunuz ve Mimariniz Güvende:** Projenizin kaynak kodları, mimari haritası ve iş mantığı Relay bulut veritabanında saklanmaz.
- **Yerel Git-Native Hafıza:** Her projenin hafızası doğrudan kendi reposundaki **`<repoPath>/.relay/memory/*.md`** (ve geriye dönük uyumlu `.relay/kb/`) dosyalarında yaşar ve Git ile versiyonlanır.

```
 Proje (A, B...) ── repo yolu tanımlı (Hafıza: .relay/memory/)
      ▲
      │ feedback düş (Pano, Müşteri Portalı /portal/:slug, Webhook API)
      ▼
[Görevler] ──ham──► AI: list_tasks → hafızayı + kodu oku → analyze_task → submit_plan
      ▼
[Planlar · İnceleme]  bölümlü plan: Gelen Feedback / Doğrulama / Çözüm Adımları / Test Planı
      │      düzenle · reddet(+sebep → AI supersedes ile yeni taslak) · sil · ONAYLA
      ▼
[Uygulama]  approved → ajan claim_task(repoPath ile) → kod yaz & test et → report_result
      ▼
[Tamamlananlar]  değişen dosyalar + test sonuçları panoda
```

> **Protokol Seviyesinde Onay Kapısı:** `claim_task` yalnızca insan tarafından panoda `approved` yapılmış planları kilitler ve ajana verir; REST üzerinden `in_progress`'e geçiş teknik olarak engellidir.

---

## Sayfalar

| Sayfa | Yol | İçerik |
|---|---|---|
| Landing | `#/` | Akış özeti, Sıfır-bilgi gizlilik mimarisi, interaktif demo, tek tıkla IDE kurulumu |
| Rehber | `#/guide` | Hepsi-bir-arada ajan kurulum promptu, playbook'lar, komut/araç referansı |
| Projeler | `#/projects` | Proje kartları (ad, repo yolu, hafıza durumu, IDE'de aç butonları), ekle/düzenle/sil |
| Pano | `#/board`, `#/board/:projeId` | Görevler · Planlar·İnceleme · Uygulama · Tamamlananlar; SSE canlı senkronizasyon |
| Zamanlama | `#/schedule` | Serbest metin zamanlama kuralları (yalnızca workers modunda çalışır — D-024) |
| Ayarlar | `#/settings` | Ajan kurulumları + tek tıkla derin bağlantılar + PAT yönetimi + audit günlüğü |
| Giriş/Kayıt | `#/login`, `#/register` | Supabase Auth (bulut modunda korumalı sayfalar için) |
| Müşteri Portalı | `#/portal/:slug` | Herkese açık feedback formu (kategori + ekran görüntüsü) |

## Depo yapısı

| Yol | Ne işe yarar |
|---|---|
| `packages/shared` | Zod şemaları + tipler + durum makinesi (`PLAN_TRANSITIONS`) |
| `packages/server` | MCP sunucusu (stdio + HTTP), REST API, JSON & Postgres depo, EventBus (SSE) |
| `packages/ui` | React SPA: landing / projeler / pano / ayarlar (hash router) |
| `scripts/smoke.mjs` | Uçtan uca test: proje→görev→plan→red(+sebep)→revizyon→onay→claim→sonuç |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Neyi neden böyle yaptık — ADR karar kayıtları (D-001 — D-034) |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Bitenler, eksikler, sıradakiler |
| [`docs/ISSUES.md`](docs/ISSUES.md) | Bilinen hata/eksik kayıtları (P0-P3) |
| [`AGENTS.md`](AGENTS.md) | Bu depoda çalışan AI ajanları için talimatlar |

## Hızlı Başlangıç

```powershell
cd D:\repos\ai-update-mcp
npm install
npm run build
npm start          # http://localhost:3777
npm run seed       # (isteğe bağlı) demo proje/görev/plan
```

İlk açılışta: **Projeler** sayfasından bir proje ekle → repo yolunu gir. Sonra **Ayarlar** sayfasından ajanını bağla veya terminalde `npx relay connect [agent]` çalıştır.

---

## MCP Araçları (18)

| Araç | İşlev |
|---|---|
| `prepare_project` | **Atomik Onboarding:** Projeyi kaydet ve 7 hafıza dokümanını tek seferde oluştur (1 onay) |
| `list_projects` | Projeler + repo yolları |
| `add_project` | Yeni proje kaydı (ad, açıklama, repoPath) |
| `list_tasks` | Ham görevler; her görevde proje bilgisi + repoPath gömülü |
| `add_task` | Yeni ham görev/feedback (source alanı portal/pano/api taşır) |
| `update_task` | Görev düzenle/arşivle; ek kaldırma |
| `submit_plan` | Bölümlü plan taslağı; `supersedesPlanId` ile revizyon zinciri |
| `list_plans` | Plan listesi; reddedilenlerde `rejectionReason` içerir |
| `claim_task` | Sadece `approved` planı alır → `in_progress`; plan+görev+proje döner |
| `report_result` | `in_progress` → `done/failed`; done ise görev otomatik tamamlanır |
| `overview` | Proje başına **sadece sayılar** — orchestrator context'i şişirmeden haritayı görür |
| `next_action` | Önceliklendirilmiş **tek iş paketi**; ajan döngüde bunu takip eder (`continue→apply→replan→kb_onboard→plan→done`) |
| `kb_get` / `kb_put` | Proje hafızasını oku/yaz (`.relay/memory`) — self-healing RAG |
| `analyze_task` | Görev yorumunu önbelleğe al (ekler ve kod incelemesi bir kez yapılır) |
| `get_relay_config` / `set_role` | Model ve rol atamalarını yönet |
| `whoami` | Kurulum sonrası bağlantı/hesap teyidi + iş özeti |
| `auth_login` | Tarayıcıdan hesap bağlama (cihaz-akışı): onay URL'i üretir |
| `auth_poll` | Bekleyen girişi yoklar; onayda tek kullanımlık PAT döner |

---

## Komutlar ve Orkestrasyon

| Komut | İşlev |
|---|---|
| `/relay` | Tam akış: ham feedback'i yorumla → doğrulanmış plan üret → onayla → repoda uygula |
| `/relay-prepare` | Projeyi analiz et + `.relay/memory/` hafızasını tek çağrıda kur (`prepare_project`) |
| `/relay-status` | Tüm projeler için anlık pano durum tablosu |
| `/relay-schedule` | Zamanlama yönetimi (workers modu) |
| `/relay-model` | Planner/apply ajan+model ataması |


Plan  :  draft ⇄ rejected(sebep zorunlu)      draft/rejected = düzenlenebilir
            draft ► approved ► in_progress ► done
               ▲         │            └► failed ► draft|approved
               └─────────┘        in_progress geçişi SADECE claim_task ile
```

Tek kaynak: `packages/shared/src/index.ts`.

## Geliştirme

```powershell
npm run build   # shared → server → ui
npm run smoke   # uçtan uya doğrulama — her anlamlı değişiklikten sonra
npm run seed    # demo veri (server çalışırken)
npm run dev:ui  # Vite dev (5173 → proxy 3777)
```

Veri: `<veri-dizini>/store.json` (atomik yazma; çok süreçte mtime tazeliği; v0.1 dosyası otomatik migrasyonla yüklenir).
