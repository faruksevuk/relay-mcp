# Product

## Register

product

## Users

Aynı anda 5–15 proje yürüten yazılımcılar ve küçük ekipler. Müşteri/ekip feedback'i dağınık gelir (WhatsApp mesajı, ekran görüntüsü, tek cümlelik istek); kullanıcı bu ham girdiyi AI ajanlarına (Claude Code, Cursor, Codex…) doğru anlatılıp uygulanmasını ister. Bağlam: IDE'si ve terminali açık, klavye kısayoluna alışkın, hızlı akışta. İş: ham feedback → doğru planlanmış iş → onaylı uygulama, minimum sürtünmeyle.

## Product Purpose

Relay, feedback'i koda çeviren orkestrasyon katmanıdır: ham girdiyi proje hafızasıyla anlamlandırır, bölümlü plan üretir, insanı onay kapısına koyar, onaylı planı ilgili repoda uygular. Başarı = kullanıcının "/relay yazıp akışı izlemesi"; onaysız kod değişikliğinin protokol seviyesinde imkânsız olması; plan-red-revizyon döngüsünün sürdürülebilir iş hafızası oluşturması.

## Brand Personality

Sakin-yetkin-net. Güven verici ama iddiasız; aracın kendisi görünmez, iş görünür. Üç kelime: güvenilir, hızlı, düzenli. Duygusal hedef: "elimde olan biten her şeyi görüyorum ve kontrol bende" hissi.

## Anti-references

- Eski Relay UI'si: emoji ikonografi, inline-style kart yığını, gradient rozetler, her şeyin parlayan/kıpırdayan olduğu pazarlama havası.
- Kurumsal ağır Jira: boğucu form alanları, bilet bürokrasisi.
- Neon-glow "AI startup" estetiği: mor glow'lar, glassmorphism şovu.

## Design Principles

1. **Akış ilk, süs son:** Her ekran kullanıcının bulunduğu iş adımını gösterir; dekorasyon bilgi taşımıyorsa yoktur.
2. **Onay kapısı görünür olsun:** Kim neyi onayladı/neden reddetti her zaman görünür ve anlaşılır olmalı — ürünün varlık sebebi budur.
3. **Tanıdık ve tutarlı:** Linear/Vercel kalitesinde bilinen affordanslar; aynı eylem her ekranda aynı görünür.
4. **Hız hissi:** Anında tepki (≤200ms geçişler), iskelet yükleyiciler, iyimster güncelleme; kullanıcı asla beklemeyeceğini bilecek.
5. **Yoğunluk esnekliği:** Pano geniş ekranda dört kolon okunur; mobilde tek kolona düzgün iner.

## Accessibility & Inclusion

WCAG AA (metin ≥4.5:1). Klavye ile tam gezinme; dialog'larda odak tuzağı ve Esc; ⌘K komut paleti klavye-first. `prefers-reduced-motion` tüm animasyonları keser. Durum bilgisi yalnız renkle değil metin/ikonla da taşınır (renk körlüğü).
