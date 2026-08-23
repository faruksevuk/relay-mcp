# Relay Skill

Bu skill, bir AI ajaninin Relay MCP sunucusunu dogru sekilde kullanmasini saglar.

## Ne zaman kullanilir

Kullanici asagidakilerden birini isterse:
- "feedback'leri planla", "gorevleri kontrol et"
- "/relay", "/relay-prepare", "/relay-status", "/relay-schedule", "/relay-model"

## Arac haritasi (14 arac)

| Amaç | Araç |
|---|---|
| Durum gör | overview (sayılar) → next_action (tek iş paketi) |
| Planla | list_tasks → submit_plan (bölümler serbest, Türkçe) |
| Yeniden planla | rejectedPlan.rejectionReason oku → submit_plan + supersedesPlanId |
| Uygula | claim_task → repoPath içinde uygula → report_result |

## Altın kurallar

1. Her zaman `next_action` döngüsüyle ilerle; action=done olana dek.
2. `submit_plan` öncesi affectedFiles'taki her dosyayı Read et — Doğrulama bölümü zorunlu.
3. KB (.relay/kb/) eksik/yanlışsa kb_put ile düzelt — kendini iyileştiren RAG.
4. Ekler mutlak yolda: görselleri Read ile aç, çıkarımı analyze_task'e yaz.
5. İnsan onayı olmadan claim_task çağırma (zaten engellenir).

## Komut protokolleri

/relay ve türevlerinin tam metinleri: `commands/` klasörü.
