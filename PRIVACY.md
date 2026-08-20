# Koşfet Gizlilik Politikası

> **TASLAK — yayına almadan önce hukuki inceleme gerekir.**
>
> App Store ve Google Play, konum toplayan uygulamalar için erişilebilir bir
> gizlilik politikası URL'si ister. Bu belge o metnin iskeletidir: köşeli
> parantezli alanları doldur, bir alan adında yayınla ve URL'yi hem App Store
> Connect'e hem Play Console'a gir. Kişisel veri sorumlusu sıfatıyla KVKK ve —
> Avrupa'da kullanıcın olacaksa — GDPR yükümlülükleri sana aittir.

**Son güncelleme:** [TARİH]
**Veri sorumlusu:** [ŞİRKET / KİŞİ ADI], [ADRES]
**İletişim:** [E-POSTA]

---

## 1. Topladığımız veriler

### Hesap bilgileri

Kayıt olurken verdiğin e-posta adresi, kullanıcı adı, görünen ad ve —
istersen — şehir, ülke ve kısa biyografi bilgisi. Şifren bize hiçbir zaman
düz metin olarak ulaşmaz; yalnızca bcrypt ile üretilmiş özeti saklanır.

### Konum verisi

Uygulamanın çekirdeği budur. Bir koşu başlattığında cihazının GPS konumunu
saniyede bir kaydederiz: enlem, boylam, rakım, doğruluk yarıçapı, hız ve yön.
Bu veriden koşunun mesafesini, süresini ve haritada fethettiğin altıgen
bölgeleri hesaplarız.

**Arka planda konum:** Ekran kapalıyken de koşunun kesintiye uğramaması için
arka planda konum izni isteriz. Bu izin yalnızca aktif bir koşu sürerken
kullanılır — koşu bitince konum takibi durur. İzni vermeyi reddedersen
uygulama çalışmaya devam eder; koşu yalnızca ekran açıkken kaydedilir.

### Cihaz bilgileri

Platform, işletim sistemi sürümü ve cihazın emülatör olup olmadığı. Bunları
yalnızca sahte konum tespiti için kullanırız (bkz. §3).

### Otomatik toplanan teknik veriler

İstek yaptığın IP adresi ve tarayıcı/uygulama tanımlayıcısı (user-agent),
oturum güvenliği ve kötüye kullanım tespiti için oturum kayıtlarında tutulur.

Reklam kimliği toplamıyoruz, üçüncü taraf analitik veya reklam SDK'sı
kullanmıyoruz.

## 2. Verileri ne için kullanıyoruz

| Amaç | Kullanılan veri |
| --- | --- |
| Koşuyu kaydetmek ve bölge sahipliğini hesaplamak | Konum, zaman damgaları |
| Profil, istatistik ve seviye göstermek | Hesap bilgileri, koşu özetleri |
| Sıralama ve arkadaş listesi oluşturmak | Kullanıcı adı, görünen ad, şehir, bölge alanı |
| Hile tespiti | Konum, hız, cihaz bilgisi |
| Oturum güvenliği | IP, user-agent, yenileme oturumları |

Verilerini satmıyoruz ve pazarlama amacıyla üçüncü taraflarla paylaşmıyoruz.

## 3. Hile tespiti

Fethedilen bölgeler oyuncular arasında el değiştirdiği için, sahte konumla
alınan bölgeler diğer oyuncuların emeğini geçersiz kılar. Bu yüzden her koşu
otomatik olarak incelenir: imkânsız hızlar, ani sıçramalar, sahte konum
(mock location) işaretleri ve makine üretimi görünen düzenli rotalar tespit
edilir. Sonuç, hesabına bağlı bir güven puanına işlenir. Puan kritik eşiğin
altına düşerse hesap otomatik olarak askıya alınır. Bu değerlendirme
otomatiktir; itiraz etmek için [E-POSTA] adresinden bize yazabilirsin.

## 4. Diğer kullanıcılar ne görebilir

Kullanıcı adın, görünen adın, avatarın, şehrin, biyografin, seviyeniz,
istatistiklerin ve haritadaki bölgelerin diğer kullanıcılara açıktır.
**E-posta adresin hiçbir zaman başka kullanıcılara gösterilmez.**

Koşu rotalarının ham GPS noktaları başka kullanıcılara gösterilmez; haritada
yalnızca fethedilen altıgen bölgeler görünür.

## 5. Verilerin saklandığı yer ve süre

Veriler [BARINDIRMA SAĞLAYICISI] üzerinde [BÖLGE] bölgesinde tutulur.

- **Hesap ve koşu verisi:** Hesabın açık kaldığı sürece.
- **Oturum (yenileme) kayıtları:** 30 gün.
- **Silinen hesaplar:** Anında ve kalıcı olarak silinir; yedeklerden çıkması
  en fazla [SÜRE] sürer.

## 6. Hesabını silmek

Uygulama içinden **Profil → Hesabı sil** ile hesabını kalıcı olarak
silebilirsin. Şifren doğrulandıktan sonra şunlar geri alınamaz biçimde silinir:

- Hesabın ve profil bilgilerin
- Bütün koşu geçmişin ve GPS noktaların
- Fethettiğin bölgeler (sahipsiz kalır, başka oyuncular alabilir)
- Arkadaşlıkların, istatistiklerin ve açık oturumların

Silme işlemi anında gerçekleşir; bekleme süresi veya geri alma yoktur.
Uygulamaya erişemiyorsan [E-POSTA] adresinden talep edebilirsin.

## 7. Haklarını kullanmak

KVKK m.11 ve GDPR kapsamında; verilerine erişme, düzeltme, silme, işlenmesini
kısıtlama ve taşınabilirlik haklarına sahipsin. Profil bilgilerini uygulama
içinden düzeltebilir, hesabını §6'daki adımla silebilirsin. Diğer talepler
için [E-POSTA] adresine yaz — en geç 30 gün içinde yanıtlarız.

## 8. Çocukların gizliliği

Koşfet 13 yaşın altındaki kullanıcılara yönelik değildir ve bilerek bu yaş
altından veri toplamayız. Böyle bir kaydı fark edersek hesabı sileriz.

## 9. Güvenlik

Şifreler bcrypt ile saklanır, oturum yenileme anahtarları veritabanında
yalnızca SHA-256 özeti olarak tutulur, tüm trafik TLS ile şifrelenir.
Hiçbir sistem tam güvenli değildir; bir ihlal durumunda etkilenen
kullanıcıları ve yetkili kurumu mevzuatın öngördüğü süre içinde bilgilendiririz.

## 10. Bu politikadaki değişiklikler

Politika değişirse bu sayfadaki "Son güncelleme" tarihini güncelleriz. Önemli
değişikliklerde uygulama içinden ayrıca bilgilendirme yaparız.

## 11. İletişim

[E-POSTA] · [ŞİRKET / KİŞİ ADI] · [ADRES]
