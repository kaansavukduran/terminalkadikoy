# Terminal Kadıköy · Proje Planı

Sürüm: 0.3 · Tarih: 2026-12-09 · Durum: v1 YAPILDI (Linux + macOS), v1.1 YAPILDI (Windows: PowerShell 7 + Windows PowerShell 5.1). Ayrıntı: bölüm 0.

Bu belge, terminal kullanmayı sıfırdan öğreten tarayıcı uygulamasının planıdır.
Uygulama GitHub Pages üzerinde çalışır. Kurulum gerektirmez.

---

## 0. Uygulama durumu (v1, v1.1)

Kaan'ın kararları (2026-12-09): ad "Terminal Kadıköy"; ilk sürüm Linux ve macOS; Türkçe ve İngilizce; kabuklar ve terminaller yaygınlık sırasıyla gelir; müfredatı uygulama belirler.

| Parça | Durum | Kanıt |
|---|---|---|
| Kabuk simülatörü (bash, zsh; GNU ve BSD mesajları) | YAPILDI | `src/shell/`, 148 eşlik testi gerçek bash ile geçiyor |
| Terminal görünümleri: GNOME Terminal, macOS Terminal (Basic, Pro), Ptyxis, iTerm2, Konsole, Ghostty, Alacritty, kitty, WezTerm, xterm | YAPILDI | `src/term/profiles.ts`, `src/ui/app.ts` |
| Fare ve kısayollar: sağ tık menüsü, orta tık yapıştırma, Ctrl+Shift+C/V, Cmd+C/V, Ctrl+V uyarısı | YAPILDI | `src/term/session.ts` |
| less ve nano / pico | YAPILDI | `src/term/pager.ts`, `src/term/editor.ts` |
| Müfredat: 14 modül, Linux ve macOS yolları, TR + EN | YAPILDI | `src/lessons/curriculum.ts` |
| Başlangıç seçimi: dil, bilgisayar, kabuk, seviye, kullanıcı adı | YAPILDI | `src/ui/onboarding.ts` |
| Serbest pratik (dosyalar tarayıcıda saklanır) | YAPILDI | `src/ui/store.ts` |
| GitHub Pages iş akışı | YAPILDI, yayın bekliyor | `.github/workflows/pages.yml`; Pages kaynağı "GitHub Actions" seçilmeli, kod `main` dalına birleşmeli |
| v1.1 PowerShell motoru: nesne boru hattı, 73 cmdlet ve 11 Windows programı, PS 7.6 ConciseView ve 5.1 hata biçimleri, çalıştırma ilkesi, PSReadLine renklendirme, Tab döngüsü, geçmiş tahmini | YAPILDI | `src/pwsh/`, `tests/pwsh.test.ts` |
| v1.1 Görünümler: Windows Terminal (PowerShell 7 ve 5.1, Campbell renkleri, Cascadia Mono), Windows PowerShell 5.1 konsolu (mavi) | YAPILDI | `src/term/profiles.ts`, `src/style.css` |
| v1.1 Windows fare ve tuşları: seçim varken Ctrl+C kopyalar, Ctrl+V yapıştırır, sağ tık kopyalar/yapıştırır, Esc satırı siler | YAPILDI | `src/term/session.ts` |
| v1.1 Windows müfredatı: 11 modül, 22 ders, TR + EN | YAPILDI | `src/lessons/windows.ts`, `tests/windows-lessons.test.ts` (iki sürümde de bütün çözümler geçer) |
| PowerShell çıktılarının gerçek pwsh ile eşlik testi | KISMEN YAPILDI | `windows-latest` üzerinde gerçek pwsh 7.6.10 ve Windows PowerShell 5.1 çıktısı toplandı (`tests/win-parity/golden.json`). PowerShell ve cmd birlikte: 300 karşılaştırmanın 261'i birebir aynı, 39'u bilinen fark (çalıştırıcının yönetici hakları ve PATH değeri, yardım dosyası yok, 5.1 BOM'suz UTF-8, PS7 hashtable sırası). `tests/win-parity.test.ts` her test çalıştırmasında bunu denetler. cmd için stdout ve stderr ayrı karşılaştırılır. |
| v1.2 cmd motoru + klasik konsol (conhost): `%DEĞİŞKEN%`, `& && || | ( ) ^`, yönlendirme, `if`, `for` (/l /d /f), `.bat` (goto, %1, ~ değiştiriciler), `set /a`, 60'tan fazla komut, gerçek yardım metinleri; 9 modül, 20 ders | YAPILDI | `src/cmd/`, `src/lessons/cmd.ts`, `tests/cmd.test.ts`, `tests/cmd-lessons.test.ts` |
| v1.3 sh (dash) kipi: dash hata biçimi ve satır numaraları, satır düzenleme yok, `case`, `${x#y}` biçimleri, `sh`/`dash`/`bash` iç içe kabuklar; 5 modül, 11 ders | YAPILDI | `src/lessons/sh.ts`, `tests/sh-parity.test.ts` (75 durumun 75'i gerçek dash ile aynı), `tests/sh-lessons.test.ts` |
| v1.3 fish 3.7 motoru: liste değişkenleri, `set` kapsamları, `string`, `math`, `switch`, fonksiyonlar, `abbr`, örtük cd, `funcsave`; terminal tarafı: renklendirme, gri öneri, Tab listesi, kısaltma açma, `[durum]` istemi, ⏎ işareti; 5 modül, 12 ders | YAPILDI | `src/fish/`, `src/lessons/fish.ts`, `tests/fish-parity.test.ts` (119 durumun 119'u gerçek fish 3.7.0 ile aynı), `tests/fish-lessons.test.ts` |
| v1.4 Nushell 0.117 motoru: tablo, kayıt ve liste değerleri; yuvarlak köşeli tablo çizimi; boru hattı komutları (`where`, `sort-by`, `select`, `get`, `each`, `math`, `str`, `into`, `to`/`from` json, csv, nuon); `let`/`mut`, `def`, `if`, `for`, `$env`; miette hata kutuları; terminal tarafı: renklendirme, gri ipucu, sağ istem, yeşil Tab menüsü; 5 modül, 11 ders | YAPILDI | `src/nu/`, `src/lessons/nu.ts`, `tests/nu.test.ts`, `tests/nu-lessons.test.ts`. Sınır: çıktılar Nushell kitabı ve komut belgeleriyle karşılaştırıldı, gerçek `nu` programıyla karşılaştırılmadı |
| v1.5 WSL 2 ve Git Bash: Windows Terminal + Ubuntu (WSL çekirdeği 6.18, `/mnt/c` sürücüsü, `cmd.exe`/`explorer.exe`/`notepad.exe`, `wslpath`, UNC uyarısı) ve MinTTY + Git Bash (Git for Windows 2.56.1(2): iki satırlı UCRT64 istemi, `/c` yolları, `C:/` yolları, `pwd -W`, Cygwin grup numarası, `cmd //c`); küçük git motoru (`init`, `status`, `add`, `commit`, `log`, `diff`, `branch`, `switch`, `config`; kimlik hatası, CRLF uyarısı); WSL için 1 modül + Linux müfredatı, Git Bash için 3 modül | YAPILDI | `src/shell/commands/windows.ts`, `src/shell/commands/git.ts`, `src/lessons/winbash.ts`, `tests/winbash.test.ts`, `tests/winbash-lessons.test.ts`. Sınır: çıktılar sürüm notları ve belgelerle karşılaştırıldı, gerçek Windows ile karşılaştırılmadı |
| v1.6 Arch Linux ve Fedora 45: GNOME Console + Arch (`[kaan@archlinux ~]$` istemi, `pacman -S/-Syu/-Ss/-Si/-Q/-Qi/-R`, `[Y/n]` onayı, root hatası) ve Ptyxis + Fedora 45 (`dnf5` `install/remove/search/upgrade/list/info`, `[y/N]` onayı, `rpm -q`, PackageKit komut bulunamadı sorusu); `sudo` uyarı metni (bir kez), `wheel` grubu, `/usr/sbin` birleşmesi, dağıtıma göre PATH, takma adlar, `/etc/os-release`; `command -v` yerleşik komutu; ders metninde tablo; her dağıtım için 2 modül + Linux müfredatı (apt dersi yerine kendi paket dersi) | YAPILDI | `src/shell/commands/distro.ts`, `src/lessons/distro.ts`, `tests/distro.test.ts`, `tests/distro-lessons.test.ts`. Sınır: Arch çekirdek ve paket sürümleri yaklaşıktır (archlinux.org bu ortamdan açılmadı); dnf5 ve pacman çıktıları belgelerden ve bilinen çıktı biçiminden alındı, gerçek sistemle karşılaştırılmadı |
| v1.7 FreeBSD 15.1 ve tcsh: vt(4) metin konsolu (pencere yok, VGA renkleri, `login:` ve motd(5) metni), FreeBSD sh (`\u@\h:\w \$` istemi, satır düzenleme, `lss: not found`, `cd: x: No such file or directory`), BSD komut seçenekleri, `/bin` ve `/usr/local/bin` ayrımı, `freebsd-version`, `sysctl`, `tty`, `pkg install/search/info/delete/update/upgrade` (`[y/N]`, yetki hatası 77), `su` ile root kabuğu ve `exit`; tcsh motoru (`set`, `setenv`, `unset`, `alias`, `foreach`, `while`, `if/then/else/endif`, `$status`, `$?var`, `>&`, `|&`, `Undefined variable.`, `Command not found.`, `foreach?` istemi, FreeBSD `~/.cshrc`); FreeBSD için 3 modül, tcsh için 4 modül | YAPILDI | `src/tcsh/shell.ts`, `src/shell/commands/bsd.ts`, `src/lessons/bsd.ts`, `tests/bsd.test.ts`, `tests/bsd-lessons.test.ts`. Sınır: `uname -a` derleme dizgisi ve paket sürümleri örnektir; tcsh motoru alt kümedir (`@` aritmetiği, `switch`, `goto`, `history` genişletmesi `!!` yok); su ile açılan root kabuğu kullanıcının kabuğunda kalır (gerçekte root'un kabuğu sh) |
| v1.8 OpenBSD 8.0 ve Alpine 3.25: OpenBSD wscons konsolu (Spleen yazı tipi, `login:` ve motd), ksh istemi `openbsd$` (ksh(1): ana makine adının ilk kısmı ve `$`), `ksh: x: not found`, `cd: x - No such file or directory`, `doas` (`permit persist :wheel`, kullanıcının kendi parolası, bir kez sorar), `pkg_add` (root değilse `pkg_add must be run as root`), `pkg_info`, `pkg_delete`; Alpine: `docker run -it --rm alpine` ile açılan konteyner, root, `/ #` istemi (BusyBox ash `\w \$`), BusyBox sembolik bağlantıları, `uname -r` ana makinenin çekirdeği, `/.dockerenv`, `apk add/del/update/upgrade/search/info` (dizin bir kez indirilir), `sh: x: not found`; genel: `uname -sr` gibi çoklu alan, `readlink` (`-f`), bağlantı çözen `realpath`; her biri için 3 modül | YAPILDI | `src/shell/commands/obsd.ts`, `src/lessons/obsd.ts`, `tests/obsd.test.ts`, `tests/obsd-lessons.test.ts`. Sınır: gerçek sistemde denenmedi, belgelere dayanır; `uname -v` derleme numarası ve BusyBox sürümü (1.37.0) örnektir; ksh'ye özgü `print` ve `typeset` yok |
| v1.9 SSH, tmux ve VS Code terminali: `ssh` (ilk bağlantıda ED25519 parmak izi sorusu, `known_hosts`, gizli parola, 3 deneme, `Host key verification failed.`, `Could not resolve hostname`, Ubuntu 24.04 karşılama metni, kendi dosyaları olan `sunucu` bilgisayarı, `exit` sonrası `logout` ve `Connection to sunucu closed.`, `ssh sunucu komut`), `ssh-keygen` (ed25519, rsa), `ssh-copy-id`, `scp` (iki yönde); tmux (yeşil durum çubuğu, Ctrl+b önek tuşu, `c`, `n`, `p`, `l`, `0-9`, `d`, `tmux ls`, `attach`, `new -s`, `kill-session`, `kill-server`, `[detached (from session 0)]`, `[exited]`, her pencerede ayrı kabuk); VS Code tümleşik terminali görünümü (Linux bash, macOS zsh; panel sekmeleri, `TERM_PROGRAM=vscode`); Linux ve macOS yollarına 3 modül (m14 ssh/scp, m15 tmux yalnız Linux, m16 VS Code) | YAPILDI | `src/shell/commands/ssh.ts`, `src/lessons/remote.ts`, `src/term/session.ts` (tmux), `tests/ssh.test.ts`, `tests/remote-lessons.test.ts`. Sınır: tmux pencere bölme (`%`, `"`) ve kopya kipi yok; pencere değişince renkler korunmaz; tmux ssh oturumu içinde çalışmaz; tmux Linux yollarında kurulu kabul edilir (Ubuntu masaüstünde gerçekte `sudo apt install tmux` gerekir); GNU screen ve Zellij yok; OpenSSH 9.6 (Ubuntu 24.04) metinleri belgeye dayanır |
| v1.10 Süreçler, metin araçları, arşivler, vim, git: iş denetimi (`&`, Ctrl+Z, `jobs`, `fg`, `bg`, `wait`, `kill %1`, `kill -l`), `ps aux`, `ps -ef`, `top` (yalnız GNU, `-b`); `sed` (`;` içeren ifade), `awk` (`&&` desenleri, eylemsiz desen); `tar` (c, x, t, z, v, f, `-C`; GNU tar ve bsdtar iletileri), `gzip`, `gunzip`, `zcat`, `zip`, `unzip` (`-l`, `-d`); vi/vim düzenleyicisi (normal, ekleme ve komut satırı kipleri; `i a o A I`, `h j k l`, `x dd yy p u`, `gg G w b 0 $`, `/ara` ve `n`, `:w :q :wq :x :q!`, `ZZ`, E37, E486, E492 iletileri); git Linux ve macOS yollarında (Ubuntu 2.43.0, Apple Git 2.39.5); 5 modül (m17 süreçler yalnız Linux, m18 sed/awk, m19 arşivler, m20 vi/vim, m21 git) | YAPILDI | `src/shell/commands/archive.ts`, `src/term/vim.ts`, `src/lessons/tools.ts`, `src/lessons/vimgit.ts`, `tests/jobs.test.ts`, `tests/archive.test.ts`, `tests/vim.test.ts`. Sınır: arşiv dosyaları gerçek gzip/zip baytları değil, metin işaretli JSON'dur; vim görsel kip, sayı önekleri (`3dd`), `:s` ve sözdizimi renklendirmesi içermez; Ubuntu'da `vim` yoktur, `vi` (vim-tiny) vardır; git satır sonu, uzak depo (`clone`, `push`) içermez; çıktılar belgelere dayanır |
| v1.11 Ağ ve kabuk karşılaştırma: `site.example` adlı örnek web sunucusu (192.0.2.10, belge adresi); `curl` (`-o`, `-O`, `-I`, `-i`, `-L`, `-s`, `-S`, `-f`, `-d`, `-X`, ilerleme tablosu, `(6) Could not resolve host`, `(22) ... error: 404`, Ubuntu curl 8.5.0, macOS curl 8.7.1); `wget` yalnız Linux (GNU Wget 1.21.4: ad çözme ve bağlantı satırları, ilerleme çubuğu, `dosya.txt.1`, `-O`, `-q`, `ERROR 404`, çıkış kodları 4 ve 8); `ping site.example`; m22 (ping, curl; wget dersi yalnız Linux), m23 (kabukları karşılaştırma: bash, zsh, fish, PowerShell, cmd, sh tabloları) | YAPILDI | `src/shell/commands/net.ts`, `src/lessons/vimgit.ts` (m22), `src/lessons/compare.ts`, `tests/net.test.ts`. Sınır: gerçek internete bağlantı yoktur; yalnız `site.example` adresleri cevap verir; HTTPS sertifika iletileri, `-v` ayrıntı çıktısı, yükleme (`-T`) yoktur; çıktılar belgelere dayanır |
| v1.12 Bölmeler, GNU screen ve Zellij: tmux bölmeleri (Ctrl+b `%` sağa, `"` alta, `o` ve ok tuşları, `z` büyütme ve durum çubuğunda `Z`, `x` ve `kill-pane 0? (y/n)`, `tmux split-window -h/-v`, `tmux kill-pane`, her bölmede ayrı kabuk, etkin bölmenin yeşil kenarı); GNU screen 4.9 (Ctrl+a `c`, `n`, `p`, `w`, `k`, `d`, `a`, Ctrl+a Ctrl+a; `screen -S`, `-ls`, `-r`, `-v`; `[detached from PID.ad]`, `[screen is terminating]`, `STY`); Zellij (çerçeveli bölmeler, sekme çubuğu, iki satır tuş ipucu; Ctrl+p `n`/`r`/`d`/`x`/`f`/oklar, Ctrl+t `n`/`x`/oklar/1-9, Ctrl+o `d`, Ctrl+q; `zellij ls`, `attach`, `kill-session`; `Session detached`, `Bye from Zellij!`); m24 (yalnız Linux, 3 ders) | YAPILDI | `src/term/panes.ts` (her bölme bir `@xterm/headless` terminali), `src/term/session.ts`, `src/lessons/mux.ts`, `tests/panes.test.ts`. Sınır: bölme boyutu değiştirme ve düzen (layout) değiştirme yok; tmux kopya kipi yok; screen bölgeleri (`S`, `|`) yok; Zellij kilit kipi, yeniden boyutlandırma, taşıma, arama, eklentiler ve çıkış onayı yok; `zellij ls` biçimi doğrulanamadı; Zellij tuşları ve iletileri `main` dalındaki kaynak dosyalardan okundu |
| v1.13 Metin konsolu ve paket yöneticileri: Ubuntu sanal konsolları (tty2 masaüstü ve terminal penceresi; tty3-tty6 getty); Ctrl+Alt+F1-F6 (konsolda Alt+Fn de), `sudo chvt N` (root olmadan `Couldn't get a file descriptor referring to the console.`); `/etc/issue` satırı `Ubuntu 24.04.3 LTS kadikoy tty3`, `login:` ve gizli `Password:`, `Login incorrect`, motd; `TERM=linux` ve renksiz istem; `tty` konsolda `/dev/tty3`; `exit` yeniden `login:`; masaüstü ekranı geri dönüşte olduğu gibi çizilir; m25 (yalnız Linux, 2 ders: metin konsolu, apt/dnf/pacman/apk/pkg/brew/winget karşılaştırması) | YAPILDI | `src/term/session.ts` (sanal konsollar), `src/term/profiles.ts` (`UBUNTU_VT`), `src/shell/commands/ssh.ts` (`chvt`), `src/lessons/console.ts`, `tests/console.test.ts`. Sınır: tty1 (GDM) ve tty7 sonrası gösterilmez; masaüstüne dönüşte kaydırma geçmişi (scrollback) korunmaz; `Last login` satırı yok; giriş iletileri belgelere dayanır, gerçek Ubuntu ile karşılaştırılmadı; Linux bilgisayarda Ctrl+Alt+F3 tarayıcıya ulaşmaz, ders `sudo chvt 3` yolunu gösterir |
| v1.14 Cila (F8): PWA (`manifest.webmanifest`, 192/512 ve maskable simgeler, `sw.js`: sayfa için önce ağ, `/assets/` için önce önbellek; ilk ziyaretten sonra internet olmadan açılır); erişilebilirlik (axe-core 4.14 ile WCAG 2.2 AA ve en iyi uygulama denetimi: karşılama, ders, yol haritası, ayarlar ve seviye testi ekranlarında 0 ihlal; birincil düğme rengi `#c64a1f`, beyaz yazı ile 4,7:1; taklit pencere düğmeleri ekran okuyucudan gizli; her ekranda `h1` ve `main`; kullanıcı adı alanına etiket); klavye tuzağı yok: F6 ders paneline, Shift+F6 üst çubuğa geçer, terminal bu bilgiyi ekran okuyucuya verir; mobil tuş çubuğunda yapışkan Ctrl (Ctrl'e dokun, sonra harf); karşılamada 6 soruluk seviye testi (Unix, PowerShell, cmd soruları; 0-2, 3-4, 5-6 doğru); açılışta yalnız seçili profilin yazı tipi beklenir. Düzeltme: v1.13'te metin konsolu dersi (m25.l1) WSL, Arch ve Fedora yollarında da görünüyordu ve orada tamamlanamıyordu; bu yollarda artık yalnız paket yöneticisi dersi (m25.l2) var | YAPILDI | `public/sw.js`, `public/manifest.webmanifest`, `src/ui/fonts.ts`, `src/ui/leveltest.ts`, `tests/leveltest.test.ts`. Ölçüm (canlı, 4x CPU yavaşlatma): 4G'de ilk ekran yaklaşık 1,7 sn (hedef 3 sn altında: geçer); yavaş 4G'de (1,6 Mbit/sn) v1.13'te yaklaşık 5,8 sn, v1.14'te yaklaşık 3,6 sn (hâlâ 3 sn üstünde); 4G'de v1.14'te yaklaşık 1,3 sn. Sınır: JS paketi gzip ile yaklaşık 480 KB; Windows motorlarını ayrı yüklemek `createShell` işlevini eşzamansız yapmayı gerektirir, yapılmadı; ekran okuyucu ile gerçek kullanıcı testi yapılmadı (yalnız otomatik denetim) |
| v1.15 Gerçek Linux laboratuvarı (F7): "Gerçek Linux" sekmesi; v86 0.5.494 (BSD-2) tarayıcıda i686 bir bilgisayar çalıştırır; çekirdek Ubuntu `linux-source-6.8.0` kaynağından `tinyconfig` + seri konsol + `COMPAT_32BIT_TIME` ile derlendi (1,3 MB); initramfs: statik BusyBox 1.36.1 ve bash 5.2.21, Ubuntu kaynak paketlerinden (2,2 MB); toplam indirme yaklaşık 5,8 MB, yalnız düğmeye basınca; seri konsol xterm'e bağlı; kullanıcı adı, satır ve sütun çekirdek parametresiyle gider; örnek dosyalar; `sw.js` `/lab/` dosyalarını ayrı önbellekte (`tk-lab-1`) tutar; kaynak ve lisans bağlantıları panelde ve `lab/README.md` içinde; yeniden üretim: `lab/build.sh` | YAPILDI | Tarayıcıda (Chromium) açılış 3,1 s; `ls`, `uname -a`, boru, `whoami` gerçek çıktı verdi; axe: tek bulgu GNOME paletindeki kalın mavi (#2A7BDE, masaüstü terminaliyle aynı). Sınırlar: ağ yok, root yok, pencere boyutu yalnız açılışta gider (v1.18'de düzeldi), dosyalar kalıcı değil |
| v1.16 Dağıtım farkları, uygulamalı: (W1) Ubuntu yolundan `ssh fedora-lab` ve `ssh arch-lab` ile iki ek sunucu; her sunucu kendi dosya sistemini (`createFs`), `/etc/os-release` dosyasını, paket yöneticisini (`dnf`, `pacman`) ve istemini kullanır; ilk `ssh` çağrısında kurulur; `exit` Ubuntu'ya döner. (W2) Ubuntu ve WSL yollarına m26 "Dağıtım farkları" modülü: l1 dağıtımı tanı (`cat /etc/os-release`, `ID`, `ID_LIKE`; aileler: Debian, Red Hat, Arch, Alpine); l2 aynı iş üç bilgisayarda (Ubuntu'da `apt`, `fedora-lab`'da `dnf`, `arch-lab`'da `pacman` ile `tree` kur; görev: `htop` programını doğru sunucuya doğru komutla kur); l3 öbür farklar (paket adları, dosyanın paketini bulma: `dpkg -S`, `rpm -qf`, `pacman -Qo`; yönetici grubu `sudo`/`wheel`; Debian için Ubuntu yolu geçerli). (W3) Kabul: `ssh fedora-lab` anahtar sorusu, parola, `kaan@fedora-lab` istemi; orada `apt` yok, `dnf` var; `exit` sonrası Ubuntu; m26 linux ve wsl yollarında e2e ile tamamlanır; öbür 14 yol değişmez (0 hata); vitest tümü geçer; axe yeni ihlal yok; canlıda doğrulanır | YAPILDI | Mevcut durum: Arch ve Fedora yollarında `arch-diff`/`fedora-diff` dersi zaten var; m25.l2 paket yöneticisi tablolarını gösterir; eksik olan Ubuntu yolunda uygulamalı fark dersi. Sıra: W1, sonra W2, sonra test ve yayın. Risk: uzak dosya sistemi açılışı yavaşlatabilir (önlem: yalnız ilk `ssh` çağrısında kur); `scp` bu iki sunucuda kapsam dışı. Çıktılar belgelere dayanır; gerçek Fedora/Arch makinesinde denetlenmedi. Sonuç: W1 `src/shell/commands/ssh.ts` (sunucu tablosu `HOSTS`, `findHost`; her sunucunun dosya sistemi, IP adresi, anahtarı ve parmak izi ayrı; Fedora ve Arch'ta karşılama metni yok, yalnız `Last login`); `dpkg -S` (Ubuntu), `rpm -qf` (Fedora), `pacman -Qo` (Arch) eklendi; W2 `DISTROS` (m26, 3 ders) `src/lessons/distro.ts`, Arch ve Fedora yollarında gösterilmez; testler `tests/ssh-distro.test.ts` (6) ve `tests/remote-lessons.test.ts` (linux, macos, wsl); `scp` ve `ssh-copy-id` de üç sunucuyla çalışır |
| v1.17 Yavaş bağlantıda hızlı açılış (v1.14'te açık kalan ölçüt: yavaş 4G'de 3 sn altı): (W0) karşılama ekranı giriş parçasında (gzip 15 KB), uygulama arka planda yüklenir; (W1) yola özgü dersler (`cmd`, `windows`, `sh`, `fish`, `nu`, `winbash`, `bsd`, `obsd`) `loadLessons(track)` ile; (W2) PowerShell ve cmd (tek parça), fish, Nushell ve tcsh motorları `src/engines/` altında, `loadEngine(spec)` ile; `session.ts` ve `setup.ts` bu motorlara yalnız yüklendikten sonra erişir; uygulama yol veya terminal değişince önce parçaları yükler; (W3) çevrimdışı: açılıştan 4 sn sonra öbür parçalar da yüklenir, sonra sayfa dosya listesini hizmet çalışanına verir; hizmet çalışanı (`tk-v2`) listede olmayan eski parçaları siler | YAPILDI | Ölçüm (yerel önizleme, 4x CPU yavaşlatma, ilk ziyaret): yavaş 4G yeni kullanıcı karşılama ekranı 3,4 sn → 1,4 sn; dönen kullanıcı hazır terminal (Linux) 3,9 sn → 2,7 sn, (Windows) 3,9 sn → 2,6 sn; 4G dönen kullanıcı 1,4 sn → 1,2 sn. Ana parça gzip 469 KB → 219 KB. Çevrimdışı: yeniden yükleme ve Windows yoluna geçiş internetsiz çalıştı. Testler motorları ve dersleri `tests/setup-engines.ts` ile önceden yükler |
| v1.18 Laboratuvar pencere boyutu: sayfa boyutu değişince yeni satır ve sütun sayısı ikinci seri bağlantı noktasıyla (v86 `uart1`, konukta `/dev/ttyS1`) "satır sütun" satırı olarak gider (150 ms bekleme, aynı boyut yeniden gitmez); `lab/init` arka planda bu satırları okur ve `stty -F /dev/ttyS0 rows R cols C` çalıştırır; çekirdek ön plandaki programa SIGWINCH gönderir; laboratuvar önbelleği `tk-lab-2` | YAPILDI | Tarayıcıda (Chromium): pencere 1280x800 → `stty size` 38 109; 800x600 → 16 97; 1400x900 → 44 125. Sınır: `less`, `vi` gibi programlar için ayrı test yapılmadı; boyut değişimi çekirdek SIGWINCH yoluyla gider |
| v1.19 Aralıklı tekrar (bölüm 3.2, adım 6): bitirilen dersin sınav soruları Leitner kutularına girer; ilk dönüş ertesi gün; doğru cevap soruyu sonraki kutuya taşır (1, 3, 7, 16, 35 gün), yanlış cevap ilk kutuya (yarın); ders panelinde "Tekrar bekleyen soru: N" notu ve "Tekrar et" düğmesi; bir tekrarda en çok 10 soru, en eski önce; seçenek sırası her soru için sabit karıştırılır; v1.19'dan önce bitirilen dersler hemen tekrara girer; durum `Settings.review` içinde (`src/lessons/review.ts`) | YAPILDI | Birim testi `tests/review.test.ts` (5 test); tarayıcıda: 8 ders bitmiş sayıldı, not çıktı, soru cevaplandı, kart 1. kutuya geçti, axe 0. Sınır: yalnız `quiz` adımları tekrar edilir; yazma ve görev adımları girmez; soru sayısı yola göre değişir (Linux 28, macOS 14, Windows 4, cmd 4, FreeBSD 2) |
| v1.20 Windows ve cmd yollarına soru: sorusu olmayan 18 PowerShell ve 16 cmd dersine birer sınav sorusu (dersin öğrettiği konudan: Fiil-İsim, `-WhatIf`, `Set-Content`/`Add-Content`, `>`/`>>`, Ctrl+C, nesneler, `-gt`, `Format-` sırası, tırnaklar, `$env:Path`, `.\`, `%USERPROFILE%`, `dir /b`, `echo` boşluğu, `[ ]`, `find /c`, `2>nul`, `set` boşluğu, `set /a` tam sayı, `&&`, `GTR`, `@echo off`, `%%f`, `ping`, `taskkill /f`) | YAPILDI | Tekrar için soru sayısı: Windows 4 → 22, cmd 4 → 20; her Windows ve cmd dersinde en az bir soru var (birim testi). e2e (windows, cmd): 0 hata |
| v1.21 Ortak Unix derslerine soru (ve düzeltme: ders ve modül başlıklarındaki `{{linux|mac}}` seçimi artık uygulanır; önce macOS yolunda "{{apt ile paket kurmak|Homebrew ile paket kurmak}}" yazıyordu): sorusu olmayan 34 derse (m0–m12 temel dersler, m14.l2 SSH anahtarı, m18.l1 sed, m21.l2 git dalları) birer sınav sorusu; Linux ve macOS farkları `{{linux|mac}}` ile (yapıştırma tuşu, apt/Homebrew) | YAPILDI | Tekrar için soru sayısı: Linux 28 → 62, macOS 14 → 48, WSL 29 → 63, Arch ve Fedora 25 → 58; m0–m12 derslerinin hepsinde soru var (birim testi). Kalan: sh, fish, Nushell, Git Bash, BSD, Alpine yollarında bazı derslerde soru yok |
| v1.22 Her derste soru: kalan 31 derse soru (sh 6, fish 6, Nushell 6, Git Bash 3, FreeBSD ve tcsh `su`/`pkg` dersi 2, tcsh `set`/`setenv`, OpenBSD `ENV`, Alpine `world`, macOS `pbcopy`, Arch `pacman -Ss`, Fedora `[y/N]`, WSL CRLF) | YAPILDI | Birim testi artık 15 yolun her dersinde soru olmasını ister. Tekrar için soru sayısı: sh 5 → 11, fish 6 → 12, Nushell 5 → 11, Git Bash 3 → 6, FreeBSD ve tcsh 2 → 5, OpenBSD ve Alpine 2 → 3 |
| v1.23 Tekrarda terminal görevleri: tekrar artık yalnız seçenekli soru değil; bitirilen dersin görevleri de gelir; görev yeni bir terminalde, dersin başlangıç dosyalarıyla açılır; kullanıcı komutu kendisi yazar; görevin `check` denetimi geçerse doğru sayılır; çözüm görülür veya "Bilmiyorum, geç" seçilirse yarın geri gelir; tekrar bitince ders yeniden açılır. Gerekçe: komutu kendin yazmak (üretim), seçenek tanımaktan daha güçlü bir hatırlama alıştırmasıdır. Yalnız dersin başından çözülebilen görevler girer: `tests/review-tasks.test.ts` her görevin çözümünü her yolda dersin başlangıç durumundan çalıştırır, listeyi `src/lessons/review-tasks.ts` ile karşılaştırır (`UPDATE=1` yeniden yazar) | YAPILDI | 122 görevden 97'si tekrara girer. Tarayıcıda: görev terminalde çözüldü (doğru, 3 gün), görev geçildi (yarın), soru yanlış cevaplandı (yarın); ders yeniden açıldı; hata yok |
| v1.24 İlerlemeyi taşıma: Ayarlar > "İlerlemeyi taşı": "Dosyaya kaydet" bu uygulamanın tarayıcıdaki bütün verisini (ayarlar, bitirilen dersler, tekrar kutuları, serbest pratik dosyaları) `terminal-kadikoy-YYYY-AA-GG.json` dosyasına indirir; "Dosyadan geri yükle" dosyayı denetler, onay ister ve verinin yerine koyar; geçersiz dosya hiçbir şeyi değiştirmez; başka sitelerin verisine dokunulmaz | YAPILDI | Birim testi `tests/backup.test.ts` (2 test). Tarayıcıda: Linux kullanıcısının ilerlemesi indirildi (337 bayt), macOS ile başlayan başka bir tarayıcıda geri yüklendi (kullanıcı, yol ve 2 bitmiş ders geri geldi); yanlış dosyada uyarı çıktı; axe 0 |
| v1.25 Genel denetim: mobil (iPhone 13) ders, tekrar ve ayarlar ekranları: yatay taşma yok, axe 0; tekrar görev notunun girintisi düzeltildi; hız: `index.html` uygulama parçası ve onun içe aktardığı parçalar için `modulepreload` bağlantısı alır (`vite.config.ts` içindeki küçük eklenti), böylece uygulama parçası giriş dosyasıyla birlikte inmeye başlar | YAPILDI | Ölçüm (yerel önizleme, 4x CPU, 3 çalıştırmanın ortalaması): yavaş 4G geri dönen kullanıcı 2,61 sn → 2,40 sn; 4G geri dönen 1,16 sn → 0,89 sn; yavaş 4G yeni kullanıcı (karşılama) 1,35 sn → 1,50 sn (bant paylaşımı; hedefin altında). Canlı ölçüm (GitHub Pages): v1.24 yavaş 4G geri dönen 3,1 sn (1 ölçüm); v1.25 2,82 / 2,54 / 2,93 sn (ortalama 2,76 sn, 3 sn hedefinin altında); yeni kullanıcı 1,7 sn; 4G geri dönen 1,3 sn. Çevrimdışı test geçti |
| v1.26 Hata açıklayıcı: bir komut hata verince görev adımının (ve serbest pratiğin) altında "Hata ne diyor?" kutusu çıkar; 10 kabuğun hata biçimini tanır (komut yok, yol yok, izin yok, zaten var, klasör, klasör değil, boş değil, eksik bilgi, sözdizimi); bilinmeyen komut için en yakın adı önerir (`lss` → `ls`, `dri` → `dir`, `Get-ChildItm` → `Get-ChildItem`); başarılı komut kutuyu kapatır. Nushell `cp`/`mv` argümansız çağrıda JS hatası yerine `missing_positional` verir | YAPILDI | Birim testi: 10 kabukta 50 durum (`tests/errhelp.test.ts`). Tarayıcı: ders görevi ve serbest pratik, axe 0, sayfa hatası 0. Hata metinleri belgelere dayanır; Nushell için gerçek nu ile denetim kullanıcı izni ister |
| v1.27 Uygulama dersleri (ipucusuz görev): yeni komut yok, önceki komutlarla gerçek bir iş; sonuç denetlenir, yol serbest; ipucu 3 denemeden sonra, çözüm bütün ipuçlarından sonra açılır. Linux/macOS/WSL/Arch/Fedora: `m3.c1` dağınık indirilenler klasörü (mkdir, mv, rm, cp), `m8.c1` kayıt dosyalarında hata arama (joker, grep -c, yönlendirme, boru); PowerShell `w3.c1`, cmd `c2.c1`. PowerShell düzeltmesi: `mkdir a, b` artık iki klasör oluşturur (virgüllü dizi, kalan argüman toplayıcıda açılır) | YAPILDI | Birim testi: uygulama derslerinin görevleri 7 yolda sırayla çözülür (`tests/capstone.test.ts`). Tarayıcı: ipucu kilidi ve açılma sırası, sayfa hatası 0. axe yalnız terminal içindeki Ubuntu `ls` mavisini işaretler (gerçek palet) |
| v1.28 Uygulama dersi öbür 8 yolda: sh `s1.c1`, fish `f1.c1`, Nushell `n1.c1`, Git Bash `g0.c1`, FreeBSD `bsd1.c1`, tcsh `tc0.c1`, OpenBSD `ob1.c1`, Alpine `al1.c1` (ortak oluşturucu `src/lessons/practice.ts`; joker ile taşıma). Böylece 15 yolun hepsinde en az bir uygulama dersi var. Nushell düzeltmesi: `mv` ve `cp` kaynaktaki jokeri açar (`mv *.jpg resimler`) | YAPILDI | Birim testi: uygulama dersleri 15 yolda sırayla çözülür (`tests/capstone.test.ts`); 711 test geçti. Nushell joker davranışı belgelere dayanır |
| v1.29 İkinci uygulama dersi "kayıt dosyalarında hata ara" 10 yola daha girer, her kabuk kendi aracıyla: sh `s4.c1`, fish `f4.c1`, Git Bash `g2.c1`, FreeBSD `bsd2.c1`, tcsh `tc3.c1`, OpenBSD `ob2.c1`, Alpine `al2.c1` (`grep`, `wc`); Nushell `n2.c1` (`open`, `lines`, `where`, `length`, `save`); PowerShell `w7.c1` (`Select-String`, `Measure-Object`); cmd `c4.c1` (`findstr`, `find /c`). Ortak oluşturucu `logsPractice` ve kabuk başına bir komut takımı | YAPILDI | Birim testi: 26 uygulama dersi 15 yolda sırayla çözülür; 722 test geçti |
| v1.30 Serbest pratikte "Bu satır ne yaptı?" kutusu: başarılı her komut satırı parçalara ayrılır (komut, seçenek, gruplu kısa seçenek `-la`, argüman, joker, değişken, tırnak, boru, `&&` `||` `;` `&`, yönlendirme `>` `>>` `<` `2>` `2>&1`) ve her parçanın anlamı yazılır. Sözlük: derslerdeki ~75 komut ve sık seçenekleri (`src/lessons/explain.ts`). POSIX tarzı kabuklarda (bash, zsh, sh, fish, tcsh, ksh, ash) çalışır; hata olunca yerine hata açıklayıcı çıkar | YAPILDI | Birim testi `tests/explain.test.ts`; tarayıcı: kutu görünür, panelde axe 0, sayfa hatası 0 |
| v1.31 Satır açıklayıcı PowerShell ve cmd için: PowerShell'de cmdlet, takma ad (`dir` → `Get-ChildItem` için takma ad), kısaltılmış parametre (`-rec` → `-Recurse`), betik bloğu `{ }`, parantez `( )`, `$_`, boru, `&&` `||`, `>` `>>` `2>` `*>`; cmd'de komut, anahtar (`/s`, `/b`, `/c`, `/?`), `%DEĞİŞKEN%`, `cd..`, `&` `&&` `||` `|`, `<` `>` `>>` `2>`. Sözlük: 40 cmdlet, 60 takma ad, 40 parametre; 50 cmd komutu | YAPILDI | Birim testi `tests/explain.test.ts` (6); tarayıcı: PowerShell ve cmd serbest pratiği, axe 0, sayfa hatası 0 |
| v1.32 Zorlanılan adımlar tekrara erken gelir: derste ipucu açılan, çözümü gösterilen, yanlış cevaplanan, atlanan veya 4'ten çok denemeyle biten adım (tekrara uygunsa) 1 saat sonra tekrar sırasına girer; daha önce ileri kutuda olsa bile ilk kutuya döner. Ders sonu ekranı kaç adımın erken geleceğini söyler | YAPILDI | Birim testi `tests/review.test.ts` (yeni durum) |
| v1.33 Satır açıklayıcı Nushell için: tablo boruları, iki kelimeli komutlar (`str upcase`, `split row`, `from json`), `where` koşulları ve karşılaştırma işleçleri (`>`, `=~`, `in`, `and`), sütun adları, boyut ve süre değerleri (`1kb`, `5sec`), `$it` `$in` `$env.X`, kapanış `{ |x| … }`, liste, kayıt, alt ifade, `^` ile dış program. Sözlük: 75 Nushell komutu. Böylece serbest pratikteki bütün kabuklarda kutu var | YAPILDI | Birim testi `tests/explain.test.ts` (7); tarayıcı: Nushell serbest pratiği, axe 0, sayfa hatası 0 |
| v1.34 Öz denetim: her dersteki her komutun açıklayıcı sözlüğünde olduğunu yoklayan test; eksik 60 komut (tmux, ssh-keygen, sysctl, fish `string` `math` `count` `contains` vb.); `if`/`for`/`while` anahtar kelimeleri, fish örtük `cd`, `./betik`, döngü değişkeni. iPhone 13 ve İngilizce arayüzde kutular taşmıyor | YAPILDI | Birim testi `tests/explain.test.ts` (8, kapsam testi dahil); tarayıcı: iPhone 13, yatay taşma 0, sayfa hatası 0 |
| v1.35 Komut defterim: derste ve serbest pratikte başarıyla çalışan her komut yol başına kaydedilir (gösterim komutları hariç). Her komutun ne yaptığı ve öğrencinin kendi örneği; metin olarak kopyala, yazdır. Geri getirme (retrieval) için: önce kendin söyle, sonra oku. Ayrıca 901–1400 px genişlikte üst çubuk taşması düzeldi | YAPILDI | Birim testi `tests/notebook.test.ts` (4); tarayıcı: masaüstü ve iPhone 13, axe 0, taşma 0, yeniden yüklemeden sonra kayıt duruyor |
| v1.36 Telefonda geri bildirim görünür: dar ekranda açıklama kutuları terminalin altında kalıyordu. Şimdi terminalin hemen altında kısa bir satır var: hata açıklamasının ilk cümlesi veya son komutun anlamı. Dokununca tam kutuya kayar. Masaüstünde gizli; ders değişince ve laboratuvar açılınca silinir | YAPILDI | Tarayıcı: iPhone 13 (satır görünür, dokununca kutu ekranda), masaüstü (gizli), sayfa hatası 0 |
| v1.37 Kendini sına: komut defterinden en az kullanılan 5 komut. Komutun ne yaptığı yazar, adı gizlidir; öğrenci adı hafızadan yazar (tanıma değil, üretme). İki yanlıştan sonra ipucu (ilk harf, uzunluk), "cevabı göster", sonunda ilk denemede bilinenlerin sayısı. PowerShell ve cmd büyük-küçük harfe bakmaz, Unix kabukları bakar | YAPILDI | Birim testi `tests/notebook.test.ts` (7); tarayıcı: masaüstü ve iPhone 13, axe 0, taşma 0, sayfa hatası 0 |
| v1.38 Tepkisiz eylem denetimi (kullanıcı bildirimi: "yazıyorum, tıklıyorum, tepki yok"). Acemi gibi davranan yeni test (`tests/e2e/dead-actions.cjs`) 5 yolda ve telefonda 214 tepkisiz eylem buldu. Düzeltmeler: (1) adım bitmeden "Devam"a tıklayınca ne yapılacağı yazar, terminal odaklanır; (2) terminal bir cevap, komut, sayfa görüntüleyici veya düzenleyici beklerken "Oynat", "Bana göster", "Çalıştır" nedenini söyler; "Oynat" artık kilitli kalmaz; (3) gösterim yazarken basılan tuşlar komutu bozmaz, bir uyarı çıkar; (4) terminalin dışına tıklayıp yazınca harfler terminale gider; (5) parola yazarken ekranda bir şey görünmemesinin normal olduğu bir kez söylenir | YAPILDI | Tepkisiz eylem testi: 214 → 0 (5 yol + iPhone 13); odak testi 6/6; axe 0 |
| v1.39 Başlangıç seçimi işletim sistemine göre (kullanıcı isteği): ilk soruya BSD kartı eklendi. İkinci soruda yalnız o bilgisayarın kabukları çıkar (önce 16 kartın hepsi çıkıyordu). Linux seçilince dağıtım sorulur: Debian ailesi (Ubuntu, Debian, Mint, Pop!_OS, Kali), Red Hat ailesi (Fedora, RHEL/Rocky/Alma), Arch ailesi (Arch, Manjaro/EndeavourOS), Alpine, openSUSE, Gentoo. "Ne değişir?" kutusu: paket komutu ve farklar; kendi yolu olmayan dağıtım için en yakın yol açıkça yazılır. Eski "cmd sonraki sürümde gelir" yazısı düzeltildi | YAPILDI | Birim testi `tests/distros.test.ts` (4); tarayıcı: 5 bilgisayar türü, 9 seçim → doğru yol, ayarlardan geri yükleme, axe 0, iPhone 13 taşma 0 |
| v1.40 Doğruluk: gerçek sistemde olan ama simülatörde olmayan komut artık sahte "command not found" vermez. Motor işaretli bir not yazar (`<ad>: this real command is not simulated in Terminal Kadıköy`); hata açıklayıcı komutun ne yaptığını Türkçe/İngilizce söyler. Listeler (`src/shell/unsim.ts`) yalnız o sistemin varsayılan kurulumundaki programları içerir: Ubuntu, WSL, Arch, Fedora, Alpine, macOS, FreeBSD, OpenBSD, Git Bash, PowerShell, cmd; `sudo`/`doas` da aynı notu verir. `xargs` GNU seçenekleriyle yeniden yazıldı (`-n1`, `-I{}`, `-0`, `-d`, `-L`, `-r`, `-t`, `-E`, uzun seçenekler, hata metinleri, çıkış kodları 123/124/127; BSD'de boş girişte komut çalışmaz). zsh `setopt`/`unsetopt` eklendi (seçenek adları ve varsayılanlar gerçek zsh 5.9'dan). FreeBSD sh'nin `x: not found` biçimi hata açıklayıcıya eklendi | YAPILDI | `tests/unsim.test.ts` (39): 16 sistemde listedeki hiçbir komut "not found" vermez, yazım hatası yine öneri alır; `tests/parity.test.ts` +29 xargs durumu gerçek GNU xargs ile aynı (176/176); `tests/zsh-parity.test.ts` (10) gerçek zsh 5.9 ile aynı; CI'ye zsh eklendi. macOS'a özgü başlangıç seçenekleri (`login`, `combiningchars`) belgeye dayanır |
| v1.41 Kaan'ın istekleri: `sleep 3` dersinin metni açık yazıldı (komut yalnız bekler; 3 saniye çıktı ve istem yoktur; istem geri gelince terminal yeni komuta hazırdır). Açıklama adımında bir sonraki adımın komutu yazılırsa adım geçilir ve komut sayılır (önce bu çalıştırma kayboluyordu). Karşılamaya "Terminal penceresi" sorusu eklendi: yalnız seçilen kabuğu açan pencereler çıkar (Linux bash: 8, macOS: 5, cmd: 2, Windows PowerShell 5.1: 2; tek pencereli kabukta soru yok). Üst çubuktaki pencere listesi iki gruba ayrıldı: "Bu bilgisayar" ve "Başka bilgisayarlar" | YAPILDI | `tests/distros.test.ts` +2 (her pencere var, doğru kabuğu ve bilgisayarı açar); tarayıcı: 8 bilgisayar/kabuk seçimi doğru pencereye gider, üst çubuk grupları doğru, erken `sleep 3` sayılır ve ders biter, axe 0, sayfa hatası 0 |
| v1.42 Eksik komutlar (Linux 1): `crontab` eklendi: dosyadan kurma (`crontab dosya`, `crontab -`), `-l`, `-r`, `-i`, `-n`, `-e` (nano açılır; Ubuntu'nun açıklama şablonuyla). Hata metinleri ve satır numaraları gerçek Vixie cron ile aynı. Tablo saklanır ama iş çalışmaz (simülatörde cron hizmeti yok); kılavuz sayfası bunu söyler. Karşılaştırma testinin bulduğu iki kabuk hatası düzeltildi: bileşik komuttan sonraki yönlendirme (`{ ...; } 2>&1`, `done > dosya`, `fi > dosya`) yok sayılıyordu ve çıkış kodu kayboluyordu; `while read` döngüsü her turda aynı satırı okuyordu (sınıra kadar dönüyordu) | YAPILDI | `tests/cron-parity.test.ts`: gerçek Ubuntu crontab ile 23 durum aynı (CI'ye `cron` eklendi); `tests/parity.test.ts` +13 durum gerçek bash ile aynı (189/189) |
| v1.43 Eksik komutlar (Linux 1b): `jq` eklendi (Ubuntu'da önce `sudo apt install jq`; çıktı gerçek apt'den; macOS'ta hazır). Seçenekler `-r -c -n -s -j -e -R -S -a -C -M --tab --indent --arg --argjson`; `as`, `reduce`, `foreach`, `del`, `path`, `paths`, `getpath`, `setpath`, `walk`; renkler, hata metinleri ve çıkış kodları gerçek jq 1.7.1 ile aynı. `chown`: `-R`, `-v`, `-c`, geçersiz kullanıcı ve grup hataları, `kullanıcı:` biçimi; normal kullanıcı yalnız kendi gruplarına verebilir. Ubuntu'ya `/etc/group` ve `www-data`, `nobody` kullanıcıları eklendi. Kabuk: `<<<` (here-string) | YAPILDI | `tests/jq-parity.test.ts`: gerçek Ubuntu jq ile 93 durum aynı (CI'ye `jq` eklendi); `tests/chown.test.ts` gerçek GNU chown metinleriyle; `tests/parity.test.ts` +4 here-string durumu |
| v1.44 Eksik komutlar (Windows 1c): PowerShell `Get-Service`, `Start-Service`, `Stop-Service`, `Restart-Service`, `Set-Service` eklendi. Hizmet listesi (226 hizmet, 24 sürücü), durumlar, bağımlılıklar, `Get-Member` tanımları, `Format-List`/`Format-Table` düzeni, `ConvertTo-Json` derinlik kuralı ve 5.1 JSON biçimi gerçek Windows PowerShell 7 ve 5.1 çıktısından alındı. Sıralama türleri (`Status`, `StartType`) sayı olarak karşılaştırılır. `Export-Csv`/`Import-Csv` eklendi. cmd `robocopy` eklendi: `/S /E /MIR /PURGE /MOV /MOVE /L /NP /NJH /NJS /NFL /NDL`, özet tablosu, hata metinleri ve çıkış kodları gerçek robocopy ile aynı. Hata açıklayıcıya hizmet ve robocopy hataları eklendi | YAPILDI | `tests/win-parity.test.ts`: gerçek Windows çıktısıyla 500'den fazla durum aynı, fark 0. Belgeye dayanan kısım: ev bilgisayarındaki hizmet durumları (liste Windows Server 2025 çalıştırıcısından, üçüncü parti hizmetler çıkarıldı) ve yönetici olmayan kullanıcıdaki hizmet başlatma/durdurma hata metni. macOS `defaults`/`mdfind`/`caffeinate`, `winget` v1.45'e kaldı |
| v1.45 Eksik komutlar 2a (Linux ve macOS dersleri): 5 yeni ders: `apropos` (m5.l2), `xargs` (m7.l4), `chown` ve `umask` (m9.l3), `jq` (m11.l2; Ubuntu'da `sudo apt install jq`), `while read` (m12.l3), `crontab` (m12.l4; Arch'ta cron varsayılan kurulu değil, ders yok). `find` dersine `locate` notu: Ubuntu'da kurulu gelmez (`plocate` paketi). Denetimde bulunan hatalar düzeltildi: (1) macOS'ta `[ ... ]` sınaması her zaman `no matches found: [` veriyordu (v1'den beri); tek `[` artık düz metin, `a[b` zsh'te `bad pattern`. (2) `umask` yeni dosyaların iznini değiştirmiyordu; macOS ve Arch varsayılanı 022 oldu (önce 002). `umask -S` eklendi. (3) Linux `apropos` macOS'a özgü `pbcopy` sayfasını listeliyordu; man-db biçimi ve çıkış kodu 16. (4) Öğrenci gösterilen çözümü kendisi yazınca (`chmod +x x.sh && ./x.sh`) görev geçmiyordu; yalnız "Çalıştır" düğmesi geçiyordu. Windows: `Get-Alias` birden çok ad alır; robocopy seçenek sırası gerçek çıktıdan | YAPILDI | Yeni `tests/unix-lessons.test.ts`: Linux ve macOS'taki her ders adımı motorda çalışır (123 ders); `tests/parity.test.ts` +4 umask durumu gerçek bash ile, `tests/zsh-parity.test.ts` +4 durum gerçek zsh ile aynı; Windows karşılaştırması 514 aynı, 0 fark. macOS, PowerShell ve cmd dersleri v1.46'da |
| v1.46 Eksik komutlar 2b (macOS, PowerShell, cmd dersleri): macOS m13.l2 (`/Applications`, `~/Library`, `mdfind`), m13.l3 (`defaults`, `caffeinate`, `setopt`); PowerShell w6.l3 (`ForEach-Object`, `@()`, `foreach`), w6.l4 (`Get-Service`), w8.l3 (`@{}`, `ConvertTo-Json`, `Export-Csv`, `Import-Csv`), w9.l2 (`function`), w10.l3 (`winget`, yalnız açıklama: internet ister, simülatörde not yazar); cmd c2.l4 (`robocopy`), c4.l3 (`more`), c7.l3 (`goto`, `call`). Yeni komutlar: macOS `defaults` (read, write, delete, read-type, domains), `mdfind` (-name, -onlyin), `caffeinate` (-t, -i, komutla). `~/Library` alt klasörleri. zsh `setopt autocd` artık çalışır (yalnız etkileşimli kabukta, gerçek zsh gibi). Düzeltilen cmd hataları: `if ... goto` toplu iş dosyasında atlamıyordu; `call` olmadan başlatılan toplu iş dosyası çağırana geri dönüyordu (gerçekte dönmez). Satır açıklayıcıya PowerShell `function`, `foreach (...)`, `1..5`, `[Tür]` eklendi | YAPILDI | Gerçek Windows ile 519 durum aynı, fark 0 (goto, call, more yeni durumlar); `tests/windows-lessons.test.ts` 7 ve 5.1'de, `tests/cmd-lessons.test.ts`, `tests/unix-lessons.test.ts` geçer. Belgeye dayanan kısım: macOS `defaults`, `mdfind`, `caffeinate` çıktıları Apple kılavuz sayfalarından; gerçek Mac ile karşılaştırılmadı |

---

## 1. Hedef

**Sonuç cümlesi:** Terminal bilmeyen bir kişi, bu uygulamada gerçek terminale benzeyen bir ekranda komut yazarak çalışır. Sonunda Linux, macOS ve Windows terminallerini yardımsız kullanır.

**Gözlenebilir başarı:** Kullanıcı bir modülü bitirince, hiç ipucu almadan o modülün "bağımsız görev" bölümünü çözer.

### 1.1 Mevcut durum

| Bilgi | Etiket |
|---|---|
| Depo `kaansavukduran/terminalkadikoy` boş, herkese açık. | GÖZLENDİ |
| GitHub Pages depoda açık (`has_pages: true`). | GÖZLENDİ |
| Hedef kullanıcı: terminal bilmeyen kişiler, Kaan dahil. | BİLDİRİLDİ |
| Ekip: Kaan (karar ve test) + Claude oturumları (geliştirme). | VARSAYILDI |
| Kaan'ın haftalık ayırabileceği süre. | BİLİNMİYOR |

### 1.2 Bir düzeltme: sağ tık ve tamamlama

İstekte "Linux terminalde sağ tıkla yazı tamamlanır" yazıyor. Gerçek davranış farklıdır. Uygulama gerçek davranışı öğretmelidir.

| İşlem | Linux (GNOME Terminal) | macOS (Terminal.app) | Windows Terminal | Klasik cmd penceresi (conhost) |
|---|---|---|---|---|
| Komut / dosya adı tamamlama | **Tab** | **Tab** | **Tab** | **Tab** |
| Sağ tık | Menü açar (Kopyala, Yapıştır) | Menü açar | Seçim varsa kopyalar, yoksa yapıştırır | Seçim varsa kopyalar, yoksa yapıştırır |
| Kopyala | Ctrl+Shift+C | Cmd+C | Ctrl+C (seçim varsa) veya Ctrl+Shift+C | Enter (seçim varsa) |
| Yapıştır | Ctrl+Shift+V | Cmd+V | Ctrl+V veya Ctrl+Shift+V | Ctrl+V veya sağ tık |
| Orta tık | Fareyle seçili metni yapıştırır (PRIMARY seçim) | Yok | Yok | Yok |

Kaynak: GNOME Terminal yardımı, Microsoft Windows Terminal seçim belgesi (bölüm 13).
Uygulama her terminal profilinde o terminalin fare ve klavye davranışını taklit eder.

---

## 2. Kapsam

### 2.1 Kapsam içi

1. **Başlangıç seçimi:** Kullanıcı ilk açılışta ne öğrenmek istediğini seçer.
2. **Gerçek görünümlü terminal penceresi:** her terminal için ayrı görünüm profili.
3. **Kabuk motorları (simülasyon):** bash, zsh, sh, fish, PowerShell, cmd.
4. **Sanal dosya sistemi:** her kabuğa uygun klasör yapısı (`/home/kaan`, `C:\Users\Kaan`).
5. **Ders sistemi:** açıklama, gösterim, yönlendirmeli yazma, serbest görev, sınav, tekrar.
6. **İlerleme kaydı:** tarayıcıda saklanır. Sunucu yoktur.
7. **Serbest mod (sandbox):** ders olmadan, istediğin komutu dene.
8. **Gerçek Linux laboratuvarı (isteğe bağlı, sonraki faz):** tarayıcıda gerçek Linux çalıştırma.
9. **Dil:** önce Türkçe. Yapı, İngilizce eklemeye hazır olur.
10. **Yayın:** GitHub Actions ile GitHub Pages'e otomatik yayın.

### 2.2 Kapsam dışı

1. Gerçek Windows veya macOS çalıştırmak. Lisansları buna izin vermez. Bu iki sistem simülasyonla öğretilir.
2. Kullanıcı hesabı, sunucu, veritabanı.
3. Ödeme veya reklam.
4. Gerçek internet bağlantısı kuran komutlar (`curl`, `ssh`, `git push`). Bunlar sahte sunucuya bağlanan simülasyonlar olur.

### 2.3 "Tüm komutlar" sınırı

Her işletim sisteminde binlerce program vardır. Hepsini öğretmek mümkün değildir. Bu yüzden kapsam **katmanlara** ayrılır.

| Katman | İçerik | Hedef sayı (ÖNERİ) |
|---|---|---|
| Çekirdek | Her kullanıcının bilmesi gereken komutlar | bash ~60, PowerShell ~40, cmd ~35 |
| Orta | Metin işleme, süreç, izin, paket, ağ | bash ~60, PowerShell ~40, cmd ~25 |
| İleri | Betik yazma, `sed`/`awk`/`jq`, `git`, `tmux`, `vim`, `ssh` | ~40 araç ve kabuk özelliği |
| Başvuru | Ders olmadan, sadece `man` / `Get-Help` sayfası olan komutlar | sınırsız, zamanla eklenir |

Sayılar ÖNERİ'dir. F1 sonunda gerçek emeğe göre düzeltilir.

### 2.4 Zorunlu koşullar

1. Statik site olmalı. GitHub Pages sunucu kodu çalıştırmaz.
2. Yayınlanan site 1 GB'tan küçük olmalı. Aylık trafik sınırı 100 GB'tır (esnek sınır).
3. Gerçek markaların logosu ve resmî simgeleri kullanılmaz. Pencere görünümü özgün çizimle benzetilir.
4. Yazı tipleri açık lisanslı olmalı: Ubuntu Mono (UFL), Cascadia Mono (OFL), JetBrains Mono (OFL), DejaVu Sans Mono. Apple'ın SF Mono ve Menlo yazı tipleri dağıtılmaz.
5. Simülasyon yanlış davranış öğretmemeli. Her komut çıktısı gerçek kabukla karşılaştırılarak test edilir (bölüm 8).

---

## 3. Kullanıcı yolculuğu

### 3.1 İlk açılış (başlangıç seçimi)

1. Karşılama ekranı açılır. Kısa açıklama: "Terminal nedir?"
2. **Soru 1 · Hangi sistemi kullanıyorsun?** Linux · macOS · Windows · Bilmiyorum / hepsi.
3. **Soru 2 · Ne öğrenmek istiyorsun?** (birden çok seçilebilir)
   - Linux terminali (bash)
   - macOS terminali (zsh)
   - Windows PowerShell
   - Windows Komut İstemi (cmd)
   - fish kabuğu
   - Belirli bir araç: git, vim, tmux, ssh
4. **Soru 3 · Seviyen nedir?** Hiç bilmiyorum · Biraz biliyorum · Seviye testine gir.
5. Uygulama bir öğrenme yolu önerir. Kullanıcı yolu değiştirebilir.
6. Terminal penceresi açılır. İlk ders başlar.

### 3.2 Bir dersin akışı

Her ders aynı 6 adımı izler.

| Adım | Ne olur | Örnek (`ls` dersi) |
|---|---|---|
| 1. Açıkla | Kısa metin, 3–5 cümle | "`ls` klasördeki dosyaları listeler." |
| 2. Göster | Terminal komutu kendisi yazar, çıktı görünür | `ls` yazılır, dosyalar listelenir |
| 3. Birlikte yaz | Kullanıcı yazar. Yanlış harfte ipucu çıkar | "Şimdi sen `ls` yaz ve Enter'a bas." |
| 4. Dene | Görev verilir, çözüm yazılmaz | "Gizli dosyaları da göster." |
| 5. Kontrol | Sonuç kontrol edilir. Birden çok doğru çözüm kabul edilir | `ls -a` veya `ls -la` kabul |
| 6. Tekrar | Ders sonraki günlerde kısa soru olarak geri gelir | Aralıklı tekrar |

**Kontrol kuralı:** Uygulama yazılan metni değil, **sonucu** kontrol eder. Örnek: "notlar klasörünü oluştur" görevinde `mkdir notlar` ve `mkdir -p notlar` ikisi de doğrudur. Kontrol, sanal dosya sisteminde klasörün varlığına bakar.

### 3.3 Ekran durumları

| Durum | Davranış |
|---|---|
| Normal | Terminal + ders paneli yan yana. Mobilde alt alta. |
| Yükleniyor | Terminal penceresi içinde yanıp sönen imleç. |
| Hata (kullanıcı) | Gerçek kabuğun hata mesajı + ders panelinde Türkçe açıklama. |
| Hata (uygulama) | "Bu komut henüz desteklenmiyor" + desteklenen komut listesine bağlantı. Sahte çıktı üretilmez. |
| Kurtarma | "Dersi sıfırla" düğmesi sanal dosya sistemini dersin başına döndürür. |

---

## 4. Terminal ve kabuk kataloğu

Terminal (pencere) ile kabuk (komutu çalıştıran program) ayrıdır. Uygulama ikisini ayrı seçtirir.

### 4.1 Görünüm profilleri (terminal pencereleri)

| Profil | Sistem | Varsayılan kabuk | Faz |
|---|---|---|---|
| GNOME Terminal (Ubuntu teması) | Linux | bash | F0 |
| macOS Terminal.app (Basic, Pro temaları) | macOS | zsh | F3 |
| Windows Terminal | Windows | PowerShell 7 | F4 |
| Klasik konsol (conhost) | Windows | cmd / Windows PowerShell 5.1 | F5 |
| Konsole | Linux (KDE) | bash | F6 |
| iTerm2 benzeri | macOS | zsh | F6 |
| xterm | Linux | sh / bash | F6 |
| Alacritty / Kitty / WezTerm benzeri (sade GPU terminalleri) | Hepsi | seçilebilir | F6 |

Her profil şunları taklit eder: pencere çerçevesi, başlık çubuğu, renk paleti, yazı tipi, imleç biçimi, sağ tık davranışı, kopyala/yapıştır kısayolları, kaydırma.

### 4.2 Kabuk motorları

| Kabuk | Ana özellik | Öğretim önceliği | Faz |
|---|---|---|---|
| bash | Linux standardı | 1 | F1 |
| sh (POSIX) | Betik uyumluluğu | bash ile birlikte | F1 |
| zsh | macOS varsayılanı (Catalina, 2019'dan beri) | 2 | F3 |
| PowerShell 7 (`pwsh`) | Nesne tabanlı. Güncel LTS: 7.6 | 3 | F4 |
| Windows PowerShell 5.1 | Windows ile gelen eski sürüm | PowerShell 7 farkları olarak | F4 |
| cmd | Eski Windows kabuğu | 4 | F5 |
| fish | Kolay, otomatik öneri | 5 | F6 |
| Nushell | Yapılı veri | İsteğe bağlı | v1.4 (yapıldı) |

### 4.3 Genişletilmiş katalog: işletim sistemleri, terminaller, kabuklar (v1.5 sonrası)

Durum: ÖNERİ (2026-12-09). Kaynaklı bilgiler bölüm 13'tedir. Sıra yaygınlığa göredir. Her satır kendi uyum testiyle gelir.

**İşletim sistemleri ve varsayılanları**

| Sistem | Varsayılan kabuk | Varsayılan terminal | Paket yöneticisi | Simülasyon notu | Sürüm |
|---|---|---|---|---|---|
| Ubuntu / Debian | bash; `/bin/sh` = dash | GNOME Terminal veya Ptyxis | apt | Var (Linux yolu) | v1 |
| macOS | zsh (2019'dan beri) | Terminal.app | Homebrew (ek) | Var | v1 |
| Windows | PowerShell, cmd | Windows Terminal, conhost | winget | Var | v1.1, v1.2 |
| Windows + WSL | bash (Ubuntu) | Windows Terminal | apt | Linux motoru, Windows çerçevesi, `/mnt/c` | v1.5 (yapıldı) |
| Windows + Git Bash | bash (MSYS2) | MinTTY | yok | bash motoru, `/c/Users` yolları | v1.5 (yapıldı) |
| Arch Linux | Kurulu sistemde bash; kurulum ortamında zsh | Yok; kullanıcı seçer (Konsole, kitty, Alacritty, GNOME Console) | pacman | bash motoru + `pacman` | v1.6 (yapıldı; `archinstall` dersi yok) |
| Fedora | bash | Ptyxis (GNOME), Konsole (KDE) | dnf | bash motoru + `dnf5`, PackageKit | v1.6 (yapıldı; SELinux mesajları yok) |
| FreeBSD | sh (14.0'dan beri root için de); csh/tcsh hâlâ var | Metin konsolu vt(4); masaüstünde seçime bağlı | pkg | Ayrı FreeBSD sh kipi (satır düzenleme ve geçmiş var), BSD komut seçenekleri (macOS'tan), `pkg`, `freebsd-version` | v1.7 (yapıldı) |
| OpenBSD | ksh (pdksh) | wscons konsolu, xterm | pkg_add | ksh kipi, `doas` | v1.8 (yapıldı) |
| Alpine (Docker) | ash (BusyBox) | yok (konteyner) | apk | BusyBox kipi: kısa hata mesajları, az seçenek | v1.8 (yapıldı) |

**Kabuk dilleri**

| Kabuk | Nerede karşılaşılır | Öğretilecek ana fark | Sürüm |
|---|---|---|---|
| sh (dash) | Betikler, Debian/Ubuntu `/bin/sh` | Dizi yok, `[[` yok, satır düzenleme yok | v1.3 |
| fish | Kişisel tercih | `set`, `and/or`, `end`, öneriler | v1.3 |
| Nushell | Yapılı veri | Tablolar, `where`, `select` | v1.4 |
| tcsh / csh | FreeBSD, eski Unix | `setenv`, `set var = x`, `foreach` | v1.7 |
| ksh | OpenBSD, AIX | `print`, `typeset` | v1.8 |
| BusyBox ash | Docker, gömülü sistemler | Kısıtlı araçlar | v1.8 |

**Terminal türleri (görünüm profilleri)**

| Grup | Profiller | Sürüm |
|---|---|---|
| Masaüstü (var) | GNOME Terminal, Ptyxis, Konsole, Terminal.app, iTerm2, Ghostty, Alacritty, kitty, WezTerm, xterm, Windows Terminal, conhost | v1–v1.2 |
| Yeni masaüstü | GNOME Console, MinTTY (Git Bash), Warp | v1.5–v1.6 |
| Metin konsolu | Linux sanal konsol (Ctrl+Alt+F3, `chvt`, tty3 girişi; yapıldı), FreeBSD vt(4): fare yok, kaydırma yok | v1.7, v1.13 |
| Uzak ve çoğullayıcı | SSH oturumu (`ssh kullanici@sunucu`), tmux (yapıldı), tmux bölmeleri, GNU screen, Zellij (yapıldı) | v1.9, v1.12 |
| Gömülü | VS Code terminali | v1.9 (yapıldı) |

**Ek müfredat modülleri**

1. Dağıtım farkları: aynı iş `apt`, `dnf`, `pacman`, `pkg`, `brew`, `winget` ile.
2. Kurulum ortamı: Arch kurulum ISO'sunda zsh ve `archinstall` (yalnızca gösterim, disk işlemi yok).
3. Metin konsolu: grafik arayüz yokken çalışma.
4. Uzak sistem: SSH ile bağlanma, `scp`, anahtar oluşturma (simülasyon).
5. Kabuk karşılaştırma: bir görevi bash, sh, fish, PowerShell, cmd ve tcsh ile çöz.

**Uyum testi kaynağı (ÖNERİ)**

| Hedef | Gerçek çıktı kaynağı |
|---|---|
| dash, fish, bash | Bu depo: Linux CI (Ubuntu) |
| Arch, Fedora, Alpine | GitHub Actions içinde resmî Docker imajları (`archlinux`, `fedora`, `alpine`) |
| FreeBSD, OpenBSD | GitHub Actions içinde sanal makine (üçüncü taraf eylem; önce denenmeli) |
| Windows | `windows-latest` (var) |

---

## 5. Müfredat

Her yol modüllere, her modül derslere ayrılır. Ders içeriği kod içinde değil, ayrı içerik dosyalarında durur (bölüm 6.4).

### 5.1 Linux yolu (bash)

| Modül | Konular | Örnek komutlar |
|---|---|---|
| L0 Terminale giriş | Terminal, kabuk, istem (prompt), komut yapısı | `echo`, `clear`, `whoami`, `date` |
| L1 Gezinme | Klasör ağacı, mutlak/göreli yol, `~`, `.` ve `..` | `pwd`, `ls`, `cd`, `tree` |
| L2 Dosya işlemleri | Oluştur, kopyala, taşı, sil | `touch`, `mkdir`, `cp`, `mv`, `rm`, `rmdir` |
| L3 Dosya okuma | İçerik görme, sayfalama | `cat`, `less`, `head`, `tail`, `wc` |
| L4 Klavye ustalığı | Tab tamamlama, geçmiş, satır düzenleme | Tab, ↑/↓, Ctrl+R, Ctrl+A/E/U/K/W, Ctrl+C, Ctrl+D, Ctrl+L |
| L5 Yardım alma | Kılavuz okuma | `man`, `--help`, `type`, `which`, `apropos` |
| L6 Arama | Dosya ve metin arama | `find`, `grep`, `locate` |
| L7 Yönlendirme ve boru | `>`, `>>`, `<`, `2>`, `|`, `tee` | `sort`, `uniq`, `cut`, `tr` |
| L8 Joker ve genişletme | `*`, `?`, `[]`, `{}`, `$()` | `echo *.txt`, `mkdir {a,b,c}` |
| L9 İzinler ve kullanıcılar | rwx, sahiplik, root | `chmod`, `chown`, `sudo`, `id`, `umask` |
| L10 Süreçler | Çalışan programlar, iş kontrolü | `ps`, `top`, `kill`, `jobs`, `fg`, `bg`, `&` |
| L11 Ortam | Değişkenler, `PATH`, ayar dosyası | `export`, `env`, `alias`, `source`, `~/.bashrc` |
| L12 Paketler | Program kurma | `apt` (simülasyon) |
| L13 Arşiv | Sıkıştırma | `tar`, `gzip`, `zip`, `unzip` |
| L14 Metin işleme | Akış düzenleme | `sed`, `awk`, `diff`, `xargs` |
| L15 Betik yazma | Değişken, koşul, döngü, fonksiyon | `#!/bin/bash`, `if`, `for`, `while`, `case`, `$?` |
| L16 Ağ (simülasyon) | Sahte sunucuya bağlanma | `ping`, `curl`, `ssh`, `scp` |
| L17 Araçlar | Ayrı alt yollar | `git`, `nano`, `vim`, `tmux`, `jq`, `cron` |

### 5.2 macOS yolu (zsh)

Linux yolunun L0–L11 modüllerini kullanır. Ek olarak:

| Modül | Konular |
|---|---|
| M1 zsh farkları | İstem biçimi (`%`), `~/.zshrc`, gelişmiş tamamlama, `setopt` |
| M2 macOS komutları | `open`, `pbcopy`, `pbpaste`, `say`, `defaults`, `mdfind`, `caffeinate` |
| M3 macOS dosya sistemi | `/Users`, `/Applications`, `~/Library` |
| M4 Homebrew (simülasyon) | `brew install`, `brew list`, `brew update` |
| M5 BSD ve GNU farkı | `sed -i ''`, `ls -G` gibi farklar |

### 5.3 Windows PowerShell yolu

| Modül | Konular | Örnek |
|---|---|---|
| P0 Giriş | Cmdlet (fiil-isim komut) yapısı, PowerShell 5.1 ve 7 farkı | `Get-Date`, `Write-Output` |
| P1 Gezinme | Sürücü, yol, takma ad | `Get-Location`, `Set-Location`, `Get-ChildItem` |
| P2 Dosya işlemleri | | `New-Item`, `Copy-Item`, `Move-Item`, `Remove-Item`, `Rename-Item` |
| P3 Yardım ve keşif | | `Get-Help`, `Get-Command`, `Get-Member`, `Get-Alias` |
| P4 Nesne borusu | Nesne, özellik, yöntem | `Where-Object`, `Select-Object`, `Sort-Object`, `ForEach-Object`, `Measure-Object` |
| P5 Biçimlendirme ve dışa aktarma | | `Format-Table`, `Format-List`, `Export-Csv`, `ConvertTo-Json` |
| P6 Metin ve içerik | | `Get-Content`, `Set-Content`, `Select-String` |
| P7 Değişken ve tür | `$değişken`, dizi, hashtable | `$x = 5`, `@()`, `@{}` |
| P8 Süreç ve servis | | `Get-Process`, `Stop-Process`, `Get-Service` |
| P9 Betik | `.ps1`, koşul, döngü, fonksiyon, yürütme ilkesi | `if`, `foreach`, `function`, `Set-ExecutionPolicy` |
| P10 Klavye | PSReadLine: Tab, Ctrl+Space, F7 geçmiş, Ctrl+R | |
| P11 Paket | `winget` (simülasyon) | `winget search`, `winget install` |

### 5.4 Windows cmd yolu

| Modül | Konular | Örnek |
|---|---|---|
| C0 Giriş | İstem `C:\>`, büyük/küçük harf farkı yok | `ver`, `echo`, `cls`, `help` |
| C1 Gezinme | Sürücü değiştirme | `cd`, `dir`, `tree`, `D:` |
| C2 Dosya | | `copy`, `xcopy`, `robocopy`, `move`, `del`, `ren`, `md`, `rd`, `type` |
| C3 Arama | | `findstr`, `where`, `dir /s` |
| C4 Yönlendirme | `>`, `>>`, `|`, `2>&1`, `&&`, `||` | `sort`, `more` |
| C5 Değişken | `%PATH%`, `set` | `set`, `setx` |
| C6 Sistem | | `tasklist`, `taskkill`, `systeminfo`, `ipconfig`, `ping` |
| C7 Toplu iş dosyası | `.bat` betiği | `@echo off`, `if`, `for`, `goto`, `call` |

### 5.5 Ortak ve karşılaştırma modülleri

1. **Üç kabukta aynı iş:** bir görevi bash, PowerShell ve cmd'de çöz. Fark tablosu göster.
2. **Güvenlik:** `rm -rf`, `sudo`, `curl | bash`, `Remove-Item -Recurse -Force` tehlikesi. Simülasyonda güvenli dene.
3. **Seviye testleri:** her yolun başında ve sonunda.

---

## 6. Teknik mimari

### 6.1 Temel karar: simülasyon mu, gerçek sistem mi?

| Seçenek | Artı | Eksi | Karar |
|---|---|---|---|
| A. JavaScript ile kabuk simülasyonu | Hızlı açılır, küçük boyut, her kabuk mümkün, ders kontrolü kolay | Her komutu elle yazmak gerekir, yanlış davranış riski | **Ana motor** |
| B. Tarayıcıda gerçek Linux (v86, WebAssembly) | Gerçek bash, gerçek komutlar | Büyük dosya (onlarca MB), yavaş açılış, sadece Linux, ders kontrolü zor | **F7'de isteğe bağlı laboratuvar** |
| C. WebVM (CheerpX) | Hızlı gerçek Linux | Kurumsal kullanım lisans ister | Kullanılmaz |
| D. Sunucuda gerçek kabuk | Tam gerçek | GitHub Pages sunucu çalıştırmaz, güvenlik ve maliyet | Kullanılmaz |

v86: BSD lisanslı, tarayıcıda çalışan x86 emülatörü. 32 bit Linux çalıştırır.

### 6.2 Teknoloji seçimi (ÖNERİ)

| Katman | Seçim | Neden |
|---|---|---|
| Dil | TypeScript | Tür denetimi, büyük kod tabanında güvenli değişiklik |
| Derleme | Vite | Statik çıktı üretir, GitHub Pages'e uygun |
| Terminal çizimi | xterm.js (MIT lisans) + `@xterm/addon-fit`, `@xterm/addon-web-links`, `@xterm/addon-unicode11` | VS Code'un kullandığı terminal bileşeni. Gerçek terminal kaçış kodlarını işler |
| Arayüz | Hafif çerçeve (Preact veya Svelte) | Ders paneli, menüler. Küçük boyut |
| Kayıt | IndexedDB (dosya sistemi), localStorage (ayarlar) | Sunucusuz kalıcılık |
| Çevrimdışı | PWA (Service Worker) | İnternetsiz kullanım |
| Test | Vitest (birim), Playwright (tarayıcı) | |
| Yayın | GitHub Actions → GitHub Pages | Her `main` güncellemesinde otomatik |

### 6.3 Modüller

```
src/
  terminal/        xterm.js sarmalayıcı, satır düzenleyici, geçmiş, tamamlama
  profiles/        görünüm profilleri: gnome, macos, wt, conhost, ...
  shells/
    posix/         ayrıştırıcı (tokenizer + parser), genişletme, yönlendirme, iş kontrolü
      bash/ zsh/ sh/ fish/
    powershell/    nesne borusu, cmdlet çağırma, biçimlendirme
    cmd/           cmd ayrıştırıcısı, %değişken% genişletme, .bat yorumlayıcı
  commands/
    unix/          ls, cd, grep, ... (her komut ayrı dosya)
    powershell/    Get-ChildItem, ... 
    cmd/           dir, copy, ...
  vfs/             sanal dosya sistemi: Unix ve Windows yol kuralları, izinler, zaman
  sim/             sahte ağ, sahte paket yöneticisi, sahte süreçler, sahte git
  lessons/         ders motoru: adım, kontrol kuralları, ipucu, tekrar zamanlayıcı
  ui/              başlangıç seçimi, ders paneli, ilerleme, ayarlar
content/
  tr/ en/          ders içerik dosyaları (YAML)
  man/             kılavuz sayfaları (özgün Türkçe özet + resmî kaynağa bağlantı)
tests/
  parity/          gerçek kabuk çıktısıyla karşılaştırma testleri
```

### 6.4 Arayüz sözleşmeleri

**Komut sözleşmesi (ÖNERİ):**

```ts
interface Command {
  name: string;               // "ls"
  shells: ShellId[];          // ["bash","zsh","sh","fish"]
  run(ctx: CommandContext, args: string[]): Promise<number>; // çıkış kodu
  complete?(ctx: CompletionContext): string[];                // Tab tamamlama
  manPage: string;            // content/man içindeki kimlik
}
```

**Ders içerik dosyası (ÖNERİ):**

```yaml
id: linux.L2.mkdir
shell: bash
profile: gnome
title: Klasör oluşturma
setup:            # dersin başlangıç dosya sistemi
  cwd: /home/kaan
  files: { notlar.txt: "alışveriş" }
steps:
  - explain: "mkdir yeni klasör oluşturur."
  - demo: "mkdir proje"
  - guided: { type: "mkdir okul" }
  - task:
      prompt: "belgeler adında bir klasör oluştur."
      check: { dirExists: /home/kaan/belgeler }
      hints: ["mkdir komutunu kullan.", "mkdir belgeler"]
review: { after: [1, 3, 7] }   # gün
```

**Kontrol türleri:** `dirExists`, `fileExists`, `fileContains`, `outputContains`, `exitCode`, `cwdIs`, `envVar`, `commandUsed`. Bir görev birden çok kontrolü birleştirebilir.

### 6.5 Gerçeklik (aynı görünüm ve davranış) listesi

Her profil için kabul ölçütü:

1. Pencere çerçevesi, başlık, sekme çubuğu gerçek terminale benzer.
2. Renk paleti ve yazı tipi boyutu gerçek varsayılana eşittir.
3. İstem (prompt) gerçek varsayılana eşittir. Örnek: `kaan@kadikoy:~$`, `kaan@MacBook ~ %`, `PS C:\Users\Kaan>`, `C:\Users\Kaan>`.
4. Hata mesajları gerçek metinle aynıdır. Örnek: `bash: foo: command not found`.
5. Klavye: Tab, ↑/↓, Ctrl+C, Ctrl+L, Ctrl+R, Ctrl+A/E, Ctrl+D, Home/End çalışır.
6. Fare: o terminalin sağ tık, seçim ve yapıştırma davranışı çalışır.
7. Tab tamamlama gerçek kabuğa benzer: bash'te çift Tab liste gösterir, zsh'de menü açar, PowerShell'de sırayla döner.
8. Tarayıcının kendi kısayolları (Ctrl+W, Ctrl+T) sınırlıdır. Bu durum ekranda açıklanır. Gerekirse "tam ekran" önerilir.

---

## 7. İş paketleri ve fazlar

Emek tahminleri VARSAYIMDIR. Dayanak: tek geliştirici (Claude oturumları) + Kaan'ın inceleme ve testi. F0 bitince gerçek hıza göre güncellenir.

| ID | Faz | Çıktı | Önkoşul | Emek (aralık) | Bitiş kontrolü |
|---|---|---|---|---|---|
| F0 | Uçtan uca kesit | Vite + xterm.js iskeleti, GNOME profili, bash'in 10 komutu, 3 ders, başlangıç seçimi ekranı, GitHub Pages yayını | yok | 3–6 oturum | Canlı adreste L1 dersi baştan sona çözülür |
| F1 | Bash çekirdeği | POSIX ayrıştırıcı, sanal dosya sistemi, ~60 çekirdek komut, L0–L8 dersleri | F0 | 10–20 oturum | Uyum testleri (bölüm 8) geçer |
| F2 | Gerçeklik katmanı | Tab tamamlama, geçmiş, Ctrl+R, fare davranışları, `man` sayfaları | F1 | 5–10 oturum | 6.5 listesi GNOME için tam |
| F3 | macOS yolu | zsh motoru, Terminal.app profili, M1–M5 | F2 | 5–10 oturum | M yolu baştan sona çözülür |
| F4 | PowerShell | Nesne borusu motoru, ~40 cmdlet, Windows Terminal profili, P0–P11 | F2 | 12–25 oturum | PowerShell uyum testleri geçer |
| F5 | cmd | cmd ayrıştırıcı, ~35 komut, `.bat`, conhost profili, C0–C7 | F2 | 6–12 oturum | cmd uyum testleri geçer |
| F6 | İleri içerik | L9–L17, fish, ek profiller, git/vim/tmux simülasyonları | F1–F5 | 15–30 oturum | Her araç yolunun bağımsız görevi çözülür |
| F7 | Gerçek Linux laboratuvarı | v86 + küçük Alpine imajı, isteğe bağlı yükleme | F0 | 4–8 oturum | Tarayıcıda gerçek `bash` açılır; site 1 GB altında |
| F8 | Cila | Erişilebilirlik, mobil klavye, İngilizce, PWA, seviye testleri | F1 | 5–10 oturum | Bölüm 9 kontrolleri geçer |

**Sıra ve paralellik:** F3, F4 ve F5 mantıksal olarak bağımsızdır. Tek geliştirici olduğu için sırayla yapılır. Kritik yol: F0 → F1 → F2 → F4. PowerShell motoru en büyük iştir. F7, F0'dan sonra her zaman eklenebilir.

**Önerilen ilk yayın (v1.0):** F0 + F1 + F2 + F3. Linux ve macOS yolları tam olur. Windows yolları v1.1 ve v1.2 olarak gelir.

---

## 8. Doğrulama: simülasyon gerçekle aynı mı?

Bu projenin en büyük riski, yanlış davranış öğretmektir. Çözüm: **uyum testleri (parity tests)**.

1. Her test bir komut dizisi ve başlangıç dosya sistemi içerir.
2. GitHub Actions bu diziyi gerçek kabuklarda çalıştırır:
   - `ubuntu-latest` üzerinde bash, sh (dash), zsh, fish, pwsh
   - `macos-latest` üzerinde zsh ve BSD araçları
   - `windows-latest` üzerinde cmd, Windows PowerShell 5.1, pwsh
3. Gerçek çıktılar `tests/parity/golden/` klasörüne kaydedilir.
4. Simülasyon aynı diziyi çalıştırır. Çıktı ve çıkış kodu karşılaştırılır.
5. Zaman, kullanıcı adı gibi değişken alanlar karşılaştırmadan önce sabitlenir.
6. Fark varsa test başarısız olur. Yayın durur.

Bu yöntem, "her şey aynı" isteğini ölçülebilir yapar.

---

## 9. Kalite ve erişilebilirlik kabul ölçütleri

1. İlk açılış, orta hızlı mobil bağlantıda 3 saniyenin altında yüklenir (v86 hariç). ÖNERİ hedeftir.
2. Klavye ile tüm arayüz kullanılır. Ekran okuyucu ders panelini okur.
3. Renk karşıtlığı WCAG 2.2 AA düzeyini geçer.
4. Mobilde sanal klavye üzerinde Tab, Ctrl, Esc ve ok tuşları için ek tuş çubuğu vardır.
5. Uygulama internet olmadan açılır (PWA).
6. Desteklenmeyen komut sahte çıktı üretmez. "Desteklenmiyor" mesajı verir.

---

## 10. Riskler

| Risk | Etki | Erken işaret | Önlem |
|---|---|---|---|
| Kapsam şişmesi ("tüm komutlar") | Proje bitmez | F1 süresi tahmini 2 kat aşar | Katmanlı kapsam (2.3); v1.0 sadece Linux + macOS |
| Yanlış davranış öğretme | Kullanıcı gerçek terminalde şaşırır | Kullanıcı hata bildirimi | Uyum testleri (bölüm 8) |
| PowerShell nesne modeli karmaşık | F4 uzar | P4 dersi motoru zorlar | Önce sık kullanılan 40 cmdlet; `Format-Table` çıktısını uyum testiyle sabitle |
| Tarayıcı kısayolları çakışır | Ctrl+W sekmeyi kapatır | Test sırasında | Ekranda uyarı, tam ekran modu, uygulama içi alternatif |
| Marka ve görünüm hakları | Kaldırma talebi | | Resmî logo ve yazı tipi yok; özgün çizim; "benzer görünüm" ifadesi |
| v86 imajı büyük | Yavaş açılış, Pages boyut sınırı | İmaj > 100 MB | Küçük Alpine/Buildroot imajı; isteğe bağlı yükleme |
| Kaan'ın test süresi az | Hatalar geç bulunur | | Her fazın sonunda 15 dakikalık kontrol listesi |

---

## 11. Kararlar

| Karar | Seçenek | Gerekçe | Durum |
|---|---|---|---|
| Ana motor | JavaScript simülasyonu | Her kabuk mümkün, ders kontrolü kolay, Pages uyumlu | UYGULANDI |
| Gerçek Linux | v86, F7'de, isteğe bağlı | Lisans uygun, boyut riski sınırlı | ÖNERİ |
| İlk yayın kapsamı | Linux + macOS | Kritik yolun en kısa parçası | KAAN ONAYLADI |
| Diller | Türkçe ve İngilizce | Kaan'ın isteği | KAAN ONAYLADI |
| Sıra | Yaygınlık sırası (kabuk ve terminal) | Kaan'ın isteği | KAAN ONAYLADI |
| Uygulama adı | "Terminal Kadıköy" | | KAAN ONAYLADI |

Kaan bu önerilerden birini değiştirirse, etkilenen fazlar yeniden planlanır.

---

## 12. İlk uygulanabilir adım

**F0 başlangıcı:**
1. Vite + TypeScript projesini oluştur.
2. xterm.js'i GNOME profiliyle ekrana koy.
3. `echo`, `pwd`, `ls`, `cd`, `mkdir`, `touch`, `cat`, `rm`, `clear`, `help` komutlarını yaz.
4. Başlangıç seçimi ekranını ve 3 dersi ekle.
5. GitHub Actions ile GitHub Pages'e yayınla.
6. Kaan canlı adreste ilk dersi çözer ve geri bildirim verir.

---

## 13. Kaynaklar

| Konu | Kaynak | Tür | Erişim |
|---|---|---|---|
| Terminal bileşeni | xterm.js, MIT lisans, `@xterm/*` eklentileri · https://github.com/xtermjs/xterm.js | Resmî | 2026-12-09 |
| GitHub Pages sınırları | https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits | Resmî | 2026-12-09 |
| Windows Terminal seçim ve sağ tık | https://learn.microsoft.com/en-us/windows/terminal/selection · https://learn.microsoft.com/windows/terminal/customize-settings/interaction | Resmî | 2026-12-09 |
| GNOME Terminal kopyala/yapıştır | https://help.gnome.org/gnome-terminal/txt-copy-paste.html | Resmî | 2026-12-09 |
| FreeBSD 14.0: root için varsayılan kabuk sh | https://forums.freebsd.org/threads/in-freebsd-14-system-default-shell-for-the-root.91451/ ve kaynak ağacı RELNOTES | Resmî sürüm notu (kaynak) | 2026-12-09 |
| Arch kurulum ortamı zsh, yeni kullanıcı bash | https://wiki.archlinux.org/title/Installation_guide, https://wiki.archlinux.org/title/Zsh | ArchWiki (resmî) | 2026-12-09 |
| v86 emülatör | https://github.com/copy/v86 (BSD lisans) | Resmî depo | 2026-12-09 |
| WebVM lisansı | https://github.com/leaningtech/webvm | Resmî depo | 2026-12-09 |
| PowerShell 7.6 LTS | https://devblogs.microsoft.com/powershell/announcing-powershell-7-6/ · https://learn.microsoft.com/en-us/powershell/scripting/install/powershell-support-lifecycle | Resmî | 2026-12-09 |
| cmd komut başvurusu | https://learn.microsoft.com/windows-server/administration/windows-commands/windows-commands | Resmî | 2026-12-09 |
| GNU Bash 5.3 | https://lists.gnu.org/archive/html/bug-bash/2025-07/msg00005.html · https://www.gnu.org/software/bash/manual/ | Resmî | 2026-12-09 |
| zsh kılavuzu | https://zsh.sourceforge.io/Doc/ | Resmî | ders yazımında okunacak |
| fish kılavuzu | https://fishshell.com/docs/current/ | Resmî | ders yazımında okunacak |
| Git for Windows sürüm notları (2.56.1(2), Bash 5.3.20, Cygwin 3.6.12, MINGW64 → UCRT64) | https://raw.githubusercontent.com/git-for-windows/build-extra/main/ReleaseNotes.md | Resmî | 2026-12-09 |
| WSL 2 çekirdeği 6.18 (linux-msft-wsl-6.18.54.1) | https://github.com/microsoft/WSL2-Linux-Kernel/releases · https://www.phoronix.com/news/WSL2-Linux-Kernel-Fence-Sharing | Resmî + ikincil | 2026-12-09 |
| Nushell kitabı ve komut belgeleri (0.117) | https://github.com/nushell/nushell.github.io · https://github.com/nushell/nushell | Resmî | 2026-12-09 |
| Fedora 45 (3 Kasım 2026): çekirdek 7.2, GNOME 51, dnf5 | https://www.phoronix.com/news/Fedora-45-Released · https://itsfoss.com/news/fedora-45-features/ | İkincil | 2026-12-09 |
| pacman işlemleri ve çıktısı | https://wiki.archlinux.org/title/Pacman · pacman(8) | ArchWiki (resmî) | 2026-12-09, erişim engelli; bilinen biçim kullanıldı |
| Arch `/etc/skel/.bashrc` istemi `[\u@\h \W]\$` | https://wiki.archlinux.org/title/Bash/Prompt_customization | ArchWiki (resmî) | 2026-12-09, erişim engelli |
| OpenBSD 8.0 (20 Ekim 2026, 61. sürüm) | https://phoronix.com/news/OpenBSD-8.0-Released · https://linuxiac.com/openbsd-8-0-released-with-64-vcpu-vm-support-intel-arc-graphics/ | İkincil (resmî sayfa bu ortamdan açılmadı) | 2026-12-09 |
| OpenBSD ksh varsayılan PS1: ana makine adının ilk kısmı ve `$ ` (root `# `); PS2 `> ` | https://raw.githubusercontent.com/openbsd/src/master/bin/ksh/ksh.1 | Resmî kaynak ağacı (man sayfası) | 2026-12-09 |
| Alpine Linux 3.25.0 (3 Aralık 2026, Linux 7.3) | https://phoronix.com/news/Alpine-Linux-3.25 · https://linuxiac.com/alpine-linux-3-25-lands-with-kernel-7-3-lts-and-updated-desktops/ | İkincil | 2026-12-09 |
| FreeBSD 15.1-RELEASE (16 Haziran 2026); 15.2 RC2 aşamasında (6 Aralık 2026) | https://www.freebsd.org/releases/15.1R/ · https://lists.freebsd.org/archives/freebsd-stable/2026-December/004405.html | Resmî | 2026-12-09 |
| FreeBSD 14'ten beri root kabuğu sh; csh/tcsh ana sistemde (FreeBSD-csh paketi) | https://forums.freebsd.org/goto/post?id=673441 · https://lists.freebsd.org/archives/freebsd-bugs/2025-September/030112.html | Forum + hata kaydı | 2026-12-09 |
| macOS Terminal kullanıcı kılavuzu | https://support.apple.com/guide/terminal/welcome/mac | Resmî | ders yazımında okunacak |

"Ders yazımında okunacak" satırları bu planda okunmadı. İlgili faz başlamadan önce okunur.

---

## 14. Eksik analizi ve plan (v1.40 sonrası) · 2026-12-15

Kaan'ın sorusu: "Ne kaldı? İstenen her şey var mı? Hiçbir eksik olmasın, her şey doğru olsun."
Yöntem: ilk istek ve bu planın bölüm 1, 2, 5, 8 ve 9'u, kodun gerçek durumuyla ölçülerek karşılaştırıldı.

### 14.1 İlk istek: karşılandı mı?

| İstek | Durum | Kanıt |
|---|---|---|
| Terminali öğreten, etkileşimli web uygulaması | VAR | 15 yol, 446 ders (Linux 61, macOS 50, Windows 24, cmd 22 …) |
| Gerçek terminal görünümü | VAR | 25'ten çok pencere profili (`src/term/profiles.ts`) |
| GitHub Pages'te çalışır | VAR | `pages.yml`, canlı site |
| Bütün işletim sistemlerinin terminalleri (bash, zsh, PowerShell, cmd, fish …) | VAR | bash, zsh, sh, fish, Nushell, PowerShell 7 ve 5.1, cmd, WSL, Git Bash, Arch, Fedora, Alpine, FreeBSD sh, tcsh, OpenBSD ksh |
| Kullanıcı başta ne öğreneceğini seçer | VAR | Başlangıç seçimi; v1.39'dan beri bilgisayara göre süzülü |

### 14.2 Ölçümle bulunan eksikler

| No | Eksik | Ölçüm | Önem |
|---|---|---|---|
| E1 | Gerçekte var olan komutlar "bulunamadı" diyor (bölüm 9.6'ya aykırı: yanlış öğretir) | zsh `setopt` (zsh'in kendi komutu); macOS `defaults`, `mdfind`, `caffeinate`; PowerShell `Export-Csv`, `Get-Service`, `winget`; cmd `robocopy`, `chkdsk`; bash `ip`, `systemctl`, `crontab` | En yüksek |
| E2 | Hata: `xargs` seçenekleri okumuyor | `echo a b \| xargs -n1 echo` → "-n1: command not found" | En yüksek |
| E3 | Başarı ölçütü (bölüm 1) karşılanmıyor: her modülün sonunda ipucusuz bağımsız görev yok | Her yolda yalnız 2 bağımsız görev dersi. Linux: 26 modülün 24'ünde yok | Yüksek |
| E4 | Planlanan komutların 29'u derslerde yok | Linux: apropos, locate, chown, umask, xargs, while, jq, cron. macOS: setopt, defaults, mdfind, caffeinate, /Applications, ~/Library. PowerShell: ForEach-Object, Export-Csv, ConvertTo-Json, @{} @(), Get-Service, foreach, function, winget. cmd: robocopy, dir /s, more, goto, call | Yüksek |
| E5 | Kısa yollar: yeni başlayan için yetmez | FreeBSD 6, tcsh 6, OpenBSD 5, Alpine 5, Git Bash 8 ders. sh, fish, Nushell 13–14 ders ve temel komutları bildiğini varsayar | Yüksek |
| E6 | Bölüm 5.5 eksik: güvenlik modülü yok; yol sonu seviye testi yok | Derslerde `rm -rf` tehlikesi yok; seviye testi yalnız başlangıçta | Orta |
| E7 | Bölüm 8 eksik: gerçek çıktıyla karşılaştırma yalnız bash, sh, fish ve Windows için | zsh/macOS (macos-latest), Arch, Fedora, Alpine (Docker) yok. Nushell, FreeBSD, OpenBSD belgeye dayalı | Orta |
| E8 | Kaan'ın açık istekleri | `sleep 3` dersi anlaşılmadı; bir adım erken yazılan komut sayılmıyor; karşılamada terminal penceresi seçimi yok | Orta |
| E9 | Tepkisiz eylem testi her ekranı kapsamıyor | Laboratuvar, ayarlar, tekrar, serbest pratik, karşılama, defter denenmedi | Orta |

### 14.3 Sürüm planı (önem sırasıyla)

Her sürüm aynı kapıdan geçer: birim testleri, 16 yollu e2e (0 hata), tepkisiz eylem testi (0), axe (0), canlı doğrulama.

| Sürüm | İçerik | Kabul ölçütü |
|---|---|---|
| ~~v1.40 Doğruluk~~ (YAPILDI) | E1 + E2. Gerçekte var olan ama simülatörde olmayan her komut, kendi dilinde dürüst bir not verir ("Bu komut gerçek sistemde var; simülatörde henüz yok"), sahte "bulunamadı" vermez. `xargs` seçenekleri. `setopt`/`unsetopt` zsh komutu | Her işletim sistemi için gerçek komut listesi testi: hiçbiri "not found" vermez; `xargs -n`, `-I`, `-0` gerçek bash ile aynı |
| ~~v1.41 Kaan'ın istekleri~~ (YAPILDI) | E8: `sleep` dersi metni (çıktı yok, istem 3 saniye yok); açıklama adımında bir sonraki komutu yazınca adım sayılır; karşılamada işletim sistemine göre terminal penceresi seçimi | Tarayıcı testi: erken komut sayılır; her bilgisayarda yalnız kendi pencereleri |
| ~~v1.42 Eksik komutlar 1a: Linux~~ (YAPILDI) | `crontab` (dosyadan kurma, `-l`, `-e`, `-r`, `-i`, `-n`; hata satır numaraları Vixie cron ile aynı). Kabuk düzeltmeleri: `{ ...; } 2>&1`, `done > dosya`, `fi > dosya` gibi bileşik komutlardan sonraki yönlendirmeler artık çalışır; `while read` her turda bir sonraki satırı okur (önce aynı satırı sonsuz okuyordu) | Gerçek Ubuntu `crontab` ile 23 durum aynı; gerçek bash ile +13 durum aynı |
| ~~v1.43 Eksik komutlar 1b: Linux~~ (YAPILDI) | `jq` (Ubuntu'da `apt install jq` ile, macOS 15'te hazır), `chown` (-R, -v, -c, geçersiz kullanıcı/grup, sudo ile), kabukta `<<<`. `locate` v1.44'e kaldı: Ubuntu'da varsayılan kurulu olup olmadığı doğrulanmadı | Gerçek jq ile 93 durum aynı; chown metinleri gerçek GNU chown'dan |
| ~~v1.44 Eksik komutlar 1c: Windows~~ (YAPILDI) | macOS `defaults`/`mdfind`/`caffeinate`; PowerShell `Export-Csv`/`Import-Csv`/`Get-Service`/`winget`; cmd `robocopy`/`more`/`goto`/`call` | Windows CI karşılaştırması (gerçek Windows çıktısı) |
| ~~v1.45 / v1.46 Eksik komutlar 2 (dersler)~~ (YAPILDI) | E4'ün ders tarafı: Linux ve macOS (v1.45), macOS, PowerShell ve cmd (v1.46). `locate` yalnız açıklama olarak: Ubuntu'da kurulu gelmez | Her planlanan komut en az bir derste; her dersin adımları motorda çalışır |
| v1.47 Bağımsız görev her modülde | E3: her modülün sonunda ipucusuz görev (önce Linux, macOS, Windows, cmd) | Test: her modülde en az bir bağımsız görev; çözümler sırayla çalışır |
| v1.48 Kısa yollar | E5: FreeBSD, OpenBSD, Alpine, Git Bash, tcsh yollarına uygun temel modüller; sh, fish, Nushell için "önce temel" önerisi | Her yolda temel modüller; her dersin çözümü o motorda çalışır |
| v1.49 Güvenlik ve yol sonu sınavı | E6 | Güvenlik modülü 4 yolda; yol sonu sınavı sonucu gösterir |
| v1.50 Gerçek çıktı karşılaştırması | E7: macos-latest üzerinde zsh ve BSD araçları; Docker ile Arch, Fedora, Alpine | Karşılaştırma CI'da yeşil. Dış ikili dosya çalıştırmak izin gerektirirse durur ve Kaan'a sorulur |
| v1.51 Tam ekran denetimi | E9: tepkisiz eylem testi bütün ekranlarda | Bütün ekranlarda 0 |

### 14.4 Sınırlar (dürüst)

1. Gerçek Windows ve macOS tarayıcıda çalıştırılamaz (lisans). Bunlar simülasyon olarak kalır.
2. Nushell'in gerçek çıktısı ile karşılaştırma için Kaan'ın izni gerekir (indirilen ikili dosya). Bu izin şimdiye kadar verilmedi.
3. "Bütün komutlar" mümkün değildir (bölüm 2.3). Hedef: planlanan katmanlar tam, geri kalanı dürüst not.
