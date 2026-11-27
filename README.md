# Mevduat Karşılaştır

Girdiğiniz tutara göre günlük vadeli hesap getirilerini karşılaştıran, telefona uygulama gibi kurulan bir web uygulamasıdır (PWA). Veriyi her açılışta herkese açık Google Sheets tablosundan otomatik okur ve **günlük net kazancı en yüksek olandan** başlayarak sıralar.

Listede her banka için:
- **Gerçek Brüt Faiz** (1. sayfa: Gerçek Brüt Faiz / Net Getiri)
- **Brüt Faiz / Pasif Bakiye** (2. sayfa)
- Günlük net kazanç, 30 günlük ve 1 yıllık (basit) tahmini kazanç

## GitHub'a yükleme ve telefona kurma

1. GitHub'da yeni bir **public** repo açın (ör. `mevduat`).
2. Bu klasördeki tüm dosyaları (index.html, app.js, core.js, style.css, sw.js, manifest.webmanifest ve `icons` klasörü) repoya yükleyin (`Add file → Upload files`).
3. Repo **Settings → Pages → Build and deployment**: Source = *Deploy from a branch*, Branch = `main`, klasör = `/ (root)` → Save.
4. Bir iki dakika sonra adres hazır olur: `https://KULLANICI_ADINIZ.github.io/mevduat/`
5. Telefonda bu adresi açın:
   - **Android (Chrome):** menü (⋮) → *Uygulamayı yükle* / *Ana ekrana ekle*. Sağ üstte çıkan **Yükle** düğmesi de kullanılabilir.
   - **iPhone (Safari):** Paylaş → *Ana Ekrana Ekle*.

## Kendi oranlarım (+)

Sağ alttaki **+** düğmesiyle tablo dışı bir teklifi girebilirsiniz: banka/hesap adı, brüt faiz, pasif bakiye (₺ tutar ya da % oran), pasif bakiyeye ödenen faiz, stopaj ve hoş geldin süresi. Girişler telefonda saklanır, tablo bankalarıyla aynı listede, aynı tutar ve gün sayısına göre hesaplanıp sıralanır; kartta **Kendi girişim** etiketi olur. Kartın altındaki *Düzenle* / *Sil* ile değiştirebilirsiniz.

Gerçek faiz = ((tutar − pasif) × brüt + pasif × pasif faizi) ÷ tutar. Bu formül tablodaki ColendiBank ve Fibabanka Getirfinans satırlarıyla doğrulanmıştır.

## Ayarlar (⚙)

Tablonun sayfaları `gid` numarası ya da sekme adıyla seçilir. Varsayılanlar: 1. sayfa `gid=1964695708`, 2. sayfa `gid=1413054098`. Tablo sekmeleri değişirse yeni `gid=` sayısını Ayarlar'a yazın.

Tablonun "bağlantıya sahip olan herkes görüntüleyebilir" olarak paylaşılmış olması gerekir.

## Hesap yöntemi

`günlük net = tutar × gerçek brüt faiz ÷ 100 ÷ 365 × (1 − stopaj)`

Stopaj oranı (%17,5 vadeli, %15 bono/katılım) her banka için tablodaki net getiri değerinden otomatik türetilir. Tablo kademeleri `9.999, 24.999, 49.999…` gibi örnek tutarlardır: girdiğiniz tutar bir kademeye yakınsa (±1 TL) o kademenin değeri aynen kullanılır, iki kademe arasındaysa doğrusal tahmin yapılır ve satırda *tahmini* etiketi görünür. Bir banka o tutar için tabloda "-" gösteriyorsa liste altındaki "veri/limit yok" bölümüne alınır.

## Geliştirme

```
node tests/test-core.js
```
