<div align="center">
  <img src="../assets/logo.svg" width="72" height="72" alt="Agy Powertools Logo" />
  <h1>Agy Powertools</h1>
  <p><strong>Antigravity 2.0 için yerel geliştirme eklentisi</strong></p>
  <p>13 arayüz dili, bağlam ve kullanım istatistikleri, çoklu hesap geçişi, kota tahmini, TUN'suz proxy, çoklu cihaz eşitlemesi, SSH ve WSL2 desteği, üçüncü taraf model alt ajanları</p>
  <!-- plugin-badges:start -->
  <p>
    <a href="https://github.com/WhiteBr1ck/agy-powertools/releases"><img src="https://img.shields.io/github/v/release/WhiteBr1ck/agy-powertools?label=Release&color=2563eb" height="20" alt="Release" /></a>
    <a href="https://github.com/WhiteBr1ck/agy-powertools/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/WhiteBr1ck/agy-powertools/ci.yml?label=CI" height="20" alt="CI" /></a>
    <a href="../LICENSE"><img src="https://img.shields.io/github/license/WhiteBr1ck/agy-powertools?label=License&color=16a34a" height="20" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Antigravity-2.33--2.43%2B-0f172a" height="20" alt="Antigravity 2.33-2.43+" />
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-339933" height="20" alt="Node.js >= 22.13" />
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20WSL2-475569" height="20" alt="Platform" />
  </p>
  <!-- plugin-badges:end -->
  <p><a href="../README.md">简体中文</a> | <a href="README_ZH_TW.md">繁體中文</a> | <a href="../README_EN.md">English</a> | <a href="README_FR.md">Français</a> | <a href="README_JA.md">日本語</a> | <a href="README_KO.md">한국어</a> | <a href="README_DE.md">Deutsch</a> | <a href="README_ES.md">Español</a> | <a href="README_RU.md">Русский</a> | <a href="README_VI.md">Tiếng Việt</a> | <a href="README_PT_BR.md">Português (BR)</a> | <strong>Türkçe</strong> | <a href="README_TH.md">ไทย</a></p>
  <p>
    <a href="#ekran-görüntüleri">Ekran Görüntüleri</a> |
    <a href="#özellikler">Özellikler</a> |
    <a href="#kararlı-ve-beta">Kararlı ve Beta</a> |
    <a href="#kurulum">Kurulum</a> |
    <a href="#yapılandırma">Yapılandırma</a> |
    <a href="#sürüm-notları">Sürüm Notları</a>
  </p>
</div>

<p align="center">
  <img src="./images/hero-workspace.png" alt="Agy Powertools çalışma alanı" width="100%" />
</p>

> Yerel hata ayıklama arayüzü üzerinden Antigravity 2.0'a bağlanır ve yerel oturum veritabanları ile günlüklerini salt okunur kipte okur. İstemci kurulum dosyalarını değiştirmez ve harici web sayfaları açmaz.

---

## Ekran Görüntüleri

