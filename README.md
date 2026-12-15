# Terminal Kadıköy

Terminali gerçek görünümlü, etkileşimli bir terminalde adım adım öğreten web uygulaması.
An interactive web app that teaches the terminal step by step, in a real-looking terminal.

- **Sürüm 1 / Release 1:** Linux (bash, Ubuntu 24.04) ve macOS (zsh).
- **Sürüm 1.1 / Release 1.1:** Windows: PowerShell 7.6 (Windows Terminal) ve Windows PowerShell 5.1 (Windows Terminal veya mavi konsol).
- **Sürüm 1.2 / Release 1.2:** Windows Komut İstemi / Command Prompt (cmd), Windows Terminal veya klasik siyah konsol (conhost) içinde: 9 modül, 20 ders.
- **Sürüm 1.25 / Release 1.25:** denetim: uygulama parçası giriş dosyasıyla birlikte iner (geri dönen kullanıcıda terminal daha erken hazır); mobil tekrar ekranı düzeltmesi / audit: the app chunk loads together with the entry.
- **Sürüm 1.24 / Release 1.24:** ilerlemeyi taşıma: Ayarlar'da ilerlemeyi bir dosyaya kaydet ve başka bir tarayıcıda geri yükle / save your progress to a file and load it in another browser (Settings).
- **Sürüm 1.23 / Release 1.23:** tekrarda terminal görevleri: bitirdiğin derslerin görevleri de geri gelir ve komutu kendin yazarsın / the review also brings back tasks that you solve in the terminal.
- **Sürüm 1.22 / Release 1.22:** bütün yollardaki her derste artık en az bir soru var; tekrar bütün yollarda çalışır / every lesson of every path now has a question.
- **Sürüm 1.21 / Release 1.21:** temel Unix derslerinin her birinde artık bir soru var (Linux yolunda tekrar için 62 soru) / every core Unix lesson now has a question.
- **Sürüm 1.20 / Release 1.20:** PowerShell ve cmd yollarının her dersinde artık bir soru var (tekrar için 22 ve 20 soru) / every PowerShell and cmd lesson now has a question.
- **Sürüm 1.19 / Release 1.19:** aralıklı tekrar: bitirdiğin derslerin soruları 1, 3, 7, 16 ve 35 gün sonra geri gelir; ders panelindeki "Tekrar et" düğmesi bekleyen soruları sorar / spaced review: the questions of finished lessons come back after 1, 3, 7, 16 and 35 days.
- **Sürüm 1.18 / Release 1.18:** gerçek Linux laboratuvarı pencere boyutunu izler: pencere değişince konuktaki `stty size` yeni satır ve sütun sayısını verir / the real Linux lab follows the window size.
- **Sürüm 1.17 / Release 1.17:** yavaş bağlantıda hızlı açılış: karşılama ekranı küçük bir parçadan hemen açılır; PowerShell, cmd, fish, Nushell, tcsh ve yola özgü dersler yalnız gerektiğinde yüklenir (yavaş 4G, dönen kullanıcı: 3,9 sn yerine 2,7 sn); çevrimdışıyken de yol değiştirilebilir.
- **Sürüm 1.16 / Release 1.16:** uygulamalı dağıtım farkları: Ubuntu yolundan `ssh fedora-lab` ve `ssh arch-lab` ile Fedora ve Arch sunucularına bağlanırsın; aynı programı `apt`, `dnf` ve `pacman` ile kurarsın; `dpkg -S`, `rpm -qf`, `pacman -Qo`; Ubuntu ve WSL yollarına 1 yeni modül (3 ders).
- **Sürüm 1.15 / Release 1.15:** "Gerçek Linux" sekmesi: tarayıcıda v86 ile gerçek bir Linux 6.8 çekirdeği, BusyBox ve bash (deneysel, yaklaşık 6 MB, isteğe bağlı). Ayrıntı: [lab/README.md](lab/README.md).
- **Sürüm 1.14 / Release 1.14:** çevrimdışı çalışma (PWA), erişilebilirlik düzeltmeleri (axe: 0 ihlal), F6 ile terminalden çıkış, mobil tuş çubuğunda Ctrl, karşılamada 6 soruluk seviye testi.
- **Sürüm 1.13 / Release 1.13:** Ubuntu metin konsolu (Ctrl+Alt+F3 veya `sudo chvt 3`, `login:`, `/dev/tty3`) ve paket yöneticisi karşılaştırması (apt, dnf, pacman, apk, pkg, brew, winget); Linux yoluna 1 yeni modül (2 ders).
- **Sürüm 1.12 / Release 1.12:** tmux bölmeleri (Ctrl+b `%`, `"`, `o`, `z`, `x`), GNU screen ve Zellij; Linux yoluna 1 yeni modül (3 ders).
- **Sürüm 1.11 / Release 1.11:** `curl`, `wget` ve `ping` ile örnek web sunucusu (`site.example`); kabukları karşılaştırma modülü (bash, zsh, fish, PowerShell, cmd).
- **Sürüm 1.10 / Release 1.10:** süreçler ve iş denetimi (`jobs`, `fg`, `bg`, Ctrl+Z, `top`), `sed`/`awk`, `tar`/`gzip`/`zip`, vi/vim düzenleyicisi, git; Linux ve macOS yollarına 5 yeni modül.
- **Sürüm 1.9 / Release 1.9:** `ssh`, `ssh-keygen`, `ssh-copy-id`, `scp` ile uzak sunucu; tmux (durum çubuğu, Ctrl+b, detach/attach); VS Code terminal görünümü; Linux ve macOS yollarına 3 yeni modül.
- **Sürüm 1.8 / Release 1.8:** OpenBSD 8.0 (ksh, `doas`, `pkg_add`) ve Docker içinde Alpine 3.25 (BusyBox ash, `apk`); her biri için 3 modül.
- **Sürüm 1.7 / Release 1.7:** FreeBSD 15.1 metin konsolu (vt): sh ve tcsh, `pkg`, `su`, `freebsd-version`; FreeBSD için 3 modül, tcsh için 4 modül.
- **Sürüm 1.6 / Release 1.6:** Arch Linux (GNOME Console, pacman) ve Fedora 45 (Ptyxis, dnf5): dağıtım istemleri, paket kurma, PackageKit sorusu; her dağıtım için 2 modül (sonra Linux dersleri).
- **Sürüm 1.5 / Release 1.5:** Windows üzerinde bash: Windows Terminal içinde WSL (Ubuntu) ve MinTTY içinde Git Bash; küçük bir git motoru; WSL için 1 modül (sonra Linux dersleri), Git Bash için 3 modül.
- **Sürüm 1.4 / Release 1.4:** Nushell 0.117, GNOME Terminal içinde: tablolar, boru hattı, JSON ve CSV, değişkenler; 5 modül ve 11 ders.
- **Sürüm 1.3 / Release 1.3:** sh (POSIX, dash) ve fish 3.7, GNOME Terminal içinde: sh için 5 modül ve 11 ders, fish için 5 modül ve 12 ders.
- **Diller / Languages:** Türkçe, English.
- **Çalışma yeri / Runs on:** GitHub Pages (statik site, sunucu yok / static site, no server).

