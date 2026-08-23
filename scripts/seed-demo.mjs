// Demo veri tohumlayici: server calisirken `npm run seed` ile kullan.
import process from "node:process";

const BASE = process.env.RELAY_BASE ?? "http://localhost:3777";

async function post(path, body) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} -> ${res.status}: ${await res.text()}`);
  return res.json();
}

const existing = await (await fetch(`${BASE}/api/projects`)).json();
if (existing.some((p) => p.name === "Demo Projesi")) {
  console.log("Demo Projesi zaten var, tekrar eklenmedi.");
  process.exit(0);
}

const project = await post("/api/projects", {
  name: "Demo Projesi",
  description: "Örnek proje — repo yolunu kendi projene göre düzenle.",
  repoPath: "D:/repos/demo-proje",
});

const [navbarTask, avatarTask] = await Promise.all([
  post("/api/tasks", {
    projectId: project.id,
    title: "navbar hoşuma gitmedi",
    body: "müşteri: 'menü çok sıkışık, renkler de sönük duruyor, eski hali daha iyiydi' gibi bir şey dedi telefonla",
    source: "manual",
  }),
  post("/api/tasks", {
    projectId: project.id,
    title: "profilde avatar bazen yüklenmiyor",
    body: "yeni kullanıcıda oluyor galiba, console'da /uploads/ için 404 görülüyor",
    source: "widget",
  }),
]);

const approved = await post("/api/plans", {
  taskId: navbarTask.id,
  title: "Navbar yenileme: ferah düzen + canlı renk paleti",
  summary: "Menü sıkışıklığı boşluk ve gruplama ile, solukluk ise kontrast yükseltilmiş renk tokenlarıyla çözülür.",
  sections: [
    {
      title: "Gelen Feedback",
      body: "Müşteri telefonda menünün çok sıkışık ve renklerin sönük olduğunu, eski halinin daha iyi olduğunu söyledi.",
    },
    {
      title: "Anlamlandırma",
      body: "İki ayrı sorun var: (1) dikey/horizontal dolgu ve öğe aralığı yetersiz, (2) mevcut gri tonlar marka rengine göre çok düşük kontrastlı.",
    },
    {
      title: "Çözüm Yaklaşımı",
      body: "Navbar yüksekliği 56→64px, öğe arası gap 12→20px. Renkler CSS değişkenlerine taşınıp --nav-bg/--nav-link değerleri kontrastı 4.5:1 üstüne çıkacak şekilde güncellenir. Eski haline dönüş yok; müşteriye önce ekran görüntüsü gösterilir.",
    },
    { title: "Riskler", body: "Mobil kırılımda hamburger menü metinleri sarabilir; 375px'te doğrulama şart." },
  ],
  affectedFiles: ["src/components/Navbar.tsx", "src/styles/nav.css"],
});

await post("/api/plans/" + approved.id + "/transition", { to: "approved" });

const draft = await post("/api/plans", {
  taskId: avatarTask.id,
  title: "Avatar 404 sorununun giderilmesi",
  summary: "Yeni kullanıcılarda varsayılan avatar dosyası diskte yok; fallback görsel + path düzeltmesi.",
  sections: [
    { title: "Gelen Feedback", body: "Yeni hesaplarda profil avatarı bazen yüklenmiyor, console'da /uploads/ 404." },
    { title: "Kök Neden", body: "Kayıt akışında default avatar dosyası kopyalanmıyor; URL bozuk referans üretiyor." },
    { title: "Çözüm Yaklaşımı", body: "Varsayılan avatar statik asset olarak pakete girer; DB'de null ise UI fallback gösterir." },
  ],
  affectedFiles: ["src/api/uploads.ts", "src/pages/Profile.tsx"],
});

console.log("Demo veri eklendi:");
console.log(`  proje        : ${project.name} (${project.repoPath})`);
console.log(`  görevler     : ${navbarTask.title} | ${avatarTask.title}`);
console.log(`  onaylı plan  : ${approved.title}   (Uygulama sütununda, agent bekleniyor)`);
console.log(`  taslak plan  : ${draft.title}   (İnceleme sütununda)`);
