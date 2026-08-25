# /relay-prepare — projeyi Relay'e ekle + hafızasını oluştur

Argümanlar:
- **boş**: kayıtlı ama hafızası (.relay/kb) boş olan tüm projeleri hazırlar
- **this**: bulunduğun klasörü (CLI oturumunun çalışma dizinini) proje olarak ekler + hafızasını oluşturur
- **klasör yolu**: verilen klasörü ekler + hazırlar — örn: `/relay-prepare D:\repos\project-example`

## Akış

### Boş argüman
1. `list_projects` çağır.
2. Her proje için `kb_get(projectId)` ile doküman listesini al; hiçbir .md yoksa o proje hazırlanacak listesine girer.
3. Listeyi kullanıcıya göster ve her biri için aşağıdaki ONBOARDING adımlarını uygula.

### this / klasör yolu
1. Klasörün var olduğunu doğrula; ad = son dizin adı (`D:\repos\project-example` → "project-example").
2. `add_project` çağır — sunucu aynı repo yolunu (farklı CLI / farklı yol yazımı dahil) otomatik tanıyıp MEVCUT projeyi `existing:true` ile döndürür; gelen projectId'yi kullan, yeni kayıt açma.
3. Yanıt `existing:false` ise proje yeni oluşturuldu demektir; her iki durumda da ONBOARDING ile devam et.

## ONBOARDING (her hazırlanacak proje için)

Çalışma mantığı: repo'yu GERÇEKTEN gez, tahmin yazma. Sıra:

1. Giriş dosyaları: package.json (ad/deps/scripts), README, ana konfigürasyon dosyaları.
2. Dizin haritası: derinlik 3'e kadar yürü (node_modules/dist/.git/build hariç); her önemli dizin/dosya için tek satır amaç.
3. Route/ekran envanteri: route tanımlarını veya sayfa/bileşen klasörlerini bulup route→amaç tablosu çıkar.
4. Aşağıdaki HER anahtar için `kb_put` çağır (Türkçe, yoğun, örnek yollu):
   - overview: proje ne yapar, kimin için
   - stack: dil/framework/kütüphaneler/build-test komutları
   - structure: klasör haritası + entry point'ler
   - screens: ekran/route tablosu (yoksa "UI yok" notu)
   - flows: kritik akışlar
   - conventions: isimlendirme, klasör kuralları, tuzaklar
   - glossary: ürün terimleri
5. Bitince özet ver: hangi proje, kaç doküman, öne çıkan bulgular.

## Kurallar

- Yalnızca `.relay/kb` altına yazarsın; kod değiştirmezsin.
- Büyük repoda önce iskelet, derinlik gerektikçe genişletilir.
- Hazır olan projeleri atla ve raporda belirt.