## Ne yapar / What it does

1. Başlangıçta dil, bilgisayar, öğrenilecek kabuk, seviye ve kullanıcı adı sorulur.
2. Dersler terminalin içinde yapılır: komutu sen yazarsın, uygulama sonucu denetler.
3. Adım türleri: açıklama, gösterim (komut kendisi yazılır), komut yazma, görev (ipucu ve çözüm ile), tuş (Tab, Ctrl+C, ↑ …), soru.
4. Terminal görünümleri: Windows Terminal, GNOME Terminal, macOS Terminal (Basic, Pro), Ptyxis, iTerm2, Konsole, Ghostty, Alacritty, kitty, WezTerm, xterm, Windows PowerShell konsolu, klasik cmd konsolu (conhost).
5. Fare davranışı terminale göre değişir: Linux'ta sağ tık menü açar, orta tık seçimi yapıştırır; kopyalama Ctrl+Shift+C, yapıştırma Ctrl+Shift+V. macOS'ta Cmd+C ve Cmd+V. Windows'ta seçim varken Ctrl+C kopyalar, Ctrl+V yapıştırır, sağ tık seçimi kopyalar veya yapıştırır.
6. Serbest pratik modunda dosyalar tarayıcıda saklanır.

## Nasıl çalışır / How it works

Tarayıcıda gerçek bir işletim sistemi çalışmaz. `src/shell/` içinde yazılmış bir kabuk simülatörü vardır:
ayrıştırıcı (boru, yönlendirme, `if`, `for`, `while`, fonksiyon), genişletmeler, bellek içi dosya sistemi ve 100'e yakın komut.
Hata mesajları GNU (Ubuntu) ve BSD (macOS) metinleriyle aynıdır.

`tests/parity.test.ts` aynı komutları gerçek `/bin/bash` ve simülatörde çalıştırır ve çıktıları karşılaştırır.

PowerShell için ayrı bir motor vardır (`src/pwsh/`): komutlar arasında metin değil nesne taşır, Windows yollarını (`C:\Users\...`) aynı bellek içi dosya sistemine eşler, PowerShell 7 ve Windows PowerShell 5.1 hata biçimlerini ayrı yazar.
cmd için de ayrı bir motor vardır (`src/cmd/`): `%DEĞİŞKEN%` genişletme, `if`, `for`, `.bat` dosyaları, gerçek yardım metinleri.
sh kipi dash'in hata biçimini ve satır numaralarını kullanır (`tests/sh-parity.test.ts`, gerçek dash ile karşılaştırma).
fish için ayrı bir motor vardır (`src/fish/`): liste değişkenleri, `set`, `string`, `math`, `switch`, kısaltmalar; terminal tarafında renklendirme, gri öneri ve Tab listesi (`tests/fish-parity.test.ts`, gerçek fish 3.7 ile karşılaştırma).

