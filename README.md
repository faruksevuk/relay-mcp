# Relay

Proje bazlı görev orkestrasyon platformu: müşteri/memur feedback'lerini ve isteklerini **projelere bağlı ham görevlere** toplar; AI ajanları MCP üzerinden bu görevleri çekip **bölümlü, anlamlandırılmış planlara** dönüştürür; insan panodan onay verir; onaylanan planı ajan **ilgili projenin reposunda** uygular ve sonucu panoya geri yazır.

```
 Proje (A, B...) ── repo yolu tanımlı
      ▲
      │ feedback düş (şimdilik pano/API; ileride WhatsApp/widget otomatik)
      ▼
[Görevler] ──ham──► AI: list_tasks → projeyi+repoyu görür → submit_plan
      ▼
[Planlar · İnceleme]  bölümlü plan: Gelen Feedback / Anlamlandırma / Çözüm Yaklaşımı / ...
      │      düzenle · reddet(+sebep → AI supersedes ile yeni taslak) · sil · ONAYLA
      ▼
[Uygulama]  approved → ajan claim_task(repoPath ile) → kod → report_result
      ▼
[Tamamlananlar]  değişen dosyalar + test sonuçları panoda
```

Temil kural: **onay kapısı protokol seviyesinde** — `claim_task` yalnızca `approved` planda çalışır; REST üzerinden `in_progress`'e geçiş engellidir.

---

## Sayfalar

| Sayfa | Yol | İçerik |
|---|---|---|
| Landing | `#/` | Akış özeti, sunucu durumu, hızlı CTA'lar |
| Rehber | `#/guide` | Hepsi-bir-arada ajan kurulum promptu, playbook'lar, komut/araç referansı |
| Projeler | `#/projects` | Proje kartları (ad, açıklama, repo yolu, istatistikler), ekle/düzenle/sil |
| Pano | `#/board`, `#/board/:projeId` | Görevler · Planlar·İnceleme · Uygulama · Tamamlananlar; proje filtresi |
| Zamanlama | `#/schedule` | Serbest metin zamanlama kuralları (yalnızca workers modunda çalışır — D-024) |
| Ayarlar | `#/settings` | Ajan kurulum promptları + PAT yönetimi + audit günlüğü |
| Giriş/Kayıt | `#/login`, `#/register` | Supabase Auth (bulut modunda korumalı sayfalar için) |
| Müşteri Portalı | `#/portal/:slug` | Herkese açık feedback formu (kategori + ekran görüntüsü) |

## Depo yapısı

| Yol | Ne işe yarar |
|---|---|
| `packages/shared` | Zod şemaları + tipler + durum makinesi (`PLAN_TRANSITIONS`) |
| `packages/server` | MCP sunucusu (stdio + HTTP), REST API, JSON depo (v0.1→v0.2 migrasyonu dahil) |
| `packages/ui` | React SPA: landing / projeler / pano / ayarlar (hash router) |
| `scripts/smoke.mjs` | Uçtan uya test: proje→görev→plan→red(+sebep)→revizyon→onay→claim→sonuç |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Neyi neden böyle yaptık — karar kayıtları |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Bitenler, eksikler, sıradakiler (WhatsApp, schedule, GitHub...) |
| [`docs/ISSUES.md`](docs/ISSUES.md) | Bilinen hata/eksik kayıtları (P0-P3) + UI/UX iyileştirme girdileri |
| [`AGENTS.md`](AGENTS.md) | Bu depoda çalışan AI ajanları için talimatlar |

## Hızlı Başlangıç

```powershell
cd D:\repos\ai-update-mcp
npm install
npm run build
npm start          # http://localhost:3777
npm run seed       # (isteğe bağlı) demo proje/görev/plan
```

İlk açılışta: **Projeler** sayfasından bir proje ekle → repo yolunu gir. Sonra **Ayarlar** sayfasından ajanını bağla.

> Veri dizini varsayılan `<cwd>/.data`. Ajan config'lerinde her zaman açık `--data` kullan ki tüm süreçler aynı depoyu görsün. Ayarlar sayfası sana kendi makinene özel config bloklarını üretir.

---

## Ajan Bağlama (özet)

Ayarlar sayfasında kopyala-butonlu tam halleri var. Özet tablo:

| Ajan | Dosya / komut |
|---|---|
| Claude Code | `claude mcp add --scope user --transport http relay https://relay-mcp.com/mcp` (user scope — tüm projeler) |
| Cursor | `~/.cursor/mcp.json` (global) |
| Codex CLI | `~/.codex/config.toml` → `[mcp_servers.relay]` |
| OpenCode | `~/.config/opencode/opencode.json` (global) → `"mcp".relay` |
| Antigravity | `~/.gemini/config/mcp_config.json` (veya `.agents/mcp_config.json`) |

