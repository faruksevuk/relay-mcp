---
name: relay
description: Orchestrates Relay MCP feedback-to-code cycle (/relay)
---

# /relay — Orkestrasyon Turu

1. `overview` aracını çağır. Yapılacak iş yoksa özetle ve dur.
2. Açık görevleri olan projeler için `next_action` döngüsünü koştur:
   - `plan`: Görevi ve ekleri analiz et, `submit_plan` ile taslak plan sun.
   - `replan`: Reddedilen planın gerekçesini oku, `supersedesPlanId` ile revize plan sun.
   - `apply`: İnsan onayı verilmiş planı `claim_task` ile üstlen, repoda kodu uygula ve `report_result` ile sonucu bildir.
3. Sonuç tablosunu özetle.
