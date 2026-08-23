# /relay-model — planner ve apply rollerini ayarla

Kullanıcının model/ajan tercihini Relay config'ine yazar. Argümansız çağrıldıysa mevcut durumu göster ve kullanıcıya sor.

## Adımlar

1. `get_relay_config` aracını çağır; mevcut rolleri ve kayıtlı ajanları göster.
2. Kullanıcı niyetini çöz:
   - `/relay-model planner opus` → planner = mevcut CLI ajanı, extraArgs ["--model","opus"]
   - `/relay-model apply codex gpt-5-mini` → apply = codex, extraArgs ["--model","gpt-5-mini"]
   - `/relay-model clear` → her iki rolü temizle (tek ajan modu)
   - Belirsizse sor: "Hangi rol (planner/apply), hangi ajan, hangi model?"
3. `set_role` ile uygula; sonucu tek satır özetle.

## Kurallar

- agentId registry'den olmalı: claude-code | cursor | opencode | codex | antigravity | copilot-cli
- Model flag'i araca göre değişir (claude: --model, codex: -m, opencode: -m …); emin değilsen kullanıcının yazdığını extraArgs olarak aynen geçir
- Varsayılan davranış: rol atanmamışsa /relay'i başlattığın CLI ve model her şeyi yapar
