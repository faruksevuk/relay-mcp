# /relay-prepare — projeyi Relay'e ekle + hafizasini olustur

Argumanlar:
- bos: kayitli ama hafizasi bos olan tum projeleri hazirlar
- this: bulundugun klasoru (CLI oturumunun calisma dizinini) proje olarak ekler + hafizasini olusturur
- dosya yolu: verilen klasoru proje olarak ekler + hafizasini olusturur

## Akis

### Bos arguman
1. list_projects cagir.
2. Her proje icin kb_get(projectId) ile dokuman listesini al; hicbir .md yoksa o proje hazirlanacak listesine girer.
3. Listeyi kullaniciya goster ve her biri icin asagidaki ONBOARDING adimlarini uygula.

### this / yol
1. Klasorun var oldugunu dogrula; ad = son dizin adi.
2. Ayni repoPath ile kayitli proje varsa yeniden ekleme; mevcut projectId kullan.
3. Yoksa add_project cagir: { name: dizin adi, description: kisa not, repoPath: mutlak yol }.

## ONBOARDING (her hazirlanacak proje icin)

Calisma mantigi: repo'yu GERCEKTEN gez, tahmin yazma. Sira:

1. Giris dosyalari: package.json (ad/deps/scripts), README, ana konfigurasyon dosyalari.
2. Dizin haritasi: derinlik 3'e kadar yuru (node_modules/dist/.git/build haric); her onemli dizin/dosya icin tek satir amac.
3. Route/ekran envanteri: route tanimlarini veya sayfa/bilesen klasorlerini bulup route->amac tablosu cikar.
4. Asagidaki HER anahtar icin kb_put cagir (Turkce, yogun, ornek yollu):
   - overview: proje ne yapar, kimin icin
   - stack: dil/framework/kutuphaneler/build-test komutlari
   - structure: klasor haritasi + entry pointler
   - screens: ekran/route tablosu (yoksa "UI yok" noti)
   - flows: kritik akislar
   - conventions: isimlendirme, klasor kurallari, tuzaklar
   - glossary: urun terimleri
5. Bitince ozet ver: hangi proje, kac dokuman, one cikan bulgular.

## Kurallar

- Yalnizca .relay/kb altina yazar sin; kod degistirmezsin.
- Buyuk repoda once iskelet, derinlik gerektikce genisletilir.
- Hazir olan projeleri atla ve raporda belirt.
