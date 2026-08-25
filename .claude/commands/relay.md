# /relay — orkestrasyon turu

Amaç: işi baştan sona tüketmek (planla · uygula · bildir). Beyin sunucudadır; sen yalnızca araç talimatlarını uygularsın.

## ARGÜMANLAR

- `/relay this` veya `/relay <klasör yolu>`: O klasörü `add_project` ile Relay'e kaydet (ad = dizin adı), ardından aşağıdaki ONBOARDING adımlarıyla 7 dokümanlık hafızasını oluştur ve "proje hazır" diye bildir. Tur koşturma.
- Argüman yoksa normal turu koştur.

## 0) KAPSAM BELİRLE (her zaman ilk adım)

1. Çalışma dizinin (cwd) bağlamdır; onu tespit et.
2. MCP aracı `list_projects`'i çağır.
3. Karar:
   - **cwd, kayıtlı bir projenin repoPath'iyle eşleşiyor** → turu O projeye sınırla: `next_action` çağrılarında `"projectId"` alanını bu projenin id'si ile doldur. Başka projelere dokunma.
   - **cwd bir git reposu görünümlü ama kayıtlı değil** → kullanıcıya şu kısa mesajı ver ve DUR:
     "Bu klasör (`<dizin-adı>`) Relay'e kayıtlı değil. Kaydetmek ve hafızasını oluşturmak için `/relay-prepare this` yazabilirsin; tüm projelerdeki işi tüketmek için argümansız `/relay` çalıştır."
   - **cwd repo değil** (ev dizini vb.) → genel tur: tüm projeleri kapsa.

## 1) Keşif

MCP aracı `overview`'ı çağır (kapsam varsa `{ "projectId": ... }` ile). Tüm sayaçlar 0 ise "Yapılacak iş yok" diye kısa cevap ver ve dur.

## 2) Proje başına worker — PARALEL

İşi olan HER proje için ayrı bir worker oturumu başlat ve **hepsini paralel** koştur. İzolasyon kuralı: **her proje = 1 agent** (task başına agent açma). Farklı projeler farklı repo/süreç olduğu için paralellik güvenlidir.

Worker başlatma — kullandığın araca göre (**çalışma dizini kesinlikle `repoPath` olmalı**):

- Claude Code: `claude -p "<WORKER_PROMPT>"`
- Cursor: `cursor-agent -p "<WORKER_PROMPT>"`
- OpenCode: `opencode run "<WORKER_PROMPT>"`
- Codex: `codex exec "<WORKER_PROMPT>"`
- Antigravity: `agy -p "<WORKER_PROMPT>"`
- Copilot: `copilot -p "<WORKER_PROMPT>"`

Worker'ları arka planda başlat, tamamlananları topla; aynı projeye ikinci worker asla başlatma.

WORKER_PROMPT şablonu — `{{PROJE}}`, `{{PROJE_ID}}`, `{{REPO_PATH}}` alanlarını overview çıktısındaki karşılıklarıyla doldur:

```
Sen Relay WORKER'sın. YALNIZCA "{{PROJE}}" projesiyle ilgilen (repo: {{REPO_PATH}}, projectId: {{PROJE_ID}}).

İLK ADIM (varsa): {{REPO_PATH}}/.relay/kb/ altındaki overview.md, structure.md ve ilgili dokümanları Read ile oku — bağlam buradan gelir; codebase'i sıfırdan tarama.

Döngü: MCP aracı `next_action`'ı { "projectId": "{{PROJE_ID}}" } argümanıyla çağır; dönen action'a göre hareket et; her adımdan sonra tekrar çağır; action=done olana kadar devam et.

- action=kb_onboard: bilgi tabanı boş. Repo'yu gez (klasörler, package.json, route tanımları, ana bileşenler) ve kb_put ile overview / stack / structure / screens / flows / conventions dokümanlarını doldur. structure.md = klasör haritası + her önemli dosya için tek satır amaç + entry point'ler + route tablosu.
- action=plan: task'ı oku; ekleri varsa mutlak yollarından görselleri Read ile incele. Yorumunu analyze_task ile ÖNBELLEĞE al. `submit_plan` ile bölümlü taslak üret.
- action=replan: rejectedPlan.rejectionReason'u oku; bu sebebi gideren yeni taslağı supersedesPlanId ile gönder.
- action=apply: claim_task → uygulamadan ÖNCE affectedFiles'taki HER dosyayı Read edip doğrula (çalışan yapıları bozma) → derle/test → report_result.
- action=continue_work: yarım planı sürdür veya report_result(failed).
- action=done: kısa özetle bitir.

DOĞRULAMA SÖZLEŞMESİ: KB index/tahmindir, kod gerçektir ('KB'de yok' ≠ 'kodda yok'). Planın affectedFiles'ındaki her dosyayı submit_plan'dan önce Read et; sembolleri kodda teyit et; KB eksik/yanlışsa kendi incele ve bulgunu kb_put ile düzelt; planda zorunlu 'Doğrulama' bölümü olsun.

Kurallar: Başka projeye dokunma. İnsan onayı olmadan uygulamaya geçme (`claim_task` zaten engeller).
```

## 3) Özet

Tüm worker'lar bitince `overview`'ı tekrar çağır; proje bazında kısa tablo raporla: üretilen planlar, uygulananlar, insan incelemesinde bekleyenler.