Nushell için ayrı bir motor vardır (`src/nu/`): yapılı değerler, tablo çizimi, boru hattı komutları, hata kutuları. Çıktılar Nushell kitabı ve belgeleriyle karşılaştırıldı (`tests/nu.test.ts`); gerçek `nu` programıyla eşlik testi henüz yoktur.
PowerShell ve cmd çıktıları `windows-latest` üzerinde gerçek Windows çıktısıyla karşılaştırılır (`tests/win-parity/`) / compared with real Windows output.

## Geliştirme / Development

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # parity tests (needs bash + GNU coreutils), PowerShell engine and lesson tests
npm run e2e        # every lesson in a real browser (needs: npm run build && npx vite preview --port 4173)
npm run build      # dist/
```

## GitHub Pages ile yayınlama / Publishing

1. Depoda **Settings → Pages → Build and deployment → Source** alanında **GitHub Actions** seç.
2. Kodu `main` dalına birleştir. `.github/workflows/pages.yml` testleri çalıştırır, siteyi derler ve yayınlar.
3. Adres: `https://<kullanıcı>.github.io/terminalkadikoy/`.

## Yol haritası / Roadmap

Yaygınlık sırası / in order of popularity: ~~v1.1 PowerShell + Windows Terminal~~ · ~~v1.2 cmd + Windows Console~~ · ~~v1.3 sh (dash), fish~~ · ~~v1.4 Nushell~~ · ~~v1.5 WSL, Git Bash~~ · ~~v1.6 Arch, Fedora~~ · ~~v1.7 FreeBSD, tcsh~~ · ~~v1.8 OpenBSD ksh, Alpine~~ · ~~v1.9 SSH, tmux, VS Code~~ · ~~v1.10 süreçler, sed/awk, arşivler, vim, git~~ · ~~v1.11 ağ (curl, wget, ping), kabuk karşılaştırma~~ · ~~v1.12 tmux bölmeleri, screen, Zellij~~ · ~~v1.13 metin konsolu, paket yöneticileri~~ · ~~v1.14 PWA, erişilebilirlik, seviye testi~~ · ~~v1.15 gerçek Linux laboratuvarı~~ · ~~v1.16 uygulamalı dağıtım farkları~~ · ~~v1.17 hızlı açılış~~ · ~~v1.18 laboratuvar pencere boyutu~~ · ~~v1.19 aralıklı tekrar~~ · ~~v1.20 Windows soruları~~ · ~~v1.21 Unix soruları~~ · ~~v1.22 her derste soru~~ · ~~v1.23 tekrarda görevler~~ · ~~v1.24 ilerlemeyi taşıma~~ · ~~v1.25 denetim~~ · ~~v1.26 hata açıklayıcı~~ · ~~v1.27 uygulama dersleri~~ · ~~v1.28 her yolda uygulama~~ · ~~v1.29 kayıt dosyası uygulaması~~ · ~~v1.30 satır açıklayıcı~~ · ~~v1.31 PowerShell ve cmd açıklayıcı~~ · ~~v1.32 zorlanılan adımlar erken tekrar~~ · ~~v1.33 Nushell açıklayıcı~~ · ~~v1.34 sözlük öz denetimi~~ · ~~v1.35 komut defteri~~ · ~~v1.36 telefonda geri bildirim satırı~~ · ~~v1.37 defterden kendini sına~~ · ~~v1.38 tepkisiz eylem düzeltmeleri~~ · ~~v1.39 dağıtım seçimi~~ · ~~v1.40 doğruluk: gerçek komutlar için dürüst not, xargs, setopt~~ · ~~v1.41 sleep dersi, erken komut, pencere seçimi~~ · ~~v1.42 crontab, yönlendirme ve while read düzeltmeleri~~ · ~~v1.43 jq, chown, here-string~~ · ~~v1.44 Windows hizmetleri, robocopy, CSV~~ · ~~v1.45 apropos, xargs, chown, umask, jq, while read, crontab dersleri~~ · ~~v1.46 macOS, PowerShell ve cmd komut dersleri~~ (yapıldı / done).
Ayrıntı / details: [PLAN.md](PLAN.md).

## Lisanslar / Licenses

- Kod / code: [MIT](LICENSE).
- [xterm.js](https://github.com/xtermjs/xterm.js) (MIT).
- Gerçek Linux laboratuvarı / real Linux lab: v86 (BSD-2), SeaBIOS (LGPL-3.0), Linux (GPL-2.0), BusyBox (GPL-2.0), bash (GPL-3.0), glibc (LGPL-2.1). Kaynaklar / sources: [lab/README.md](lab/README.md).
- Ubuntu Mono yazı tipi / font: Ubuntu Font Licence 1.0. DejaVu Mono: Bitstream Vera / DejaVu licence. Cascadia Mono: SIL Open Font License 1.1.
- Kılavuz sayfaları bu proje için yeniden yazıldı; asıl kılavuzlardan kopyalanmadı.
  The manual pages were written for this project; they are not copies of the upstream manuals.
