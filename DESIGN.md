# Design

## Visual theme

Koyu-öncelikli çift tema. Sahne cümlesi: Geliştirici gece geç saatte, IDE'sinin yanında ikinci monitörde panoyu açar; koyu arayüz göz yormadan işin durumunu gösterir. Karakter: sıcak-verimli — bol boşluk, yumuşak katmanlı gölgeler, canlı tek accent; Notion'ın sakinliği + Linear'ın keskinliği. Sıcaklık yüzey renginden değil, amber ikincil vurgu ve gölge sıcaklığından gelir.

## Color palette

OKLCH. Nötrler marka hue'suna (≈280 indigo) 0.002–0.012 chroma ile tinted; krem/sand bandı kullanılmaz.

### Dark (birincil)
| Rol | Değer |
|---|---|
| bg (sayfa) | `oklch(0.165 0.008 280)` |
| bg-raised (kolon/panel) | `oklch(0.205 0.010 280)` |
| surface (kart) | `oklch(0.24 0.012 280)` |
| surface-hover | `oklch(0.275 0.014 280)` |
| ink | `oklch(0.955 0.005 280)` |
| ink-2 | `oklch(0.78 0.012 280)` |
| ink-3 (muted) | `oklch(0.63 0.015 280)` |
| border | `color-mix(in oklab, ink 9%, transparent)` |
| accent (indigo) | `oklch(0.64 0.185 277)` |
| accent-hover | `oklch(0.70 0.17 277)` |
| amber (sıcaklık/in-progress) | `oklch(0.80 0.135 80)` |
| success | `oklch(0.74 0.15 163)` |
| danger | `oklch(0.66 0.19 16)` |

### Light
bg `oklch(0.982 0.003 280)`, surface beyaz, ink `oklch(0.235 0.02 280)`, accent `oklch(0.52 0.19 277)`.

Renk stratejisi: **Restrained** — nötrler hâkim, indigo yalnızca birincil eylem/seçim/durumda, amber yalnızca sürüyor-durumu ve sıcaklık dokunuşlarında (≤%5).

## Typography

Tek aile, sistem stack: `ui-sans-serif, system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", Roboto`. Mono: `ui-monospace, "Cascadia Code", Consolas`. Fixed rem ölçeği (1.15–1.2 oran): 12 / 13 / 14 (gövde) / 15 / 16 / 18 / 22 / 28; landing h1 `clamp(30px, 5vw, 46px)`, letter-spacing −0.02em, `text-wrap: balance`. Başlık ağırlığı 650–700, gövde 450.

## Components

- **Button**: primary (indigo dolgu), secondary (yüzey dolgu+border), ghost, danger; boyutlar sm/md/lg; durumlar hover/active/focus/disabled/loading.
- **StatusPill**: renkli nokta + metin, yumuşak tonlu dolgu; in_progress noktası nabız atar.
- **Card**: surface + 1px border + r-lg; interaktifse hover'da border-accent ve 2px lift.
- **Dialog**: native `<dialog>`, ::backdrop blur; başlık + gövde + sağa yaslı eylem satırı.
- **Toast**: sağ altta, ikonlu, 4 sn otomatik kapanır.
- **CommandPalette (⌘K)**: sayfa/proje/görev araması, klavye navigasyonu.
- **Icon set**: 1.7px stroke, 16px grid, currentColor — emoji tamamen kaldırıldı.
- Z-index merdiveni: nav 100 → backdrop 200 → dialog 210 → toast 300.

## Layout

İçerik max-width 1120px (wide: 1400px), 24px yan payda. Pano 4 kolon grid (≤1250px→2, ≤760px→1). Form alanları tam genişlik, etiket üstte. Boşluk ritmi 4px grid; bölüm araları 32–40px.

## Motion

- Süreler: 130ms (hover/renk), 200ms (panel/dialog), 300ms (route).
- Eğri: ease-out-quart `cubic-bezier(.25,1,.5,1)`; bounce yok.
- Anlam taşıyan hareket: durum değişimi, dialog girişi (scale .97→1 + fade), route geçişi (View Transitions API varsa), toast girişi, skeleton shimmer, pipeline akış noktaları (yalnız landing).
- `prefers-reduced-motion`: tüm transform/animasyon kapalı; içerik her koşulda görünür başlar (reveal animasyonları görünürlüğe gate etmez).