<table>
  <tr>
    <th width="50%">Yazım Kutusu Göstergeleri, Çift Halkalı Kota ve Git Çubuğu</th>
    <th width="50%">Genel Bakış İlerlemesi, Kota ve Alt Ajanlar</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-composer.png" alt="Yazım kutusu bağlam, hız, kota açılır panelleri ve Git çubuğu" width="100%" />
      <p>Yazım kutusunun yanında bağlam dökümünü, son hız ile önbellek isabeti çift eğrilerini ve 5 saatlik ile haftalık kotaları (Beta'da 7 günlük tempo işaretçisiyle) inceleyin; giriş alanının üstünde isteğe bağlı Git dal tepsisi (Beta) yer alır.</p>
    </td>
    <td>
      <img src="./images/card-overview-panel.png" alt="Genel Bakış görev ilerlemesi, kota ve alt ajanlar" width="100%" />
      <p>Sağdaki Genel Bakış panelinde canlı adım ilerleme çubuklarını, görev kontrol listelerini, araç çağrı sayılarını, etkin hesap kotalarını ve bağlı alt ajanları dar pencere sabitlemesiyle gösterir.</p>
    </td>
  </tr>
  <tr>
    <th>Kullanım Özeti (Açık Tema)</th>
    <th>Kullanım Özeti (Koyu Tema)</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-dashboard-light.png" alt="Açık temada kullanım özeti" width="100%" />
      <p>Mevcut haftalık kota döngüsü için istekleri, tokenları, önbellek isabet oranını, tahmini maliyeti, etkinlik ısı haritasını ve model sağlığını hesap ve kaynak filtreleriyle özetler.</p>
    </td>
    <td>
      <img src="./images/card-dashboard-dark.png" alt="Koyu temada kullanım özeti" width="100%" />
      <p>İstemcinin açık ve koyu temalarını otomatik olarak izler; modeller arasında token payını, maliyet payını, önbellek isabet oranını ve ilk token süresini karşılaştırır.</p>
    </td>
  </tr>
  <tr>
    <th>İstek Olayları ve Kaynak Filtreleri</th>
    <th>Çoklu Hesap Geçişi, Geri Sayımlar ve Tüketim Eğrileri (Varsayılan kapalı)</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-requests.png" alt="İstek olayları ve kaynak filtreleri" width="100%" />
      <p>Tekil istekleri hesaba, kaynağa, modele, sohbete ve sonuca göre filtreleyin; kısa aralıklı önbellek düşüşlerini, sıkıştırmaları ve gerçek yanıt modeli yönlendirmesini (Beta) işaretleyin.</p>
    </td>
    <td>
      <img src="./images/card-accounts.png" alt="Çoklu hesap geçişi ve kota tüketim eğrileri" width="100%" />
      <p>İşletim sistemi anahtarlıkları aracılığıyla birden fazla Google hesabını yerelde saklayın ve değiştirin; 5 saatlik ve haftalık kotaları, sıfırlama geri sayımlarını ve yerel tüketim eğrilerini (Beta) görün.</p>
    </td>
  </tr>
  <tr>
    <th>Kategorize Ayarlar, 13 Dil ve Özel Temalar</th>
    <th>Hesap Seçenekleri, TUN'suz Proxy ve Güncelleme Denetimleri</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-settings.png" alt="Kategorize ayarlar ve özel CSS temaları" width="100%" />
      <p>Sekmeler arası aramalı altı kategori sekmesi, 13 arayüz dili, yerel yazı tipleri ve kalınlıklar, kompakt düzen, kullanıcı balonu renklendirmesi ve çoklu tema özel CSS yönetimi sunar.</p>
    </td>
    <td>
      <img src="./images/card-proxy.png" alt="Hesap anahtarları ve TUN'suz proxy ayarları" width="100%" />
      <p>Sistem genelinde TUN gerektirmeden Antigravity trafiğini HTTP veya SOCKS5 proxy üzerinden yönlendirir; yerel proxy otomatik algılama, bağlantı testi ve Windows doğrudan başlatma kısayolları içerir.</p>
    </td>
  </tr>
  <tr>
    <th>Gelişmiş Yapay Zeka ve Harici Alt Ajanlar (Beta, varsayılan kapalı)</th>
    <th>Çoklu Cihaz Eşitlemesi, WebDAV ve Güncelleme Kanalları</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-ai-assist.png" alt="Gelişmiş yapay zeka özellikleri ve çok sütunlu model seçici" width="100%" />
      <p>Düşünme çevirisi, otomatik başlık çevirisi, yazım kutusu niyet tahmini, istem geliştirme ve yerel Codex, Claude Code CLI veya özel modellerle çalışan MCP tabanlı alt ajanlar içerir.</p>
    </td>
    <td>
      <img src="./images/card-channels.png" alt="Sistem eşitlemesi ve güncelleme kanalı seçimi" width="100%" />
      <p>Paylaşılan klasör veya SSH üzerinden cihazlar arası kullanımı toplar, gizli olmayan ayarları WebDAV ile eşitler (Beta) ve Hakkında bölümünden Kararlı ile Beta kanalları arasında geçiş yapar.</p>
    </td>
  </tr>
</table>

---

## Özellikler

- **13 arayüz dili**: Sohbet metinlerini veya kod bloklarını değiştirmeden menülerde, iletişim kutularında, ayarlarda ve Swarm panellerinde Basitleştirilmiş ve Geleneksel Çince, İngilizce, Fransızca, Japonca, Korece, Almanca, İspanyolca, Rusça, Vietnamca, Brezilya Portekizcesi, Türkçe ve Tayca desteği sunar; `custom-i18n.json` dosyasını canlı yeniden yükler.
- **Bağlam, hız ve kota göstergeleri**: Yazım kutusunun yanında bağlam kategori dökümünü, önbellek yeniden kullanımını ve sıkıştırma sayılarını gösterir; verim ve önbellek isabeti çift eğrileri, ilk token süresi ile isteğe bağlı eş merkezli `5s + Haftalık` kota halkaları ve çevre halesi sunar.
- **Yerel kullanım panosu ve çoklu cihaz eşitlemesi**: Masaüstü ve `agy` CLI kullanımını birleştiren `Powertools` kenar çubuğu sayfasını (ve isteğe bağlı başlık çubuğu hızlı açılır penceresini) ekler; canlı döviz kurlarıyla 16 para birimi ve paylaşılan klasör veya SSH üzerinden cihazlar arası isteğe bağlı birleştirme sunar (sohbet gövdeleri asla eşitlenmez).
- **Düzen, tam metin arama ve Genel Bakış**: Kompakt aralıklar, kullanıcı mesaj balonu renklendirmesi, yerel yazı tipi denetimleri ve özel CSS sağlar; yerel aramayı mesaj gövdeleri, kod blokları ve terminal komutlarına genişletir; Genel Bakış'ta görev ilerlemesini, alt ajan durumunu ve kotaları, arka plan sohbetleri bittiğinde ise görev çubuğu okunmamış sayacını gösterir.
- **Oturum eylemleri ve giriş yardımcıları**: Herhangi bir yanıttan yeni sohbet çatallayın, gönderilen mesajları yerinde düzenleyin, sohbetleri Markdown olarak dışa aktarın, **Birlikte aç >** ile dosyaları harici düzenleyicilerde satıra atlayarak açın, klasör sürükleyerek proje oluşturun, 20 MB üzerindeki yerel dosyaları yerel referanslara çevirin ve isteğe bağlı olarak uzun yapıştırılan metinleri `.txt` ekine dönüştürün.
- **Çoklu hesap geçişi ve TUN'suz proxy (varsayılan kapalı)**: Windows Credential Manager, macOS Keychain veya Linux Secret Service üzerinden birden fazla Google hesabını yalıtır; kota bittiğinde isteğe bağlı otomatik geçiş ve yalnızca Gemini çift pencere görünümü sunar; yerel proxy algılama, bağlantı denetimi ve HTTP/1.1 zorlama ile Antigravity'yi HTTP veya SOCKS5 üzerinden yönlendirir.
- **SSH uzak ve WSL2 desteği**: Sunucuya hiçbir şey kurmadan masaüstü SSH pencerelerinde uzak oturumları ve kullanım telemetrisini okur; Windows + WSL2 sistemler arası köprüleme, kimlik bilgisi yalıtımı ve yeniden başlatmaları yönetir.
- **Deneysel yapay zeka özellikleri (varsayılan kapalı)**: Düşünme çevirisi (yerleşik giriş gerektirmeyen motor veya özel yapay zeka modeli), otomatik yeni sohbet başlığı çevirisi, satır içi `Tab` niyet tahmini, 4 protokollü özel sağlayıcılar (OpenAI, OpenAI Responses, Anthropic, Gemini) ve yerel Codex ya da özel modellerle çalışan MCP harici alt ajanları sunar.

---

## Kararlı ve Beta

Powertools, aynı yerel ayarları ve kullanım verilerini paylaşan **Kararlı** ve **Beta** olmak üzere iki sürüm kanalı sürdürür.

| Öğe | Kararlı | Beta |
| --- | --- | --- |
| Sürüm hattı | `v2.20.x` | `v2.21.0-beta.x` |
| Varsayılan kanal | Yeni kurulumda etkindir | Ayarlar üzerinden isteğe bağlı etkinleştirilir |
| Sürüm sıklığı | Daha dengeli; doğrulanmış düzeltmelere ve istemci uyumluluğuna odaklıdır | Daha sık; yeni özellikleri olgunlaşırken kullanıma sunar |
| Önerilen kullanım | Öngörülebilir davranışın önemli olduğu günlük çalışmalar | Yaklaşan özellikleri denemek ve geri bildirim paylaşmak |

### Kanal nasıl değiştirilir

1. **Powertools -> Ayarlar** sayfasını açın ve herhangi bir ayar sekmesinin (örneğin **Sistem** veya **Hesaplar ve Proxy**) altındaki **Hakkında** bölümüne kaydırın.
2. **Güncelleme kanalı** seçeneğini **Beta** veya **Kararlı** olarak değiştirin, ardından yüklemek için **Güncellemeleri denetle** düğmesine tıklayın.
3. Beta'dan Kararlı kanala dönmek **zorunlu sürüm düşürme yapmaz**. Daha yeni bir Kararlı sürüm yayınlanana kadar eklenti mevcut derlemede kalır. Kanal değişikliği ayarları, kayıtlı hesapları ve yerel kullanım geçmişini korur.

### v2.20.0 Kararlı Sürümdeki Yenilikler

`v2.20.0-beta.x` sürümündeki aşağıdaki özellikler artık `v2.20.0` Kararlı sürümde yer almaktadır (yeni deneysel özellikler önce `v2.21.0-beta.x` kanalında yayınlanacaktır):

- **Çalışma alanı ve çevrimdışı önizlemeler**: Yazım kutusu Git durumu ve dal değiştirici çubuğu (çalışma alanı klasörünü açma, yerel dalları arama ve değiştirme, worktree dizinlerini inceleme, varsayılan kapalı); `.xlsx`, `.csv`, `.tsv` ve `.docx` için çevrimdışı Office önizlemesi (varsayılan kapalı); yerleşik tarayıcıda yerel HTML önizlemesi (varsayılan kapalı).
- **Yapay zeka yardımcıları ve harici alt ajanlar**: Harici alt ajanlar için yerel **Claude Code CLI** arka ucu; birleşik çok sütunlu sağlayıcı, model ve akıl yürütme düzeyi seçicisi; yazım kutusu istem geliştirici (varsayılan `Alt+Shift+E`, özel kısayol kaydı ve tek tıkla geri yükleme ile, varsayılan kapalı); ayrı çeviri hedef dili ve özel kenar çubuğu başlık çevirisi istemi.
- **Kota planlaması ve ek kaynaklar**: Yerel 7 günlük haftalık kota tempo çizgisi ve günlük bütçe rehberi; çevrimdışı kota anlık görüntüleri, hesap notları ve tıklayarak açılan tüketim eğrileri; yapılandırılabilir ek kullanım kaynakları (`agy` CLI birleştirme anahtarı, yerel T3 Code Antigravity ACP oturumlarını dahil etme ve isteğe bağlı güvenlik ön denetimi modellerini ekleme); istatistikler ve istek olayları genelinde gerçek yanıt modeli ve yönlendirme varyantı gözlemi.
- **Temalar, eşitleme ve arayüz seçenekleri**: Çoklu tema özel CSS yöneticisi (`pixel-mascots` dahil 4 yerleşik ön ayar, tema başına `.css` dosyaları ve ön ayar sıfırlama); gizli olmayan ayarlar, CSS temaları, özel sözlükler ve hesap notları için WebDAV eşitlemesi; macOS animasyon kare hızı üst sınırı (15 ile 60 FPS arası); kenar çubuğu oluşturma tarihi ön ekleri, ana düşünme bloklarını otomatik genişletme, MCP araç kartlarını otomatik daraltma; yerel algılamalı seçilmiş tamamlayıcı uzantılar dizini.

---

## Küçük Ama Havalı Özellikler

<p align="center">
  <img src="./images/card-border-beam.webp" alt="Çalışan yazım kutusu kenar ışını önizlemesi" width="100%" />
</p>

<p align="center">
  <img src="./images/card-sidebar-beam.webp" alt="Kenar çubuğu çalışan sohbet kenar ışını önizlemesi" width="100%" />
</p>

<p align="center">
  <img src="./images/card-progress-orb.webp" alt="3D görev ilerlemesi parçacık küresi önizlemesi" width="100%" />
</p>

- **Çalışan yazım kutusu kenar ışını (varsayılan kapalı)**: Ajan çalışırken yazım kutusunun çevresinde hafif bir WebGL gölgelendirici çalıştırır ve boşa geçince işlemeyi durdurur; 6 renk paleti ve `0.25x - 2.0x` hız ayarı sunar.
- **Kenar çubuğu çalışan kenar ışını (varsayılan kapalı)**: Kenar çubuğundaki etkin sohbetleri **Alt tarama**, **İç nabız** veya **Dış nabız** stilleriyle vurgular, onay beklerken kehribar rengine döner.
- **3D görev ilerlemesi küresi (ayrıca kapatılabilir)**: Sağdaki Genel Bakış Görev ilerlemesi kartında 5 canlı durum (Çözülüyor, Aranıyor, Çalışıyor, Oluşturuluyor ve Bağlanıyor) arasında şekil değiştiren bir 3D parçacık küresi çizer ve pencere odaksız veya gizliyken otomatik olarak duraklatılır; yalnızca kontrol listesi ile nokta çubuğunu tutmak için **Ayarlar -> İstatistik ve Sohbet** altından bağımsız olarak kapatılabilir.

---

## Kurulum

> Gereksinimler: Antigravity kurulmuş ve en az bir kez başlatılmış olmalıdır. Yerel Node.js `>= 22.13` kullanır veya Antigravity ile gelen `agy-node` sürümüne geçer. `npm install` ya da yönetici yetkisi gerekmez.

### Seçenek 1: Bir Ajana Kurdurma (Önerilen)

Antigravity'ye veya başka bir yerel kodlama ajanına şu istemi gönderin:

> Lütfen https://github.com/WhiteBr1ck/agy-powertools adresinden Agy Powertools'u kur. Önce README_EN.md ve docs/INSTALL_AGENT.md dosyalarını oku, ardından yerel Node.js veya Antigravity'nin yerleşik çalışma zamanını kullanarak projenin birleşik yükleyicisini çalıştır. Diğer tüm eklentileri, hesap ayarlarını ve sohbet geçmişini koru ve çalışan istemciyi zorla kapatma. Kurulum sonrasında sürümü doğrula ve istemciyi yeniden başlatmak gerekirse bana hatırlat.

Ayrıntılar için [Ajan kurulum rehberi](INSTALL_AGENT.md) belgesine bakın.

### Seçenek 2: Komut Satırı

[Releases](https://github.com/WhiteBr1ck/agy-powertools/releases) sayfasından en son ZIP paketini indirip çıkarın (veya bu depoyu klonlayın), ardından şu komutu çalıştırın:

```powershell
# Windows (PowerShell)
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

```sh
# macOS / Linux / WSL2
sh ./install.sh
```

Yeniden kurulum kayıtlı ayarları korur ve Antigravity'yi zorla kapatmaz. Görevinizi bitirdikten sonra Antigravity'yi yeniden başlatın; sol kenar çubuğunda **Powertools** görünecektir. macOS'ta özgün uygulamayı açmak gerektiğinde hata ayıklama bayrağıyla bir kez otomatik yeniden başlatma yapar veya Ayarlar'dan `~/Applications/Antigravity (Powertools).app` konumunda doğrudan başlatma uygulaması oluşturabilirsiniz (Dock'a sabitlenirse macOS paket kimliği eşleşmesi nedeniyle özgün imzalı uygulama ayrı bir Dock simgesi olarak açılır; başlatıcıyı istediğiniz zaman **Ayarlar -> Sistem** bölümünden veya Çöp Sepeti'ne taşıyarak kaldırabilirsiniz).

**İlk başlatmada bağlantı kurulamıyor ve Powertools görünmüyorsa** (TUN veya sistem proxy’si yokken): Antigravity çevrimdışıyken eklentileri kapatır. Windows’ta Antigravity’den tamamen çıkın ve PowerShell’de kendi bağlantı noktanızla bu komutu çalıştırın. Ardından Powertools hesap ve ağ ayarlarından yerleşik proxy’yi açın.

```powershell
$env:HTTP_PROXY = $env:HTTPS_PROXY = 'http://127.0.0.1:7890'
Start-Process "$env:LOCALAPPDATA\Programs\antigravity\Antigravity.exe" -ArgumentList '--proxy-server=http://127.0.0.1:7890'
```

### Güncelleme ve Kaldırma

- **Uygulama içi güncellemeler**: **Powertools -> Ayarlar -> Hakkında -> Güncellemeleri denetle** yolunu açın ve **Güncellemeyi yükle** seçeneğine tıklayın. Paketler SHA-256 ile doğrulanır ve başlatma başarısız olursa otomatik olarak geri alınır.
- **Kaldırma**: `powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1` (Windows) veya `sh ./uninstall.sh` (macOS / Linux / WSL2) komutunu çalıştırın. Tercihleri korumak için `--keep-settings` ekleyin. Yerel sohbet geçmişi, hesaplar ve diğer eklentiler etkilenmez.

---

## Yapılandırma

Tüm seçenekler **Powertools -> Ayarlar** altındaki 6 kategorili sekmede canlı olarak uygulanır; sekmeler arası arama, bölüm bazında sıfırlama, JSON dışa/içe aktarma ve tam sıfırlama desteklenir.

<details>
<summary><strong>Tüm ayarları, ortam değişkenlerini ve yolları genişlet</strong></summary>

### Genel

| Ayar | Varsayılan | Açıklama |
| --- | --- | --- |
| Powertools'u etkinleştir | Açık | Ana anahtar; kayıtlı ayarları koruyarak arayüz geliştirmelerini duraklatır |
| Dil | Sistem dili | 13 arayüz dili arasından seçim yapın |
| Yerel yazı tipi ve kalınlık | İstemci varsayılanı | Yerel yazı tiplerini arayın ve arayüz/kod yazı tipi ile kalınlığını ayarlayın (terminal varsayılanını korur) |
| Kompakt düzen | Açık | İstemci yazı tipi boyutunu korurken satır yüksekliğini, blok boşluklarını ve araç satırlarını daraltır |
| Kullanıcı mesaj balonlarını renklendir | Kapalı | Ön ayarlar, özel renk ve yoğunlukla kullanıcı mesajlarına arka plan tonu ve kenarlık ekler |
| Özel CSS | Kapalı | Canlı yeniden yüklenen yerel `custom.css`; Beta 4 yerleşik ön ayarlı çoklu tema yöneticisi ekler |
| Başlık çubuğu hızlı genel bakış | Kapalı | Etkin sohbetin üzerinde Powertools açılır penceresini açan sağ üst tetikleyici ekler |

### Animasyon ve Kenar Çubuğu

| Ayar | Varsayılan | Açıklama |
| --- | --- | --- |
| Animasyon kare hızı (Beta) | Ekrana uydur | macOS'ta durum göstergeleri ve 3D küre işlemesini 15, 24, 30, 45 veya 60 FPS ile sınırlar |
| Çalışan yazım kutusu kenar ışını | Kapalı | Çalışırken 6 palet ve hız kaydırıcısıyla hareketli kenar ışını |
| Yazım kutusu kota halesi | Kapalı | Pencere ve ton seçenekleriyle yazım kutusu kenarı boyunca kalan kotayı çizer |
| Kenar çubuğu çalışan kenar ışını | Kapalı | Kenar çubuğundaki etkin sohbetlerde tarama veya nabız kenarlığı (onay beklerken kehribar) |
| Kenar çubuğu başlıklarında oluşturma tarihini göster (Beta) | Kapalı | Kayıtlı başlıkları değiştirmeden soluk `MM-DD` oluşturma tarihi ön eki ekler |
| Kenar çubuğu çalışan sohbetler grubu | Kapalı | Etkin sohbetleri, alt ajanları ve onay öğelerini kenar çubuğunun üstüne sabitler |
| Proje başına sohbet sayısı | `Varsayılan (6)` | Proje başına görünen sohbetleri ayarlar (`Varsayılan (6)`, `1-10` veya `Tümünü göster`) |
| Görev çubuğu okunmamış rozeti | Açık | Arka plan sohbetleri bittiğinde pencere başlığında `(N)` okunmamış sayacı gösterir |
| Kalıcı taslak / Genel Bakış'ı açık tut | Açık | Tur gezinmesini görünür tutar ve sohbetler arasında Genel Bakış panel durumunu korur |
| Dar pencerelerde Genel Bakış'ı sabitle | Kapalı | Dar pencerelerde Genel Bakış'ı sabit tutar (Genel Bakış iğnesiyle de değiştirilebilir) |
| Yazım kutusu worktree ve dal çubuğu (Beta) | Kapalı | Yazım kutusunun üstünde çalışma alanı yolunu ve aranabilir yerel Git dal seçicisini gösterir |

### İstatistik ve Sohbet

| Ayar | Varsayılan | Açıklama |
| --- | --- | --- |
| Harici kullanım kaynaklarını birleştir | CLI açık / diğerleri kapalı | `agy` CLI kullanımını birleştirir; Beta bağımsız CLI anahtarı, yerel T3 Code ACP ve güvenlik ön denetimi modelleri ekler |
| Maliyet temeli / Token birimi / Para birimi | Standart / `K/M/B` / `USD` | Standart/promosyon tarifeleri, kompakt/Çince birimler ve canlı kurlu 16 para birimi seçin |
| Bağlam halkası / Hız ve istatistikler | Açık | Anlamsal, soluk veya yalnızca simge stilleriyle bağlam dökümü ve hız göstergesi |
| Yazım kutusu kota göstergesi | Kapalı | Bağlam halkasının yanında `Otomatik`, `5s`, `Haftalık` veya eş merkezli `5s + Haftalık` kota gösterir |
| Görev ilerlemesi / Genel Bakış kotası | Açık / Kapalı | 3D küre (ayrıca kapatılabilir), 20 noktalı ilerleme çubuğu, adım listesi ve hesap/Codex kotaları |
| Alt ajan istatistikleri / Tur süresi / Alt bilgi | Açık / Açık / Kapalı | Alt ajan başına kullanım, tur süresi başlıkları (araçlar için tıklayın) ve yanıt alt bilgi istatistikleri |
| Aşama güncellemeleri / Paralel arama ve okuma | Kapalı / Kapalı | Tamamlandığında daralan kısa ilerleme güncellemeleri; dosya okumalarını toplulaştırmak için isteğe bağlı yönlendirme |
| Düşünme bloklarını otomatik genişlet (Beta) | Kapalı | Elle daraltmaya saygı göstererek ana sohbet düşünme bloklarını genişletilmiş tutar |
| MCP araç kartlarını otomatik daralt (Beta) | Kapalı | Etkin, bekleyen veya hatalı kartları gizlemeden biten (veya varsayılan) MCP araç kartlarını daraltır |
| Yerel seçicide tam metin arama | Açık | Yerel arama içinde mesaj gövdelerini, kod bloklarını ve terminal komutlarını arar |
| Dallandırma / Düzenleme / Dışa aktarma / Dosya menüsü | Açık | Oturum çatallama, yerinde düzenleme, Markdown dışa aktarma, **Birlikte aç >** ve yapıştırılan `ssh` ayrıştırma |
| Uzun yapıştırılan metni otomatik ekle | Kapalı | Eşik üzerindeki düz metni (`1K-8K` karakter) özel `.txt` eklerine dönüştürür |
| Office önizlemesi (Beta) | Kapalı | Arama, sayfalar ve ana hat içeren çevrimdışı `.xlsx`, `.csv`, `.tsv` ve `.docx` önizlemesi |
| Yerel HTML önizlemesi (Beta) | Kapalı | Rastgele loopback belirteciyle yerel `.html` / `.htm` dosyalarını yerleşik tarayıcıda açar |
| Klasörleri kenar çubuğuna bırak | Açık | Proje oluşturmak veya açmak için yerel klasörleri kenar çubuğuna sürükleyin |

### Hesaplar ve Proxy

| Ayar | Varsayılan | Açıklama |
| --- | --- | --- |
| Çoklu hesap geçişini etkinleştir | Kapalı | Risk bildirimiyle isteğe bağlı etkinleştirme; kenar çubuğu seçicisi, Claude/GPT kotasını gizleme seçeneği ve otomatik geçiş |
| Uygulama proxy'si (TUN'suz) | Kapalı | Otomatik algılama, bağlantı denetimi, HTTP/1.1 zorlama ve doğrudan kısayol içeren HTTP / SOCKS5 / HTTPS proxy |

### Sistem

| Ayar | Varsayılan | Açıklama |
| --- | --- | --- |
| macOS otomatik yeniden başlatma / Doğrudan başlatma uygulaması | Açık / İsteğe bağlı | Soğuk başlangıçta hata ayıklama bayrağıyla bir kez otomatik yeniden başlatır veya `~/Applications` başlatıcısı oluşturur |
| Bağlam hedefi (Deneysel) | `Varsayılan` | `Varsayılan`, `256K`, `500K` veya `1M` seçin (`Varsayılan` istemci davranışını değiştirmez) |
| Çoklu cihaz kullanım eşitlemesi | Kapalı | Gizliliği koruyan dışa aktarmayla paylaşılan klasör veya SSH üzerinden kullanımı toplar (sohbet gövdeleri hariç) |
| WebDAV eşitlemesi (Beta) | Kapalı | Kimlik bilgilerini yüklemeden gizli olmayan ayarları, CSS temalarını, özel sözlükleri ve hesap notlarını eşitler |
| Ayar yedekleme ve sıfırlama | - | Taşınabilir JSON ayarlarını (gizli veriler hariç) dışa/içe aktarın veya varsayılanları geri yükleyin |
| Güncelleme kanalı | `Kararlı` | Hakkında bölümünden zorunlu sürüm düşürme olmadan Kararlı ve Beta arasında geçiş yapın |

### Gelişmiş (Beta)

| Ayar | Varsayılan | Açıklama |
| --- | --- | --- |
| Düşünme / Etkinlik çevirisi | Kapalı | Yerleşik ücretsiz motor veya özel yapay zeka modeliyle düşünme bloklarını ve adım özetlerini çevirir; Beta bağımsız hedef dil ekler |
| Yeni sohbet başlıklarını otomatik çevir | Kapalı | Hedef dil dışındaki otomatik oluşturulan başlıkları yerinde çevirir; Beta özel istem ekler |
| Yazım kutusu niyet tahmini | Kapalı | Boş ve beklemedeki yazım kutularında satır içi `Tab` devam önerileri |
| Yazım kutusu istem geliştirici (Beta) | Kapalı | Çalışma alanı bağlamını kullanarak `Alt+Shift+E` (özelleştirilebilir kısayol) ile taslağı yerinde yeniden yazar ve tek tıkla geri yükler |
| Alt ajanlar (Powertools) | Kapalı | Yerel depo görevlerini MCP üzerinden yerel Codex, Claude Code CLI (Beta) veya özel modellere devreder |
| Özel sağlayıcılar ve model seçici | - | Birleşik çok sütunlu seçimle OpenAI, OpenAI Responses, Anthropic ve Gemini sağlayıcılarını yapılandırın |

### Ortam Değişkenleri ve Yollar

| Ad / Yol | Açıklama |
| --- | --- |
| `ANTIGRAVITY_USER_DATA_DIR` | Yalıtılmış profiller için özel Antigravity kullanıcı veri dizini |
| `ANTIGRAVITY_CLI_DATA_DIR` | Özel `agy` CLI veri dizini (varsayılan `~/.gemini/antigravity-cli`) |
| `ANTIGRAVITY_CDP_PORT_FILE` | `DevToolsActivePort` için açık yol (`AGY_BROWSER_ACTIVE_PORT_FILE` da dikkate alınır) |
| `~/.gemini/config/plugins/agy-powertools/` | Kurulu eklenti dosyaları ve çalışma zamanı betikleri |
| `~/.gemini/antigravity/plugin_data/agy-powertools/` | Kayıtlı ayarlar, hesap üst verileri, kota geçmişi ve fiyat önbelleği |

</details>

---

## Topluluk Uzantıları

Aşağıdaki uzantılar topluluk yazarları tarafından bağımsız olarak geliştirilip yayınlanır ve resmi Powertools sürümleriyle birlikte gelmez. Belgelenmiş sınırlar içinde Powertools ile yan yana çalışırlar; kurulum, uyumluluk ve hata bildirimleri her projenin kendi deposuna aittir. Kurmadan önce üçüncü taraf kodlarını inceleyin.

- **[agy-supplier-models](https://github.com/holoiallo/agy-supplier-models)** (geliştirici: [`@holoiallo`](https://github.com/holoiallo), [Releases](https://github.com/holoiallo/agy-supplier-models/releases)): Ana sohbet kullanımı ve araç çağrıları için üçüncü taraf modelleri yerel model seçicide göstermek üzere Powertools özel sağlayıcı ayarlarını yeniden kullanır.
- **[agy-colab-panel](https://github.com/cyscjl/agy-colab-panel)** (geliştirici: [`@cyscjl`](https://github.com/cyscjl), [Releases](https://github.com/cyscjl/agy-colab-panel/releases)): Canlı tutma ve otomatik kuyruk desteğiyle Antigravity içinde Google Colab CU bakiyesini ve RAM/GPU kullanımını görüntüler.
- **[agy-powertools-mods-windows-tray](https://github.com/Arcueid77/agy-powertools-mods-windows-tray)** (geliştirici: [`@Arcueid77`](https://github.com/Arcueid77), [Releases](https://github.com/Arcueid77/agy-powertools-mods-windows-tray/releases)): Küçültülen Antigravity pencerelerini sistem tepsisine gizleyip istendiğinde geri yükleyen isteğe bağlı Windows x64 tepsi yardımcısı.
- **[agy-powertools-mods-agent-commander](https://github.com/buguoshixc/agent-commander)** (geliştirici: [`@buguoshixc`](https://github.com/buguoshixc), [Releases](https://github.com/buguoshixc/agent-commander/releases)): Yerel ACP/CLI kodlama ajanlarını (DSH, Qoder Desktop/CLI, OpenCode, Gemini CLI) Powertools alt ajanlarına ve resmi MCP aracına bağlar.

**Tamamlayıcı uzantı geliştirme**: [Tamamlayıcı Eklenti Geliştirme Rehberi](COMPANION_PLUGINS.md) belgesine bakın. Yeni uzantılar `agy-powertools-mods-<slug>` dizin ve kimlik adlandırma kuralına uymalı, Powertools dosyalarını değiştirmeden `~/.gemini/config/plugins/` altına yan yana kurulmalı, enjekte edilen DOM köklerini `data-agy-ext-root` ile işaretlemeli ve paylaşılan tema CSS değişkenleri ile sağlayıcı üst verilerini salt okunur kipte okumalıdır. Ayarlar dizininde yer almak için kaydınızı `plugins/registry.json` dosyasına ekleyen bir pull request açın.

---

## Sürüm Notları

### v2.20.31

**Hata Düzeltmeleri**
- **ai** Yapay zekâ hizmeti yalnızca akışlı çıktıyı desteklediğinde veya önce düşünen bazı modellerde niyet tahmini ve istem geliştirmenin sonuç vermemesi düzeltildi (#952, PR #953)
- **privacy** Yapıştırılan isteklerdeki çerezlerin ve bazı oturum belirteçlerinin yapay zekâ hizmetine gönderilmeden önce gizlenmemesi düzeltildi (#955, PR #956)

### v2.20.30

**Hata Düzeltmeleri**
- **subagents** Swarm üyeleri arka plan görevlerini beklerken kenar çubuğunda alt görev sayısının eksik görünmesi düzeltildi (PR #948)
- **subagents** Codex alt ajan panelinin araç çağrısından sonra aynı metni iki kez göstermesi düzeltildi (#945, PR #946)
- **requests** Dar pencerelerde istek tablosunun yatay kaydırma gerektirmesi düzeltildi (#950)
- **files** Hücrede tırnak işareti olduğunda CSV önizlemesinin dosyanın kalanını tek hücreye koyması düzeltildi (PR #944)

### v2.20.29

**Yeni Özellikler**
- **plugins** Yardımcı eklenti dizinine Mobile Web (bilgisayardaki Antigravity’yi telefon tarayıcısından kullanma) ve ZMemory (Markdown ile proje belleği) eklendi (PR #863, PR #931)

**Hata Düzeltmeleri**
- **context** Başka bir bilgisayardaki konuşmada bağlam kategorilerinin görünmemesi ve hızın eski bir istekte kalabilmesi düzeltildi (#936)
- **sidebar** Kenar çubuğundaki önizleme kartının arkasında Antigravity’nin kendi kartının kısa süre görünmesi düzeltildi (#938)
- **requests** Bazı dillerde istek tablosundaki metinlerin üst üste binmesi düzeltildi (#939, PR #940)
- **files** Hücrede satır sonu olduğunda CSV önizlemesinin sütunları yanlış ayırması düzeltildi (PR #935)

<details>
<summary>v2.20.28 / v2.20.0</summary>

### v2.20.28

**Yeni Özellikler**
- **plugins** Yardımcı eklenti dizinine Family Usage eklendi. Aile grubundaki cihazların kullanımını bir araya getirir (PR #925)

**Hata Düzeltmeleri**
- **accounts** Başka konuşmalar çalışırken geri sayım bittiğinde otomatik hesap geçişinin açıklama olmadan yapılmaması düzeltildi. Artık beklediği gösterilir ve konuşmalar bitince geçiş yapılır
- **accounts** Otomatik geçiş 5 saatlik kotayı, haftalık kotayı ve planı birlikte değerlendirir; 5 saatlik kotası biraz yüksek diye haftalık kotası az olan hesabı seçmez
- **proxy** Tek bir proxy bağlantı zaman aşımının alt aracı görevini sonlandırması düzeltildi. Adım artık otomatik olarak yeniden denenir (#914)
- **files** Windows’ta bir dosya VS Code veya başka bir düzenleyicide açılırken pencerenin bazen gizli kalması düzeltildi (#927, PR #932)
- **wsl** WSL’de bir dosyanın klasörünü açma seçeneğinin her zaman Belgeler klasörünü açması düzeltildi (#929)
- **macos** macOS ve Linux’ta otomatik yeniden başlatmanın bazen yeni açılan pencereyi kapatması düzeltildi (#934)

### v2.20.27

**Hata Düzeltmeleri**
- **update** Windows’ta başka bir program eklenti klasörünü kullanırken uygulama içi güncellemenin başarısız olup eski sürüme dönmesi düzeltildi. Bu sürüme güncelleme de başarısız olursa bir kez elle yükleyin (#910)
- **accounts** Kota bitti mesajı İngilizce olmadığında hesabın bazen otomatik olarak değişmemesi düzeltildi
- **subagents** Kimi K3, GLM-5.4, MiniMax M4 ve Qwen4 için bağlam uzunluğunun çok küçük gösterilmesi ve konuşmanın erken sıkıştırılabilmesi düzeltildi (#912)
- **subagents** Yardımcı eklenti yavaş başladığında alt ajan modellerinin yüklenmemesi düzeltildi (#909)

### v2.20.26

**Yeni Özellikler**
- **plugins** Token kullanımının dökümünü gösteren Token Stats, yardımcı eklenti listesine eklendi (PR #895)

**Hata Düzeltmeleri**
- **overview** Sabitlenmiş Genel Bakış paneli kısayol veya düğmeyle daraltıldıktan sonra sağda görünmeyen ama tıklanabilen bir alan kalması düzeltildi (PR #889)
- **overview** Genel Bakış’a kart ekleyen başka bir yardımcı eklentiyle kullanıldığında kartların sürekli yer değiştirmesi düzeltildi (PR #887)
- **quota** Kota başka bir cihazda kullanıldıktan sonra haftalık kota tahmininin `-` olarak kalabilmesi düzeltildi (#896)
- **wsl** Başka bir bilgisayar WSL’ye SSH ile bağlandığında veya WSL’de Antigravity’nin Linux sürümü çalıştığında Windows penceresinde bağlam ve hızın tekrar tekrar kaybolması düzeltildi (#897)
- **files** Geçerli proje klasörünün dışındaki bir Office dosyası önizlenemediğinde nedeni gösterilir (#829)

### v2.20.25

**Hata Düzeltmeleri**
- **subagents** Tamamlanan alt ajanların, başlattıkları bir program hâlâ çalıştığı için beklemeye devam etmesi veya zaman aşımına uğrayıp sonucu kaybetmesi düzeltildi
- **sidebar** Antigravity 2.43 ve sonrasında kenar çubuğunda proje başına gösterilen sohbet sayısını değiştirmenin etkisiz kalması düzeltildi (PR #880)

### v2.20.24

**Hata Düzeltmeleri**
- **quota** Yeni döngü başladıktan veya kota döngü ortasında geri yüklendikten sonra tahminlerin hâlâ aşırı yüksek çıkabilmesi düzeltildi (#885)
- **updates** Bazı Node.js sürümlerinde güncellemelerin proxy üzerinden indirilememesi düzeltildi. Bu sürüme güncelleme yine başarısız olursa proxy’yi geçici olarak kapatıp yeniden deneyin veya elle kurun (#886)
- **proxy** IP adresi olarak girilen HTTPS adreslerine proxy üzerinden bağlanılamaması düzeltildi (#874, PR #876)
- **subagents** Codex alt ajanlarının bir çalıştırmanın toplam kullanımını bağlam kullanımı gibi gösterip yanlışlıkla %100 yazması düzeltildi (#871)

### v2.20.23

**Hata Düzeltmeleri**
- **quota** Noel sıfırlaması gibi kota döngü ortasında geri yüklendikten sonra tahminlerin aşırı yüksek çıkması veya `-` görünmesi düzeltildi (#862, #865)
- **quota** Kota birkaç dakika geç düşüldüğünde bunun başka bir cihazın kullanımı sayılması ve tahminin yükselmesi düzeltildi (#857)
- **compatibility** Yavaş bilgisayarlarda başlangıçtan sonra eklentinin görünmemesi ve yanlış uyumsuzluk bildirmesi düzeltildi (#858)
- **fonts** Yazı tipi listesinin kaydırma çubuğu sürüklenirken oluşabilen donma düzeltildi (#838)
- **remote-control** Diğer cihazlardaki sohbetlerde eski mesajlar yüklenirken yaşanan takılmalar azaltıldı (#845)
- **progress** Sonraki yanıtlar bittikten sonra eski ve tamamlanmamış görev listesinin görünmeye devam etmesi düzeltildi (#864)
- **sync** Eşitleme klasörünün trafiği azaltıldı; büyük geçmişler daha seyrek eşitlenir (#850)

### v2.20.22

**Hata Düzeltmeleri**
- **fonts** Çok sayıda yazı tipi yüklüyken yazı tipi listesi açıldığında uygulamanın donması düzeltildi (#838, PR #848)
- **remote-control** Diğer cihazlardaki sohbetlerin yükleniyor ekranında kalması ve eski mesajların sık sık yüklenememesi düzeltildi (#845, PR #849)

### v2.20.21

**Hata Düzeltmeleri**
- **accounts** Kota bittiği halde az miktarda kalan gösterildiğinde otomatik hesap değiştirmenin çalışmaması düzeltildi. Orchestrator (Neon / Carbon) ve özel sağlayıcı modelleri için artık uygun hesaplar bulunuyor, geçerli modeli desteklemeyen hesaplar atlanıyor (#833)
- **auto-allow** Antigravity kendi İngilizce dışındaki arayüzünü kullanırken izin isteklerinin otomatik onaylanmaması düzeltildi (#840)
- **providers** CommandCode isteklerinin oturum kimliği eksik olduğu için reddedilmesi düzeltildi (#839)
- **updates** Harici alt ajanlar çalışırken otomatik güncellemeler ertelenir, böylece süren işler kesilmez (PR #844)
- **install** `.gemini` bir exFAT sürücüsündeyken kurulum ve güncellemenin başarısız olması düzeltildi (#843)
- **git** Bir etiketle aynı ada sahip dalların giriş kutusu listesinde yanlış görünmesi ve bu dallara geçilememesi düzeltildi (PR #834)

### v2.20.20

**Hata Düzeltmeleri**
- **prompt-enhance** İstem geliştirme artık `@dosya` başvurularını ve eğik çizgi komutlarını kaybetmiyor. Sorular soru olarak kalır, kod değiştirme isteğine dönüşmez
- **overview** Pencere farklı ölçekli ekranlar arasında taşındığında Genel Bakış panelinin kaybolması düzeltildi (PR #832)
- **proxy** Yalnızca parola içeren proxylerin uygulama içi yeniden başlatmadan sonra parolayı kaybedip bağlanamaması düzeltildi (PR #827)
- **subagents** Harici alt ajanı beklemeyi başka bir konuşma devraldığında yine de ilk konuşmanın uyandırılması düzeltildi (#828)

### v2.20.19

**Hata Düzeltmeleri**
- **translate** Düşünme bittikten sonra tüm bloğun yeniden çevrilmesi düzeltildi. Çevrilmiş paragraflar korunur, yalnızca eksik olanlar çevrilir (#822)
- **remote-control** Uzun Remote Control konuşmalarında bağlam, hız ve kullanımın görünmemesi düzeltildi. Aşırı uzun konuşmalarda yine de görünmeyebilir (PR #810)

### v2.20.18

**Hata Düzeltmeleri**
- **compat** Antigravity 2.43.0 ayar satırı yapısındaki değişikliğe uyum sağlanarak güncelleme sonrası uyumluluk korumasının eklenti yüklemesini engellemesi düzeltildi (#817, #819, PR #812)
- **i18n** Antigravity 2.42+ / 2.43.0 resmi çok dilli arayüzünde kenar çubuğu grup stili eşitleme, sağ tık menüsü, yalnızca son yanıtı kopyalama, canlı oturum durumu algılama ve Türkçe süre etiketi eşleştirme düzeltildi (PR #821)

### v2.20.17

**Hata Düzeltmeleri**
- **overview** Kota yenilenirken etkin haftalık dönem aralığı korunarak Genel Bakış sayfasının bugünkü kullanım ile haftalık kullanım arasında gidip gelmesi düzeltildi

### v2.20.16

**Yeni Özellikler**
- **plugins** Topluluk eklenti dizinine Project Style (proje bazlı renk geçişi, simge ve okunmamış rozeti, PR #791) ve Command Hang Guard (sessiz takılmaları önlemek için arka plan komut bildirim zaman aşımını sınırlar, PR #808) eklendi

**Hata Düzeltmeleri**
- **settings** Ortak çeviri motoru ve hedef dil ayarları Çeviri grubunun üstüne taşındı, üç alt paneldeki yinelenen seçiciler kaldırıldı ve yapay zeka dışı motorlarda boş başlık paneli gizlendi (#807)
- **quota** Aynı dönem içinde sıfırlama saati hafifçe kaydığında haftalık kota başlangıç zamanının yanlış hesaplanması düzeltildi
- **accounts** Hesap geçişi ve Remote-SSH kota okuma için Antigravity 2.40 birleşik oturum belirteci dosya biçimi desteklendi (#655)
- **sidebar** Tamamlanan sohbetlerden ve kalan alt ajanlardan gelen eski çalışma durumları bastırılarak kenar çubuğu efektlerinin ve rozetlerinin takılı kalması önlendi (PR #792)
- **sidebar** Kenar çubuğu başlangıçta geç yüklendiğinde proje başına görünür sohbet sınırı otomatik olarak yeniden uygulandı (#800, PR #804)
- **providers** Özel sağlayıcı API anahtarı uzunluk sınırı 512 karakterden 8192 karaktere çıkarıldı ve geçersiz kayıtlar atlandığında uyarı günlüğü eklendi (#801, PR #802)
- **intent** Giriş niyeti tahmininde Gemini akıl yürütme modellerinin çıktı token bütçesi artırılarak boş öneri dönmesi düzeltildi (#795, PR #796)
- **macos** Yeniden adlandırılmış veya yeniden paketlenmiş Antigravity.app paketleri yalnızca dosya adıyla değil uygulama kimliğiyle de tanınacak şekilde düzeltildi (PR #786)

### v2.20.15

**Hata Düzeltmeleri**
- **codex** Codex harici alt ajanının dosya düzenlemelerinde `(+0 -0)` göstermesi düzeltildi: gerçek eklenen/silinen satır sayıları ve farklar yerel oturum kayıtlarından alınır, sayı yoksa işlem türü gösterilir

### v2.20.14

**Yeni Özellikler**
- **remote-control** Tek pencereli Remote Control (`rc~`) oturumları için SSH kurulumu olmadan canlı bağlam halkası, üretim hızı, TTFT, Genel Bakış tur detayları, görev ilerlemesi ve alt ajan istatistikleri eklendi (#777)
- **subagents** Arka planda çalışan veya yanıt bekleyen harici alt ajanlar giriş kutusu üstündeki tek satırlık çubukta gösterilir, tek tıkla canlı çıktıyı açar ve giriş ışığıyla eşzamanlı çalışır (#772, #778)
- **context** Bağlam Hedefi varsayılan ayarına ve sohbet içi geçiş çubuğuna 400K seçeneği eklendi (#780)
- **providers** OpenCode Go isteklerine yalıtılmış oturum başlıkları eklenerek sağlayıcı hız sınırı redleri önlendi (#527, #783)

**Hata Düzeltmeleri**
- **remote-control** Tilde içeren Remote Control (`rc~`) sohbet kimliklerinde kenar çubuğu ışığı, giriş ışığı, üzerine gelme önizlemesi, ön yükleme, dallanma ve taslak ayrımının bozulması düzeltildi (PR #776)
- **sidebar** Kenar çubuğu çalışma ışığı ve izleme grubunun çizim yükü ile durum önbelleği iyileştirilerek CPU ve GPU kullanımı belirgin biçimde düşürüldü (#785)
- **install** Windows kullanıcı klasörü ASCII dışı gerçek bir dizine bağlanan dizin bağlantısı olduğunda kurulum ve uygulama içi güncellemenin başarısız olması düzeltildi (#779)
- **wsl** WSL2 ortamında Windows kullanıcı adı ASCII dışı karakter içerdiğinde hata ayıklama bağlantı noktası yolunun çözülememesi düzeltildi (PR #781)
- **i18n** 13 dilin tamamında "Message from parent agent" sabit çevirisi düzeltildi (#784)

### v2.20.13

**Hata Düzeltmeleri**
- **models** Eski "Gemini 4 X" ve güncel "Gemini X" model adları Özet, İstekler, Fiyatlar ve filtrelerde tek bir model altında birleştirildi (#771, PR #775)

### v2.20.12

**Yeni Özellikler**
- **sidebar** Sohbetleri veya projeleri arşivlemeden önce onay penceresi gösterme seçeneği eklendi (varsayılan kapalı, yanlışlıkla arşivlemeyi önlemek için odak İptal düğmesinde başlar) (PR #768)
- **plugins** Topluluk yardımcı eklenti dizinine Delete Guard (Turbo modu için iki katmanlı silme koruması, şu an Windows x64) eklendi (PR #773)

**Hata Düzeltmeleri**
- **pricing** Google AI Studio fiyat sayfasının yeni tablo biçimi desteklenerek Stable kanalında fiyat yenileme hatası giderildi (PR #765)
- **webdav** WSL altında WebDAV parolasının Windows Kimlik Bilgisi Yöneticisine kaydedilememesi sorunu giderildi (#767, PR #769)

### v2.20.11

**Hata Düzeltmeleri**
- **pricing** Antigravity 2.42.0 sürümündeki "4" içermeyen Gemini model adları ve yerleşik Gemini Helium resmi taban fiyatı desteklenerek boş maliyet ve duran kota bütçesi hesabı düzeltildi (#763, PR #762)
- **routing** "4" içermeyen Gemini görünen adları eşleşen yanıt modelleriyle birlikte tanınarak hatalı çapraz aile uyarıları giderildi (#761, PR #762)
- **accounts** Aynı eşleştirme ücretsiz hesap korumalarına ve hesap model uyumluluk kontrollerine uygulandı (PR #762)
- **hooks** Harici alt ajanlar kapalıyken uyandırma kancası otomatik devre dışı bırakılarak normal MCP çağrılarındaki gereksiz Node başlatmaları önlendi (#757)
- **i18n** Antigravity 2.42.0 resmi çok dilli çalışma süresi etiketleri ve kenar çubuğu yerel bilgisayar alt başlığı gizleme desteği eklendi

### v2.20.10

**Yeni Özellikler**
- **sidebar** Sol kenar çubuğundaki yerel proje ve sohbetlerdeki "This computer" ekini gizlemek için isteğe bağlı ayar (varsayılan kapalı) eklendi, proje adları için daha fazla alan açıldı (PR #755)
- **plugins** Topluluk eşlikçi eklenti dizinine Auto Skill (sorun kaydı ve kademeli Skill yönetimi) eklendi (PR #727)

**Hata Düzeltmeleri**
- **linux** Antigravity 2.42.0 ile Linux yürütülebilir dosyasının ve masaüstü girişinin `antigravity-app` olarak yeniden adlandırılması desteklendi, algılama ve başlatma kurtarma düzeltildi (#747, PR #754)
- **preview** Tırnak içindeki belge özniteliklerinde kaçışsız `>` karakteri bulunduğunda Office önizlemesinin hata vermesi düzeltildi (PR #730)
- **wsl** Sürücü kökünden sonra seçenek ayırıcısı gelmediğinde WSL sürücü bağlama ayrıştırmasının hatalı eşleşmesi düzeltildi (PR #737)
- **update** Sürüm karşılaştırmalarının geçersiz sürüm dizelerini geçerli sıralama olarak değerlendirmesi düzeltildi (PR #736)

### v2.20.9

**Yeni özellikler**
- **i18n** Özel çeviri sözlüğü sınırı 5000 kayda çıkarıldı ve sınır aşıldığında kırpma uyarısı eklendi (#708, PR #711)
- **plugins** Topluluk eşlikçi eklenti dizinine Chat Images (sohbet görsel ve dosya önizleme ile mesaja atlama) eklendi (PR #703)

**Düzeltmeler**
- **compat** İstemci güncellemesi uyumluluğu bozduğunda ana pencerenin sağ alt köşesinde tek tıkla güncelleme ve katlanabilir tanılama içeren bağımsız uyarı kartı gösterilir (#704, PR #710)
- **update** Ana bilgisayar tarafından yönetilen arka plan hizmeti güncellemede başarısız olduğunda kurtarma işlemi bekleme süresi ve deneme sınırı olan ayrı bir sürece devredilir (#693, PR #695)
- **windows** Yönetici yetkisiyle çalışan Antigravity istemcisini yeniden başlatırken isteğe bağlı yönetici yükseltme devri desteklendi (#706, PR #707)
- **native** Yerel arayüz kaynakları doğrudan okunamadığında her zaman parçalı okumaya geçilir, tanılama çıktısına hata ayıklama bağlantı noktası erişilebilirliği eklenir ve yerel isteklerde sızan ortam vekilleri atlanır (#649)
- **accounts** Linux anahtarlığında kimlik bilgisi okunurken UTF-8 çözümleme hatası oluşursa ham bayt okumaya otomatik geçilir (#701, PR #705)
- **accounts** Hesabın model desteği kontrol edilirken kota grupları da iletilerek gruplar arası yanlış değerlendirmeler düzeltildi (PR #700)
- **ui** Sağ yardımcı bölmedeki eşlikçi eklenti panelleri algılanarak komşu sekme geçişlerinden hariç tutuldu (#691, PR #696)
- **composer** SSH uzak pencerelerinde 1 MB boyutuna kadar yapıştırılan uzun metinlerin otomatik olarak `.txt` eki olarak eklenmesine izin verildi (#713, PR #716)
- **proxy** Vekil atlama kurallarında birden fazla joker içeren `*.` ve noktayla başlayan alan adı kalıpları desteklendi (PR #699)
- **plugins** Eşlikçi eklentiler için son tur bağlam kullanımı ile toplam oturum kullanımı birbirinden ayrıldı (#697, PR #698)

### v2.20.8

**Yeni özellikler**
- **ui** Sağdaki `/btw` yan sohbet yanıtlarının altında tur bazlı istatistikler (süre, token ve hız) gösterilir (PR #628)

**Düzeltmeler**
- **update** İstemci yükseltmesi arayüz uyumsuzluğuna yol açtığında arka plan hizmetinin aynı ana sürümdeki uyumlu güncellemeyi hız sınırı beklemesi ve geri alma korumasıyla otomatik yüklemesine olanak tanır (PR #667)
- **ui** Dar veya bölünmüş pencereler arasında geçiş yaparken sağ Genel Bakış katmanının otomatik açılması durduruldu (#654, PR #664)
- **sidebar** Kenar çubuğu proje sohbet sınırı değişikliklerinin uygulanmaması ve yerelleştirilmiş arayüzlerde konum bulma hatası düzeltildi, sınır değiştiğinde açık gruplar sıfırlanır (#671, PR #674)
- **ssh** SSH ve WSL2 bağlantılarında arayüz kaynakları parça parça alınıp ilk hata korunur, eşzamanlı uzak kullanım istekleri birleştirilip zaman aşımı sıkılaştırılır (#636, #672, PR #686)
- **wsl** WSL2 sohbetlerinde "Klasörde Göster" kullanıldığında yollar Windows Gezgini ile düzgün açılır (#650)
- **windows** Yönlendirilmiş Masaüstü, Ortak ve Başlangıç klasörlerindeki kısayollar da taranır, geri yüklemede yalnızca Powertools parametreleri kaldırılır ve alt ajan uyandırma ortamı otomatik onarılır (#547, PR #629, PR #690)
- **macos** Terminalden devralınan SSH değişkenleri yüzünden yerel masaüstü pencerelerinin uzak SSH oturumu sanılması önlendi (PR #663)
- **subagents** Açıkça ayarlanmadığında OpenAI uyumlu sağlayıcılar için çıktı token sınırı alanında otomatik yeniden deneme geri getirildi (#680, PR #683)
- **translation** Toplu yapay zeka özet çevirisinde paralel bir istek başarısız olduğunda diğerleri hemen iptal edilir ve Tayca, Arapça ve Yunanca başlıklardaki tüm Unicode harfleri doğru sayılır (#681, PR #684)
- **sync** Çok cihazlı eşitlemede özel dış ACP dizini filtrelemesi, elle yenileme bekleme süresi, kapatma/bağlanma yarışı ve Windows güncelleme dizin temizleme hatası düzeltildi (#682, PR #685)
- **i18n** Çince worktree ve sohbet menüsü etiketleri netleştirildi, İngilizce arayüz metinleri, yedek metinler ve çoğul biçimler iyileştirildi (PR #641, PR #642)
- **perf** Bağlantısı kopan süre ölçüm düğümleri temizlendi ve uzun sohbetlerde takılma ile bellek artışını azaltmak için sık sohbet yenilemeleri birleştirildi (#678)

### v2.20.7

**Düzeltmeler**
- **native** Antigravity 2.41.0 ve 2.41.1 desteği eklendi; güncelleme sonrasında araç ipuçları ve kenar çubuğu sohbet listesi bozulduğu için eklenti arayüzünün yüklenmemesi sorunu giderildi (#648, #660, PR #651, PR #653)
- **stability** Uyumluluk hatası sonrasında arayüz betiğinin arka planda tekrar tekrar enjekte edilmesi durdurularak bellek artışı ve istemci çökmesi önlendi (#661, PR #662)
- **perf** Giriş kutusundaki parlayan çerçeve daraltıldığında, ekran dışına çıktığında veya pencere odak kaybettiğinde duraklatılır ve GPU kullanımını azaltmak için ayarlanan kare hızına uyar (#625)

### v2.20.6

**Yeni özellikler**
- **update** `~/.gemini` bir dotfiles Git deposu olduğunda ortam değişkeni ile eklenti güncellemesine izin verir (#607, #616)

**Düzeltmeler**
- **ui** Yanıtlardaki tek tilde karakterlerinin (ör. sayı aralıkları) yanlışlıkla üstü çizili görünmesini önler, standart çift tilde üstü çizili biçimini korur (#618)
- **perf** Boşta kalındığında kullanım önbelleği ve kota örnekleme dosyalarının tekrar tekrar baştan yazılmasını önler (#617)
- **composer** Yerel metin, kod ve günlük dosyaları yapıştırıldığında yerleşik sürükle bırak gibi yol referansına dönüştürür (#597)
- **translation** Düşünce çevirisinde kaynak metni izole eder ve saptırılmış çıktıları eleyerek önbelleğin bozulmasını önler (#604, #610)
- **subagents** GPT-6.3 Astra için persistent düşünme düzeyini seçilebilir yapar ve hafif akıl yürütme algılamasına ekler (#605, #613)
- **i18n** Özel sözlüğün (`custom-i18n.json`) ana ekran karşılama metni ve önerilerinde de çalışmasını sağlar (#614)
- **windows** Windows kullanıcı adı ASCII dışı karakter veya parantez içerdiğinde işlem algılamanın başarısız olmasını düzeltir (#606, #615)
- **privacy** Basic kimlik doğrulama başlıklarını ve gizli erişim anahtarlarını maskeler (#570, #571)

### v2.20.5

**Düzeltmeler**
- **accounts** Hesap listesi okunamadığında kayıtlı hesaplar ve notlar korunur (#581, #600)
- **native** Uzun süre açık kalan pencerelerde sürekli yeniden bağlanma sorunu giderildi (#572)
- **macOS / Linux** macOS ve Linux’ta güncelleme sonrası arka planda uyanma hataları ve beklenmedik pencere açılışları giderildi (#584)
- **update** Güncelleme denetimini kapatmak bekleyen otomatik kurulumları iptal eder. Ayarlar pencereler arasında eşitlenir ve yanlış hata bildirimleri azalır (#582)
- **composer** Eski iletilerde düzenlenen dosya başvuruları ve satır sonları korunur, yeniden gönderim başarısız olursa taslakların üzerine yazılmaz (#579)
- **progress** Paralel çalışan araçlar görünür kalır, önceki turun hataları ve görevleri temizlenir (#576)
- **usage** Yeni Orca oturumları istatistiklere eklendi, geçmiş model adları ve kullanım ayrıntıları düzeltildi (#583, #598, #599)
- **translation** Önbellek temizlendikten sonra bekleyen çeviriler yeniden kaydedilmez (#578)
- **ui** Alt çubuktaki sayılar kaymaz, kenar çubuğu tema rengini ve istatistikler yerel menünün yazı boyutunu kullanır (#569, #596, #601)

### v2.20.4

**Düzeltmeler**
- **native** Antigravity 2.40.0 desteği eklendi. Güncellemeden sonra eklenti arayüzünün görünmeyip Antigravity penceresini beklerken takılı kalması düzeltildi (#573, PR #591)

### v2.20.3

**Düzeltmeler**
- **codex** Microsoft Store Codex algılaması zaman aşımına uğradığında kurulu değil olarak gösterilmesi düzeltildi (#568)
- **update** Uygulama içi güncellemenin her seferinde "güncelleme sürüyor" hatasıyla başarısız olması düzeltildi (#475)

### v2.20.2

**Düzeltmeler**
- **macos** macOS'a kurulumdan sonra tüm MCP araç çağrılarının engellenmesi düzeltildi (#554, PR #562)
- **ui** Ses modu düğmesini gizleme seçeneği açıkken düğmenin görünmeye devam etmesi düzeltildi (#559, PR #560)
- **subagents** Alt ajan kenar çubuğundaki giriş alanına odaklanınca çıkan kare mavi çerçeve kaldırıldı (#553)
- **launcher** Başlangıç uyarısı artık bir güncellemeden söz etmek yerine asıl nedeni, Powertools bu sefer Antigravity ile birlikte yüklenmediğini söylüyor (#547)
- **ssh** SSH'de istatistikleri destekleyen uzak Node tercih ediliyor; çok eskiyse oturum istatistikleri Node.js 22.13 veya üstüne güncellemeyi öneriyor (#539)
- **outline** Satır içi düzenleme veya geri alma içeren sohbetlerde Genel Bakış ve kenar çubuğundaki gezinme noktalarının kayması düzeltildi (#561)
- **quota** Çok sayıda örnek olduğunda haftalık kotanın %100 tahmininin çok düşük çıkması düzeltildi (#548)
- **subagents** Harici alt ajanlar bağlam sıkıştırma ve hatalı araç çağrılarında yeniden denemeleri sınırlıyor; MCP ana makinesi beklenmedik şekilde kapansa da üst sohbet uyarılmaya devam ediyor (PR #543, PR #556)

### v2.20.1

**Düzeltmeler**
- **settings** Başlangıçta ayar dosyası okunamadığında kayıtlı ayarlar artık varsayılanlara sıfırlanmıyor ve ortalama hız en yüksek hızdan yüksek görünmüyor (#534)
- **translate** Özel yapay zekâ çevirisi artık adım ve komut özetlerini talimat gibi yanıtlamıyor, boş düşünce çevirilerini başarılı saymıyor ve geç yüklenen düşünce bloklarını ve yan soruları (`/btw`) da çeviriyor (#523, #524, #525, #508)
- **perf** Yeni sohbet başlıklarının otomatik çevirisi açıkken arka planda ara sıra görülen yüksek CPU kullanımı düzeltildi (#491)
- **update** Yarıda kalan uygulama içi güncellemeler kendiliğinden toparlanır ve güncellemeden sonra yeni sürümün gerçekten çalıştığı doğrulanır (#477)
- **edit** Mesajı yerinde düzenlerken Enter ve Esc tuşlarının bazen çalışmaması ve giriş kutusunun eski mesajda kalması düzeltildi (PR #538)
- **sidebar** Antigravity 2.39 projeye göre gruplarken başlıklarda proje adının tekrarlanması ve izleme listesi alt menüsünün erken kapanması düzeltildi (#537, PR #484)
- **ui** Ana hat noktalarının kayan ipuçları ile arayüz seçenekleri kapatıldıktan sonra kalan halka ve başlık değişiklikleri düzeltildi (#530, PR #533, PR #502)
- **i18n** Antigravity 2.39 sistem bağlam menüleri çevrildi ve Geleneksel Çince ana ekranda kalan Basitleştirilmiş Çince metinler tamamlandı (PR #486, #497)
- **subagents** Harici alt ajan bittikten sonra ana sohbete bildirim gelmemesi, ana süreç çöktükten sonra çalışıyor olarak kalan işler ve geçerli sohbetle sınırlı olmayan devam izinleri düzeltildi; DeepSeek V4 1M bağlam penceresi tanınır (#540, #496, #479, PR #483)
- **progress** Genel bakıştaki paralel araç zamanlaması ve yinelenen rozetler düzeltildi (PR #513)
- **wsl** WSL2 altında appendWindowsPath false olduğunda tekrar tekrar yeniden başlatma istenmesi düzeltildi (#518)
- **macos** Yolunda ASCII dışı karakter veya boşluk bulunan dosyaların kopyalanması düzeltildi (#507)
- **accounts** Hesap değiştirme başarısız olduğunda somut neden gösterilir; Antigravity 2.39 başlangıç bağlantısı veya kota yenileme hataları kendiliğinden toparlanır (PR #482, #478)

### v2.20.0

**Özellikler**
- **stable** `v2.20.0-beta.1` ile `beta.23` arasındaki tüm özellikleri Kararlı sürüme taşır: Antigravity 2.39.0 uyumluluğu ve kota eşitlemesi, yerel Claude Code CLI alt ajan motoru ve yerel otomatik uyandırma (#437), hesap kotasıyla birleşik harici ACP algılama, Git dal çubuğu, çevrimdışı Office ve yerel HTML önizleme, çok temalı CSS yöneticisi, WebDAV eşitleme, istem geliştirici, 7 günlük haftalık kota hız çizgisi, yönlendirme varyantı karşılaştırması, hesap gizlilik maskeleme (PR #433) ve Agent Commander ACP Bridge dahil eklenti kataloğu (PR #466)
- **i18n** Antigravity yerel arayüzünü İngilizce tutmak için bağımsız yerelleştirme anahtarı eklendi (#470, PR #471)
- **ui** Çalışan yazım kutusu kenar ışını için kalınlık ayarı eklendi (PR #445)
- **subagents** Harici alt ajan sonuçlarına anlık bağlam kullanımı eklendi (PR #426)

**Düzeltmeler**
- **perf** Akış yanıtlarında çeviri yükü azaltıldı ve yerel arayüz İngilizce veya kapalıyken arka plan izleme duraklatıldı (#452)
- **update** Windows ASCII dışı kullanıcı yollarında güncelleme hataları (#454, PR #456) ve yedek değişimindeki geçici dosya kilitleri düzeltildi (#461)
- **subagents** Akıl yürütme modellerinde bağlam sıkıştırması uzunluk sınırına takıldığında otomatik kurtarma eklendi (#472, PR #473)
- **sidebar** Çalışan grup sırası korundu ve okunmuşları tutarken oluşan kayıplar giderildi (PR #450)
- **ui** `[Tab]` etiketi ve yenileme simgesi hizalandı (PR #451), Gerçek model satırının yazı boyutu eşitlendi ve Markdown bağlam eşleşmesi iyileştirildi (#458)
- **sidecar** Durum günlüklerine zaman damgası eklendi (#453), devre dışıyken başlatıcı onarımı atlandı ve otomatik geçişe SSS risk uyarısı eklendi (#444)
- **ssh** SSH kimlik doğrulama hatalarında bekleme süresi 5 dakikaya çıkarıldı ve anahtar kurulum rehberi netleştirildi (#463)

</details>

<details>
<summary>v2.20.0 Beta geçmişi (v2.20.0-beta.1 - v2.20.0-beta.23)</summary>

- **v2.20.0-beta.22 - beta.23**: Antigravity 2.39.0 uyumluluğu ve kota desteği, 13 dilde başlangıç ekranı (#443), sesli mod düğmesini gizleme (#447) ve sabitlenmiş yeni sohbet başlığı çevirisi (#420, #449).
- **v2.20.0-beta.20 - beta.21**: Yerel alt ajan uyandırma (#437), model kilidi (#422), birleşik harici ACP algılama, gizlilik maskeleme (PR #433), güncelleme yedeği (#430) ve performans/macOS iyileştirmeleri (#427, #432, #442).
- **v2.20.0-beta.16 - beta.19**: Oturum başına bağlam limiti (#417), eşlikçi adaptör protokolü (#406), Orca ACP takibi (PR #413), yönlendirme varyantı karşılaştırması (#392, PR #402), satır içi öneri yenileme (PR #404) ve Windows/proxy/kenar çubuğu/SSH iyileştirmeleri (#398, #399, #416, PR #418).
- **v2.20.0-beta.15**: Antivirüs yanlış uyarılarını azaltmak için Windows güncellemesinde statik toplu iş başlatıcı (#382, #396); kilitli klasör kaldırma ve Electron **Birlikte aç** düzeltmeleri (#394); başlık çevirisinde boşta CPU azaltımı (#388), parçalı veri aktarımı (#387), taslak ipuçları geri getirildi (#390), hızlı geçiş geri sayımları, Claude / GPT kotasını gizleme (#393) ve 13 dilde yönlendirme varyantı takibi (PR #391).
- **v2.20.0-beta.14**: Yeni kurulumlarda aşama bildirimleri, paralel arama ve bağlam sınırı varsayılan olarak kapatıldı; yerel Claude Code CLI (PR #372), Git dal çubuğu (PR #380), T3 Code ACP (PR #335), çevrimdışı kota anlık görüntüleri (#375), eşlikçi dizini ve Markdown dışa aktarımı eklendi (#336, PR #343, #367, #373).
- **v2.20.0-beta.13**: Gizli olmayan ayarlar, temalar, sözlükler ve hesap notları için WebDAV eşitlemesinin 1. Aşaması (PR #331), birleşik çok sütunlu model ve akıl yürütme seçicisi, isteğe bağlı güvenlik ön denetimi takibi (#332), özel başlık çevirisi istemleri (PR #329) ve 13 dilde ana sayfa selamlaması (PR #333) eklendi; Antigravity v2.38.0 kenar çubuğu düzenine uyum sağlandı ve Sidecar kurtarma düğmesi eklendi (#338, #341, #351, #360).
- **v2.20.0-beta.12**: Kesinti durumunda otomatik geri almalı Windows canlı güncelleme süreç yalıtımı iyileştirildi (#319); Windows kimlik bilgisi yoklamaları ana iş parçacığı dışına alındı (#318); boşta SSH eşitleme trafiği azaltıldı (#324); Genel Bakış'a isteğe bağlı yerel Codex kota rozetleri eklendi (#316); kenar çubuğu izleme grubu yerel boyutlandırma, okunanı koruma ve `/btw` alt satırlarıyla güncellendi (#315, #317, #321); yerleşik `pixel-mascots` CSS tema ön ayarı eklendi (#322).
- **v2.20.0-beta.11**: Etkin hesap doğrulaması güçlendirildi ve macOS hesap geçişi çıkışa ertelendi (PR #300); kenar çubuğu izleme grubu yerel bağlam menülerine bağlandı (PR #302); Codex alt ajanları için görsel ve geçici kip bayrakları eklendi (#307); uzun sohbet niyet tahmini (#306) ve başlık çevirisi (#304) iyileştirildi.
- **v2.20.0-beta.10**: Yerleşik CSS temalarındaki koyu kip stil uyumsuzlukları giderildi (#298); çoklu hesap görünümleri canlı giriş e-postasıyla hizalanıp uyuşmazlık uyarıları eklendi (PR #296); salt okunur akış durması algılaması ve 90 saniyelik sessizlik bildirimleri eklendi (#297); Linux X11 çerçevesiz açılır pencere kırpılması düzeltildi (PR #236).
- **v2.20.0-beta.9**: Yerel 7 günlük haftalık kota tempo referans işaretçileri eklendi (#285); tek tıkla Markdown oturum dışa aktarma eklendi (#282); istem geliştirme için özelleştirilebilir kısayollar eklendi (#292); Codex hız kademeleri eklendi (PR #295); dar pencerelerde yerel sohbet taslağı korundu (#280).
- **v2.20.0-beta.8**: Yazım kutusu bağlam ve hız açılır panelleri daraltılabilir alt kategoriler, TTFT yüzdelikleri ve yeniden deneme özetleriyle genişletildi (#264); Genel Bakış çapraz filtreleme, ayrıntı bağlantıları ve yan yana dağılım kartları eklendi (#275).
- **v2.20.0-beta.7**: Etkinlik özeti çevirisi kendi anahtarına ayrıldı (#271); çeviri önbelleği ve üzerine gelince özgün metin görünümü güçlendirildi (#266 - #270); proxy havuzlama, büyük pano yapıştırma (1-32 MiB, PR #265), analitik önbellek yazımları ve arka plan `/btw` takibi iyileştirildi.
- **v2.20.0-beta.6**: Office önizleme, HTML önizleme ve istem geliştirmede yerel pencerelerdeki yanlış uzak SSH algılaması düzeltildi (PR #251); otomatik geçiş için kota grubu hedeflemesi eklendi (#250); yazım kutusu kota halesine tam çevre izi eklendi (#254).
- **v2.20.0-beta.5**: Büyük elektronik tablolar ve belgelerde Office önizleme performansı iyileştirildi (#245); artımlı günlük ayrıştırma, TTFT yüzdelikleri ve çoklu cihaz eşitlemesi için isteğe bağlı paylaşılan kota havuzu anahtarı eklendi (#234, #237, PR #239).
- **v2.20.0-beta.4**: Alt ajan model seçimi 3 sütunlu akıl yürütme seçicisine yükseltildi (#228); yerleşik tarayıcıda yerel HTML önizlemesi (#233), önbellek isabeti mini grafikleri (PR #230), ayrı çeviri hedef dili (PR #221) ve macOS animasyon FPS sınırları (PR #226) eklendi.
- **v2.20.0-beta.3**: Yapıştırılan 20 MB üzeri yerel dosyalar yerel referanslara dönüştürüldü (PR #211); düşünme bloklarını otomatik genişletme, MCP araç kartlarını otomatik daraltma (#218) ve kenar çubuğu oluşturma tarihi ön ekleri (PR #216) eklendi.
- **v2.20.0-beta.2**: `App` ve `CLI` kullanım kaynakları etiketlendi (#208); hesap girişi için elle OAuth kodu yedeği eklendi (#195); yazım kutusu istem geliştirici (PR #196) ve çevrimdışı Office önizlemesi (PR #164) eklendi.
- **v2.20.0-beta.1**: Default, Warm paper ve Morandi mineral ön ayarları, tema başına dosyalar ve ön ayar sıfırlama ile çoklu tema özel CSS yöneticisi eklendi.

</details>

<details>
<summary>Önceki Kararlı sürümler (v2.10.0 - v2.19.5)</summary>

- **v2.19.3 - v2.19.5**: Tayca 13. arayüz dili olarak eklendi ve canlı kur gösterimi 16 küresel para birimine genişletildi (PR #232); arka plan kota yoklaması sıkılaştırıldı (#231); PowerShell ConstrainedLanguage kurulumları ve Windows güncelleme doğrulaması düzeltildi (#210, PR #213); eşzamansız alt ajan başlatmaları ve fiyatlandırılmamış model takibi iyileştirildi (#182, #183).
- **v2.19.0 - v2.19.2**: Kararlı/Beta kanal geçişi, özel CSS düzenleyici (#184), otomatik başlık çevirisi (PR #175), proje kullanım dağılımı, Linux SSH çoklu hesap desteği (#170), kenar çubuğu çalışan izleme grubu ve Windows doğrudan başlatma kısayolları (#168) eklendi.
- **v2.18.0**: Sabitlenebilir bölme ve tam çalışma alanıyla yerel depo görevlerini MCP üzerinden yerel OpenAI Codex veya özel sağlayıcılara devreden harici alt ajanlar (Powertools) yayınlandı.
- **v2.17.0 - v2.17.3**: Düşünme çevirisi, yazım kutusu niyet tahmini, 4 protokollü özel sağlayıcılar, çoklu cihaz kullanım eşitlemesi, yerel proxy otomatik algılama, uzun yapıştırma `.txt` eki, çift halkalı kota göstergesi, 3D ilerleme küresi ve sıkıştırma muhasebesi eklendi.
- **v2.15.0 - v2.16.14**: Ayarlar aranabilir sekmelere ayrıldı; `agy` CLI kullanımı birleştirildi; yazım kutusu ve kenar çubuğu kenar ışınları, başlık çubuğu hızlı genel bakış, yerel seçicide tam metin arama, dinamik **Birlikte aç >** ve 9 ek arayüz dili eklendi.
- **v2.10.0 - v2.14.3**: Antigravity 2.32 - 2.35 uyumluluğu, çoklu hesap geçişi, TUN'suz proxy, SSH uzak istatistikleri, WSL2 desteği, doğrulanmış uygulama içi güncellemeler, oturum dallandırma ve satır içi mesaj düzenleme eklendi.

</details>

---

## Lisans ve Bağlantılar

- **Lisans**: [MIT License](../LICENSE)
- **Sorunlar**: [GitHub Issues](https://github.com/WhiteBr1ck/agy-powertools/issues) (işletim sisteminizi, Antigravity sürümünüzü ve eklenti sürümünüzü ekleyin)
- **Topluluk**: [LINUX DO](https://linux.do/)