Hepsi uzak HTTP (`https://relay-mcp.com/mcp`); OAuth destekleyen istemcilerde anahtar gerekmez (Authenticate akışı), diğerlerinde Ayarlar'dan ürettiğin PAT header olarak girilir. Kurulum promptları kullanıcı-global kurar — her projede `/relay` çalışır.

## Tipik Kullanım

1. **Feedback düş:** Panoda "+ Yeni Görev" (örn. *"navbar hoşuma gitmedi"* + müşteri sözü).
2. **Ajana söyle:** *"ai-update-mcp'deki yeni görevleri incele, uygun plan üret."*
   Ajan `list_tasks` (görev + proje + repoPath gömülü gelir) → `submit_plan` (bölümleri kendisi belirler).
3. **Karar ver:** Planlar sütununda oku/düzenle; Onayla ya da Reddet (+sebep). Reddedilen planın sebebi `rejectionReason` olarak kaydedilir; ajan `list_plans(status=rejected)` ile okur ve `supersedesPlanId` ile YENİ taslak üretir — eski sürüm arşivde kalır.
4. **Uygulat:** *"Onaylı planı claim_task ile al, repoPath içinde uygula, bitince report_result gönder."*
   Görev otomatik `done` olur; değişen dosyalar/testler panoya düşer.

## MCP Araçları (17)

| Araç | İşlev |
|---|---|
| `list_projects` | Projeler + repo yolları |
| `add_project` | Yeni proje kaydı (ad, açıklama, repoPath) |
| `list_tasks` | Ham görevler; her görevde proje bilgisi + repoPath gömülü |
| `add_task` | Yeni ham görev/feedback (source alanı ileride whatsapp/widget için hazır) |
| `update_task` | Görev düzenle/arşivle; ek kaldırma |
| `submit_plan` | Bölümlü plan taslağı; `supersedesPlanId` ile revizyon zinciri |
| `list_plans` | Plan listesi; reddedilenlerde `rejectionReason` içerir |
| `claim_task` | Sadece `approved` planı alır → `in_progress`; plan+görev+proje döner |
| `report_result` | `in_progress` → `done/failed`; done ise görev otomatik tamamlanır |
| `overview` | Proje başına **sadece sayılar** — orchestrator context'i şişirmeden haritayı görür |
| `next_action` | Önceliklendirilmiş **tek iş paketi**; ajan döngüde bunu takip eder (`continue→apply→replan→kb_onboard→plan→done`) |
| `kb_get` / `kb_put` | Proje bilgi tabanı oku/yaz (`.relay/kb`) — self-healing RAG |
| `analyze_task` | Görev yorumunu önbelleğe al (görsel bir kez okunur) |
| `whoami` | Kurulum sonrası bağlantı/hesap teyidi + iş özeti |
| `auth_login` | Tarayıcıdan hesap bağlama (cihaz-akışı): onay URL'i üretir |
| `auth_poll` | Bekleyen girişi yoklar; onayda tek kullanımlık PAT döner |

> Bulutta (`AUTH_REQUIRED=true`) tüm araçlar PAT sahibinin hesabına göre kapsamlanır.

## Komutlar ve Orkestrasyon

| Komut | Is |
|---|---|
| /relay | Tam akis: planla/uygula/bildir |
| /relay-prepare | Proje kaydet + KB olustur (this = bulunulan klasor) |
| /relay-status | Durum raporu |
| /relay-schedule | Zamanlama yonetimi (yalnizca workers modu — D-024) |
| /relay-model | Planner/apply ajan+model atamasi (yalnizca workers modu — D-024) |

### /relay detayi

Tek komutla tüm akış: yeni görevleri planla → reddedilenleri sebebiyle yeniden planla → onaylıları uygula.

- Komut dosyası: `commands/relay.md` (kaynak); kopyalar `.claude/commands/`, `.opencode/command/`, `commands/cursor/relay.md`, `commands/antigravity/relay.toml`, `commands/codex-relay.md`.
- Kurulum hedefleri Ayarlar sayfasında **ajan kayıt defterinden** (`packages/shared/src/agentRegistry.ts`) üretilir: Claude Code, Cursor, OpenCode, Codex, Antigravity, Windsurf, Copilot CLI.
- Çalışma şekli: orchestrator `overview` okur → iş olan her proje için ayrı worker (**cwd = repoPath**, headless: `claude -p` / `opencode run` / `codex exec` / `agy -p`) → worker `next_action(projectId)` döngüsüyle işi tüketir.
- Neden böyle: tek agent çok projeyi tek context'te taşıyınca şaşar; durum sunucuda olduğundan worker'a sadece "tek iş paketi" vermek yeterli.

## Durum Makinesi

```
Görev :  new ──► planned ──► done ──► archived(elle)
              (ilk plan)   (report_result: done)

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
