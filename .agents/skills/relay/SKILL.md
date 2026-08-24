---
name: relay
description: Orchestrates Relay MCP feedback-to-code cycle (/relay)
---

# /relay — Orkestrasyon Turu

1. `overview` aracını çağır (argümansız). Tüm sayaçlar 0 ise "Yapılacak iş yok" diye kısa özet ver ve dur.
2. Açık görevleri veya onaylı planları olan projeler için `next_action` döngüsünü koştur:
   - `plan`: Görevi ve ekleri analiz et, `submit_plan` ile taslak plan sun.
   - `replan`: Reddedilen planın gerekçesini oku, `supersedesPlanId` ile revize plan sun.
   - `apply`: İnsan onayı verilmiş planı `claim_task` ile üstlen, repoda kodu uygula ve `report_result` ile sonucu bildir.
3. Tamamlandığında genel durum tablosunu raporla.
