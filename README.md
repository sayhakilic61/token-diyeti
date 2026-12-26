# Token Diyeti

![CI](https://github.com/sayhakilic61/token-diyeti/actions/workflows/ci.yml/badge.svg)
![Bağımlılık](https://img.shields.io/badge/Ba%C4%9F%C4%B1ml%C4%B1l%C4%B1k-0-17130a)
![Lisans](https://img.shields.io/badge/Kullan%C4%B1m-%C3%9Ccretsiz-2e7d32)

Yapay zekâya aynı bilgiyi **daha az token** ile gönderir. OpenAI, Anthropic, Gemini ve OpenAI biçimini kullanan diğer servislerle çalışır.

**Dene:** https://sayhakilic61.github.io/token-diyeti/

> **EN:** Provider-agnostic, zero-dependency token reducer for LLM requests. Lossless by default (JSON to tables, repeated file reads become references), append-only so prompt caching keeps working, optional lossy mode with visible cut markers. Drop-in `fetch` wrapper or a localhost proxy for any language.

![Token Diyeti ekranı](docs/ekran.png)

## Ne kadar kazandırıyor?

Gerçek bir tokenlaştırıcıyla (o200k_base) ölçüldü. Senaryolar bu depoda, veriler uydurma, yeniden çalıştırabilirsin.

| Kullanım | Önce | Güvenli kip | Sıkı kip | Kanıt duruyor mu? |
|---|--:|--:|--:|:-:|
| Veritabanı / API ajanı | 14.209 | 5.081 (%64) | 5.081 (%64) | Evet |
| Kod asistanı (dosya oku, düzelt, yeniden oku) | 28.422 | 11.066 (%61) | 11.066 (%61) | Evet |
| Günlük (log) inceleme | 34.945 | 34.945 (%0) | 709 (%98) | Evet |
| Web araştırması (HTML sayfalar) | 3.465 | 3.465 (%0) | 1.293 (%63) | Evet |
| Uzun belgeye soru sorma | 12.862 | 12.862 (%0) | 1.332 (%90) | Evet |
| Tablo üzerinde toplam alma | 7.098 | 3.138 (%56) | 3.138 (%56) | Evet |
| Düz sohbet ve metin yazdırma | 122 | 122 (%0) | 122 (%0) | Evet |
| **Toplam** | 101.123 | 70.679 (**%30**) | 22.741 (**%78**) | |

**Dürüst okuma:** %70 her kullanımda çıkmaz. Kazanç, gönderdiğin metnin ne kadar tekrar içerdiğine bağlıdır. Araç çağıran ajanlarda, günlüklerde ve uzun belgelerde yüksektir; düz sohbette sıfırdır. Bu tablo giriş tokenlarını ölçer, modelin yazdığı cevabı kısaltmaz.

## Nasıl çalışır?

| Adım | Güvenli kip | Sıkı kip |
|---|:-:|:-:|
| JSON listeleri tabloya çevirir, alan adlarını bir kez yazar | ✓ | ✓ |
| Yeniden okunan dosyada yalnızca değişen satırları gönderir | ✓ | ✓ |
| Renk kodlarını, satır sonu boşluklarını, art arda aynı satırları toplar | ✓ | ✓ |
| Birbirine benzeyen günlük satırlarını tek örnek ve sayıyla yazar | | ✓ |
| HTML'den yalnızca metni alır | | ✓ |
| Soruyla ilgisiz satırları keser, kestiği yere kaç satır kestiğini yazar | | ✓ |

- **Para ve numaralar değişmez.** `100.10` yine `100.10`, uzun kart referansları yuvarlanmaz. 3.000 rastgele JSON belgesinde geri çevirme testi vardır.
- **Önbellek indirimin bozulmaz.** Sohbet uzayınca eski mesajların çıktısı aynı kalır; test bunu denetler.
- **Sistem mesajına, modelin cevaplarına ve yazdığın düz metne dokunmaz.** Kaynak kodunu hiçbir kipte kesmez.
- "Toplam", "kaç", "hepsi" gibi bütünü isteyen sorularda sıkı kip satır kesmez.

## Kurulum

```bash
npm install github:sayhakilic61/token-diyeti
```

**JavaScript / TypeScript:** istemcinin `fetch` ayarına ver.

```js
const { diyetliFetch } = require('token-diyeti');
const openai = new OpenAI({ fetch: diyetliFetch() });
const claude = new Anthropic({ fetch: diyetliFetch({ kip: 'siki', rapor: (r) => console.log(r) }) });
```

**Python, Java, C#, Go:** yerel vekili başlat, istemcinin adresini ona çevir.

```bash
npx github:sayhakilic61/token-diyeti --hedef https://api.openai.com
```

```python
client = OpenAI(base_url="http://127.0.0.1:8787/v1")
```

**Kendin çağırmak istersen:**

```js
const { diyet, metin } = require('token-diyeti');
const { govde, oran } = diyet(istekGovdesi);            // bütün istek
const kisa = metin(uzunMetin, { kip: 'siki', soru });   // tek metin
```

## Güvenlik

- Bağımlılık yoktur. Kitaplık ağ bağlantısı açmaz, dosya okumaz, hiçbir şey kaydetmez.
- Vekil yalnızca `127.0.0.1` adresini dinler, hedefi sabittir ve https ister. API anahtarını ve mesajları yazmaz. Tarayıcı sayfalarından gelen istekleri reddeder.
- Küçültme sırasında hata olursa istek olduğu gibi gider.
- Deneme sayfasındaki metin tarayıcıdan çıkmaz.

## Sınırlar

- Ölçüm, cevabı veren bilginin metinde kaldığını denetler. Modellerin cevap kalitesi bu projede ölçülmedi. JSON yerine kısa biçim kullanmanın bazı açık modellerde doğruluğu düşürdüğünü gösteren [bir çalışma](https://arxiv.org/abs/2605.29676) var; kendi işinde güvenli kipi küçük bir deneme kümesiyle karşılaştır.
- Sıkı kip kelime eşleşmesine bakar. Soru belgeden bambaşka kelimeler kullanıyorsa gereken satırı kesebilir. Hukuk, sağlık ve para işlerinde güvenli kipte kal.
- Başka modellerin token sayısı farklıdır. Sayfadaki sayaç yaklaşıktır, ölçülen metinlerde sapması en çok %18 oldu.
- Resim, ses ve model cevabı küçültülmez.

## Test ve ölçüm

```bash
npm test
npm install --no-save gpt-tokenizer && node olcum/olc.js
```

## Lisans

Ücretsiz kurabilir ve uygulamana (ticari olanlar dahil) ekleyebilirsin. Kopyasını ayrı bir ürün ya da depo olarak yayımlamak, satmak veya kendi eserin gibi göstermek izne bağlıdır ve 5846 sayılı FSEK kapsamında suç oluşturabilir. Ayrıntı: [LICENSE](LICENSE).
