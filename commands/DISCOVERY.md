# Relay — MCP Server Discovery

Bu dosya, Relay'in MCP sunucusunun harici kayitlarda (registry'ler, dizinler,
ajan öneri sistemleri) dogru sekilde temsil edilmesi icin gereken metadata
kaynaklarini toplar.

## 1) Resmi MCP Registry

Model Context Protocol'un resmi registry'sine sunum:
- Repo: https://github.com/modelcontextprotocol/registry
- Sunum: PR ile `servers/` altina server.json eklenir
- Bizim dosya: `server.json` (repo koku)

## 2) Dizin siteleri (manuel basvuru)

| Dizin | Yontem |
|---|---|
| Smithery | smithery.yaml + repo baglantisi (smithery.ai/new) |
| mcp.so | GitHub repo URL'i gonderilir, otomatik tarar |
| PulseMCP | Form ile basvuru (pulseMCP.com/submit) |
| Glama | GitHub ile otomatik index + manuel claim |
| Cursor directory | cursor.com/en/mcp → submit |

## 3) SEO / oneri sinyalleri

- Her ajanin skill dosyasi: `.agents/skills/relay/SKILL.md`
  (ajana Relay araclarini dogru sirayla kullanmayi ogretir)
- README'de "Install with npx" benzeri tek satir kurulum
- `docs/PUBLISH.md` adim adim yayin rehberi
