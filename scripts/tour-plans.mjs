import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const c = new Client({ name: "relay-worker", version: "0.4" });
await c.connect(
  new StdioClientTransport({
    command: "node",
    args: ["packages/server/dist/index.js", "mcp", "--data", "D:/repos/ai-update-mcp/.data"],
  })
);
const call = async (name, args) =>
  JSON.parse((await c.callTool({ name, arguments: args })).content[0].text);

const tasks = await call("list_tasks", {});

const PLANS = {
  "6707cc61": {
    title: "Detay kartında boyut/hizalama düzeltmesi + uzun içerik yönetimi",
    summary:
      "DetailModal iç yapısı bölünür: sabit başlık + kaydırılabilir gövde; uzun plan zincirlerinde kart ekran boyutunu aşmaz ve dikey ortalama bozulması giderilir.",
    sections: [
      {
        title: "Gelen Feedback",
        body: "Tamamlananlar sütununda karta tıklayınca açılan detay kartı tüm ekran boyunca uzuyor; hizalama rahatsız edici.",
      },
      {
        title: "Anlamlandırma",
        body: ".modal.wide şu an max-height:88vh + overflow:auto sahip ama İÇERİK başlığın altında tek paraka akıyor; çok planlı zincirlerde başlık yukarı kayıp kayboluyor. Ayrıca backdrop scroll kilidi yok: arka plandaki pano da kayıyor.",
      },
      {
        title: "Çözüm Yaklaşımı",
        body: "Modal iskeleti üç katmaya bölünür: sabit .modal-head (sticky), kaydırılabilir .modal-body (flex:1; overflow-y:auto; max-height inherit), opsiyonel .modal-foot. Uzun plan bölüm başlıkları gövde içinde sticky kalır. Backdrop açıkken body'ye overflow:hidden uygulanır (kapanınca geri gelir). Mobilde modal tam ekran sheet olur.",
      },
      {
        title: "Etkilenecek Alanlar",
        body: "packages/ui/src/components/Modal.tsx\npackages/ui/src/components/DetailModal.tsx\npackages/ui/src/styles.css",
      },
      {
        title: "Doğrulama",
        body: "Okunan dosyalar: Modal.tsx, DetailModal.tsx, styles.css (mevcut modal/popIn/overlay kuralları teyit edildi). Riskler bölümü styles.css part yapısında olduğu için birleştirme çakışması olmadığını gösterir.",
      },
    ],
    affectedFiles: [
      "packages/ui/src/components/Modal.tsx",
      "packages/ui/src/components/DetailModal.tsx",
      "packages/ui/src/styles.css",
    ],
  },
  "555dae11": {
    title: "Navigasyon i18n düzeltmesi + sayfa geçiş akışı güçlendirme",
    summary:
      "NavBar'daki ham 'landing.giriş/landing.kayıt' anahtarları sözlüğe bağlanır; login sonrası dönüş hedefi next parametresiyle desteklenir; aktif sekme geçişi yumuşatılır.",
    sections: [
      {
        title: "Gelen Feedback",
        body: "\"login page to landing page yapamıyorum — sayfalar arası geçiş güzel tasarlanmalı. Butonlar 'landing.giriş', 'landing.kayıt' olarak görünüyor.\"",
      },
      {
        title: "Anlamlandırma",
        body: "İki ayrı kusur: (1) NavBar auth linkleri t('landing.giriş') diye olmayan anahtar çağırınca t() fallback olarak ANAHTARIN KENDİNİ döndürüyor → kullanıcı ham metin görüyor. (2) Login sonrası her zaman panoya atlıyor; kullanıcının gitmek istediği sayfa kayboluyor.",
      },
      {
        title: "Çözüm Yaklaşımı",
        body: "1) i18n'e nav.login ('Giriş') ve nav.register ('Ücretsiz Başla') anahtarları eklenir; NavBar bu anahtarları kullanır.\n2) Giriş başarılıysa hash'teki ?next= değeri okunup oraya dönülür (örn. #/board/projeId).\n3) AppShell auth gate'i zaten korumalı sayfaya yönlendirirken next parametresini taşır.\n4) Aktif nav geçişine kısa scale+fade mikro animasyonu eklenir (CSS only).",
      },
      {
        title: "Etkilenecek Alanlar",
        body: "packages/ui/src/i18n.ts\npackages/ui/src/components/NavBar.tsx\npackages/ui/src/pages/Login.tsx\npackages/ui/src/App.tsx",
      },
      {
        title: "Doğrulama",
        body: "Okundu: NavBar.tsx (auth link bloğu), i18n.ts (anahtar seti), App.tsx (gate + route switch). translate() fallback davranışı teyit edildi: bilinmeyen anahtar kendini döndürüyor.",
      },
    ],
    affectedFiles: [
      "packages/ui/src/i18n.ts",
      "packages/ui/src/components/NavBar.tsx",
      "packages/ui/src/pages/Login.tsx",
      "packages/ui/src/App.tsx",
    ],
  },
};

let submitted = 0;
for (const [prefix, payload] of Object.entries(PLANS)) {
  const t = tasks.tasks.find((x) => x.id.startsWith(prefix));
  if (!t) {
    console.log("gorev bulunamadi:", prefix);
    continue;
  }
  const res = await call("submit_plan", { taskId: t.id, ...payload });
  console.log(`✓ plan taslak: ${res.plan.title} (${res.plan.status})`);
  submitted++;
}

const na = await call("next_action", {});
console.log("NEXT_ACTION:", na.action);
console.log("gonderilen plan:", submitted);
await c.close();
