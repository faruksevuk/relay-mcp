# Canlıya Alma Rehberi (DEPLOY)

> Sıralamayı bilerek böyle kurguladık: **Supabase bağlantısı en son adım.**
> Öncesinde her şey lokalde çalışır; auth açılmadığı sürece hiçbir şey kırılmaz.

## Mimari özet

```
[Senin makinen]                      [Bulut]
  AI CLI + worker'lar      ──MCP──►   relay sunucusu (web+api)
  .relay/kb hafızası                  store.json (şimdilik) → Supabase (sonra)
```

- Ajanlar **senin makinenende**, senin aboneliğinle koşar
- Bulut sadece koordinasyon: görevler, planlar, onay durumu
- Bu yüzden token maliyeti kullanıcıda kalır ve headless lisans derdi yoktur

## Adım 0 — Lokal doğrulama

```powershell
npm install
npm run build
npm run smoke   # 20+ kontrol yeşil olmalı
npm start       # http://localhost:3777
```

## Adım 1 — Supabase hazırlığı (en son yapılacaklar)

1. [supabase.com](https://supabase.com) → projen zaten var (`wrohrvjw...`)
2. **SQL Editor** → `supabase/migrations/0001_init.sql` içeriğini çalıştır
3. **Authentication → Providers → Email**: Enabled ✓ ("Confirm email" kapalı tutabilirsin MVP için)
4. **Settings → API**:
   - `Project URL` → `SUPABASE_URL`
   - `anon publishable key` → `SUPABASE_PUBLISHABLE_KEY` (herkese açık olması normal)
   - `service_role key` → `SUPABASE_SERVICE_ROLE_KEY` (**ASLA commit etme / paylaşma**)
5. Proje kökünde `.env.local` oluştur:

```env
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
AUTH_REQUIRED=true
PORT=3777
```

6. Sunucuyu yeniden başlat → `/api/meta` içinde `authRequired: true` görünür

Bu noktadan itibaren: pano giriş ister, kayıt olan her kullanıcı Supabase Auth'da oluşur,
API mutasyonları Bearer token ister.

## Adım 2 — Hosting seçenekleri

| Seçenek | Artı | Eksi | Kimin için |
|---|---|---|---|
| **Railway / Render** (container) | Mevcut Express server olduğu gibi çalışır, kalıcı disk, scheduler ayakta | Free tier sınırlı/spin-down | **Önerilen ilk canlı** |
| Fly.io | Hızlı, global | Kredi kartı ister | Alternatif |
| Vercel | Bedava + hızlı | Serverless: scheduler + uzun süreli istekler sığmaz; JSON dosya deposu ephemeral olur | Yalnız UI modu |

**Önerilen:** Railway veya Render'a Docker container olarak bas. Kök dizine `Dockerfile`:

```dockerfile
FROM node:22-slim
WORKDIR /app
COPY package*.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/ui/package.json packages/ui/
RUN npm install
COPY . .
RUN npm run build
ENV NODE_ENV=production
EXPOSE 3777
CMD ["node", "packages/server/dist/index.js", "serve"]
```

Render/Railway'de: Build Command `npm run build`, Start Command yukarıdaki CMD,
Environment Variables bölümüne Adım 1'deki değerleri gir, kalıcı disk mount edersen
`.data` klasörünü oraya yönlendir (`--data /data` bayrağı).

## Adım 3 — Domain

1. Domain'i satın al (örn. `shipgate-mcp.com`)
2. Render/Railway "Custom Domain" → CNAME kaydı ekle
3. HTTPS otomatik gelir (Let's Encrypt)

## Adım 4 — Ajanları bağlama (kullanıcı başına)

Her kullanıcı kendi CLI config'ine:

```json
{
  "mcpServers": {
    "relay": {
      "url": "https://senin-domainin.com/mcp",
      "headers": { "Authorization": "Bearer <kendi-tokenin>" }
    }
  }
}
```

> Not: HTTP MCP şu an stateless; auth middleware'i `/mcp` yoluna da uygulanacak (sonraki küçük PR).
> O zamana kadar ajan bağlantısı stdio ile kalır (lokal kullanım etkilenmez).

## Güvenlik kontrol listesi (canlıya çıkmadan)

- [ ] `AUTH_REQUIRED=true` açık mı?
- [ ] `service_role key` sadece sunucu env'inde mi? (frontend bundle'a girmiyor mu?)
- [ ] Portal rate-limit aktif mi? (varsayılan 5 istek/10 dk/IP)
- [ ] `.data/` klasörü public erişime kapalı mı?
- [ ] HTTPS zorunlu mu? (Caddy/Render otomatik verir)
- [ ] Backup: `.data/store.json` periyodik kopyalanıyor mu?

## Bilinen sınırlar

- Çok kullanıcılılık: şu an tek sahipli model. Auth var ama tüm veriler ortak görülür.
  Multi-tenant filtreler v1.1 planında.
- Paralel yazmada lost-update penceresi: SQLite/Postgres geçişiyle kökten çözülür.
