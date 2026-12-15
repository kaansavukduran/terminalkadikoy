// Short manual pages, written for this project (not copied from upstream manuals).
// Real manuals are longer; these keep the same layout so learners know how to read them.

export interface ManPage {
  section?: number;
  desc: string;
  synopsis: string[];
  body: string[];
  options?: [string, string][];
  examples?: [string, string][];
  seeAlso?: string[];
}

export const MANPAGES: Record<string, ManPage> = {
  ls: {
    desc: 'list directory contents',
    synopsis: ['ls [OPTION]... [FILE]...'],
    body: ['List information about the FILEs (the current directory by default). Entries are sorted alphabetically.'],
    options: [
      ['-a, --all', 'do not ignore entries starting with .'],
      ['-A, --almost-all', 'do not list implied . and ..'],
      ['-l', 'use a long listing format'],
      ['-h, --human-readable', 'with -l, print sizes like 1K 234M 2G'],
      ['-R, --recursive', 'list subdirectories recursively'],
      ['-r, --reverse', 'reverse order while sorting'],
      ['-t', 'sort by time, newest first'],
      ['-S', 'sort by file size, largest first'],
      ['-F, --classify', 'append indicator (one of */=>@|) to entries'],
      ['-1', 'list one file per line'],
      ['-d, --directory', 'list directories themselves, not their contents'],
    ],
    examples: [
      ['ls -la', 'Show all files, also hidden ones, with details.'],
      ['ls -lh Documents', 'Show the contents of Documents with readable sizes.'],
    ],
    seeAlso: ['dir', 'tree', 'stat'],
  },
  cd: {
    desc: 'change the shell working directory',
    synopsis: ['cd [DIR]'],
    body: ['Change the current directory to DIR. The default DIR is the value of the HOME shell variable. "cd -" goes back to the previous directory. ".." is the parent directory.'],
    examples: [
      ['cd /etc', 'Go to /etc.'],
      ['cd ..', 'Go up one directory.'],
      ['cd', 'Go to your home directory.'],
    ],
    seeAlso: ['pwd'],
  },
  pwd: {
    desc: 'print name of current/working directory',
    synopsis: ['pwd [OPTION]...'],
    body: ['Print the full filename of the current working directory.'],
    seeAlso: ['cd'],
  },
  mkdir: {
    desc: 'make directories',
    synopsis: ['mkdir [OPTION]... DIRECTORY...'],
    body: ['Create the DIRECTORY(ies), if they do not already exist.'],
    options: [
      ['-p, --parents', 'no error if existing, make parent directories as needed'],
      ['-v, --verbose', 'print a message for each created directory'],
      ['-m, --mode=MODE', 'set file mode (as in chmod)'],
    ],
    examples: [['mkdir -p projects/web/css', 'Create the three directories in one step.']],
    seeAlso: ['rmdir', 'rm'],
  },
  rmdir: {
    desc: 'remove empty directories',
    synopsis: ['rmdir [OPTION]... DIRECTORY...'],
    body: ['Remove the DIRECTORY(ies), if they are empty. Use rm -r to remove a directory that is not empty.'],
    seeAlso: ['rm', 'mkdir'],
  },
  touch: {
    desc: 'change file timestamps',
    synopsis: ['touch [OPTION]... FILE...'],
    body: ['Update the access and modification times of each FILE to the current time. A FILE argument that does not exist is created empty.'],
    options: [['-c, --no-create', 'do not create any files']],
    seeAlso: ['ls', 'stat'],
  },
  rm: {
    desc: 'remove files or directories',
    synopsis: ['rm [OPTION]... [FILE]...'],
    body: [
      'rm removes each specified file. By default, it does not remove directories.',
      'Files removed with rm do not go to a trash folder. You cannot get them back.',
    ],
    options: [
      ['-f, --force', 'ignore nonexistent files and arguments, never prompt'],
      ['-i', 'prompt before every removal'],
      ['-r, -R, --recursive', 'remove directories and their contents recursively'],
      ['-d, --dir', 'remove empty directories'],
      ['-v, --verbose', 'explain what is being done'],
    ],
    seeAlso: ['rmdir', 'unlink'],
  },
  cp: {
    desc: 'copy files and directories',
    synopsis: ['cp [OPTION]... SOURCE DEST', 'cp [OPTION]... SOURCE... DIRECTORY'],
    body: ['Copy SOURCE to DEST, or multiple SOURCE(s) to DIRECTORY.'],
    options: [
      ['-r, -R, --recursive', 'copy directories recursively'],
      ['-i, --interactive', 'prompt before overwrite'],
      ['-n, --no-clobber', 'do not overwrite an existing file'],
      ['-v, --verbose', 'explain what is being done'],
    ],
    seeAlso: ['mv'],
  },
  mv: {
    desc: 'move (rename) files',
    synopsis: ['mv [OPTION]... SOURCE DEST', 'mv [OPTION]... SOURCE... DIRECTORY'],
    body: ['Rename SOURCE to DEST, or move SOURCE(s) to DIRECTORY.'],
    options: [
      ['-i, --interactive', 'prompt before overwrite'],
      ['-n, --no-clobber', 'do not overwrite an existing file'],
      ['-v, --verbose', 'explain what is being done'],
    ],
    seeAlso: ['cp', 'rename'],
  },
  cat: {
    desc: 'concatenate files and print on the standard output',
    synopsis: ['cat [OPTION]... [FILE]...'],
    body: ['Concatenate FILE(s) to standard output. With no FILE, or when FILE is -, read standard input. Press Ctrl+D to end the input.'],
    options: [
      ['-n, --number', 'number all output lines'],
      ['-b, --number-nonblank', 'number nonempty output lines'],
      ['-A, --show-all', 'show tabs as ^I and line ends as $'],
    ],
    seeAlso: ['less', 'head', 'tail'],
  },
  less: {
    desc: 'opposite of more (a file viewer)',
    synopsis: ['less [FILE]...'],
    body: ['less shows a file one screen at a time.', 'Keys: SPACE or f next page, b previous page, j or DOWN next line, k or UP previous line, g top, G bottom, /pattern search, n next match, q quit, h help.'],
    seeAlso: ['more', 'cat'],
  },
  more: {
    desc: 'file perusal filter for crt viewing',
    synopsis: ['more [FILE]...'],
    body: ['more shows a file one screen at a time. Press SPACE for the next page and q to quit.'],
    seeAlso: ['less'],
  },
  head: {
    desc: 'output the first part of files',
    synopsis: ['head [OPTION]... [FILE]...'],
    body: ['Print the first 10 lines of each FILE to standard output.'],
    options: [
      ['-n, --lines=NUM', 'print the first NUM lines instead of the first 10'],
      ['-c, --bytes=NUM', 'print the first NUM bytes'],
    ],
    seeAlso: ['tail'],
  },
  tail: {
    desc: 'output the last part of files',
    synopsis: ['tail [OPTION]... [FILE]...'],
    body: ['Print the last 10 lines of each FILE to standard output.'],
    options: [
      ['-n, --lines=NUM', 'output the last NUM lines; use +NUM to start at line NUM'],
      ['-f, --follow', 'output appended data as the file grows; stop with Ctrl+C'],
    ],
    seeAlso: ['head'],
  },
  wc: {
    desc: 'print newline, word, and byte counts for each file',
    synopsis: ['wc [OPTION]... [FILE]...'],
    body: ['Print newline, word, and byte counts for each FILE, and a total line if more than one FILE is given.'],
    options: [
      ['-l, --lines', 'print the newline counts'],
      ['-w, --words', 'print the word counts'],
      ['-c, --bytes', 'print the byte counts'],
      ['-m, --chars', 'print the character counts'],
    ],
  },
  grep: {
    desc: 'print lines that match patterns',
    synopsis: ['grep [OPTION...] PATTERNS [FILE...]'],
    body: ['grep searches for PATTERNS in each FILE and prints each line that matches.'],
    options: [
      ['-i, --ignore-case', 'ignore case distinctions'],
      ['-v, --invert-match', 'select non-matching lines'],
      ['-n, --line-number', 'prefix each line with its line number'],
      ['-c, --count', 'print only a count of matching lines'],
      ['-r, --recursive', 'read all files under each directory'],
      ['-l, --files-with-matches', 'print only names of files with matches'],
      ['-w, --word-regexp', 'match only whole words'],
      ['-E, --extended-regexp', 'PATTERNS are extended regular expressions'],
      ['-o, --only-matching', 'show only the matching part of the line'],
    ],
    examples: [['grep -in error log.txt', 'Find "error" in any case, with line numbers.']],
    seeAlso: ['find', 'sed', 'awk'],
  },
  find: {
    desc: 'search for files in a directory hierarchy',
    synopsis: ['find [starting-point...] [expression]'],
    body: ['find walks the directory tree under each starting point and prints the files that match the expression.'],
    options: [
      ['-name PATTERN', 'base of file name matches shell PATTERN (use quotes: "*.txt")'],
      ['-iname PATTERN', 'like -name, but case insensitive'],
      ['-type f|d', 'file is a regular file (f) or a directory (d)'],
      ['-maxdepth N', 'descend at most N levels'],
      ['-mindepth N', 'do not act on files at levels less than N'],
      ['-empty', 'file or directory is empty'],
      ['-size [+-]N[ck]', 'file size is (more than / less than) N bytes (c) or KiB (k)'],
      ['-delete', 'delete the found files'],
    ],
    examples: [['find . -name "*.txt"', 'Find all .txt files under the current directory.']],
    seeAlso: ['locate', 'grep'],
  },
  sort: {
    desc: 'sort lines of text files',
    synopsis: ['sort [OPTION]... [FILE]...'],
    body: ['Write sorted concatenation of all FILE(s) to standard output.'],
    options: [
      ['-n, --numeric-sort', 'compare according to string numerical value'],
      ['-r, --reverse', 'reverse the result of comparisons'],
      ['-u, --unique', 'output only the first of an equal run'],
      ['-k, --key=N', 'sort by field N'],
      ['-t, --field-separator=SEP', 'use SEP instead of blank to separate fields'],
      ['-h, --human-numeric-sort', 'compare human readable numbers (e.g., 2K 1G)'],
    ],
    seeAlso: ['uniq'],
  },
  uniq: {
    desc: 'report or omit repeated lines',
    synopsis: ['uniq [OPTION]... [INPUT [OUTPUT]]'],
    body: ['Filter adjacent matching lines. Use sort first, because uniq only sees lines that are next to each other.'],
    options: [
      ['-c, --count', 'prefix lines by the number of occurrences'],
      ['-d, --repeated', 'only print duplicate lines'],
      ['-u, --unique', 'only print unique lines'],
      ['-i, --ignore-case', 'ignore differences in case'],
    ],
    seeAlso: ['sort'],
  },
  cut: {
    desc: 'remove sections from each line of files',
    synopsis: ['cut OPTION... [FILE]...'],
    body: ['Print selected parts of lines from each FILE to standard output.'],
    options: [
      ['-d, --delimiter=DELIM', 'use DELIM instead of TAB for field delimiter'],
      ['-f, --fields=LIST', 'select only these fields, e.g. 1,3 or 2-4'],
      ['-c, --characters=LIST', 'select only these characters'],
    ],
  },
  tr: {
    desc: 'translate or delete characters',
    synopsis: ['tr [OPTION]... SET1 [SET2]'],
    body: ['Translate, squeeze, and/or delete characters from standard input, writing to standard output.'],
    options: [
      ['-d, --delete', 'delete characters in SET1'],
      ['-s, --squeeze-repeats', 'replace each sequence of a repeated character with one'],
    ],
    examples: [['echo hello | tr a-z A-Z', 'Print HELLO.']],
  },
  tee: {
    desc: 'read from standard input and write to standard output and files',
    synopsis: ['tee [OPTION]... [FILE]...'],
    body: ['Copy standard input to each FILE, and also to standard output.'],
    options: [['-a, --append', 'append to the given FILEs, do not overwrite']],
  },
  sed: {
    desc: 'stream editor for filtering and transforming text',
    synopsis: ['sed [OPTION]... {script} [input-file]...'],
    body: ['sed reads input line by line, applies the script, and writes the result. The most common script is s/OLD/NEW/ (substitute).'],
    options: [
      ['-n', 'do not print lines automatically'],
      ['-i', 'edit files in place'],
      ['-E', 'use extended regular expressions'],
    ],
    examples: [['sed "s/cat/dog/g" pets.txt', 'Replace every "cat" with "dog".']],
    seeAlso: ['awk', 'grep'],
  },
  awk: {
    desc: 'pattern scanning and processing language',
    synopsis: ["awk [-F fs] 'program' [file ...]"],
    body: ['awk splits each line into fields: $1 is the first field, $2 the second, $0 the whole line. NR is the line number and NF the number of fields.'],
    examples: [
      ["awk '{print $1}' data.txt", 'Print the first column.'],
      ["awk -F, '$3 > 50 {print $1}' grades.csv", 'Print names with a score above 50.'],
    ],
    seeAlso: ['sed', 'cut'],
  },
  echo: {
    desc: 'display a line of text',
    synopsis: ['echo [SHORT-OPTION]... [STRING]...'],
    body: ['Echo the STRING(s) to standard output.'],
    options: [
      ['-n', 'do not output the trailing newline'],
      ['-e', 'enable interpretation of backslash escapes such as \\n'],
    ],
  },
  man: {
    desc: 'an interface to the system reference manuals',
    synopsis: ['man [SECTION] PAGE', 'man -k KEYWORD'],
    body: ['man shows the manual page of a command. Use the arrow keys or SPACE to move, /word to search and q to quit.', 'man -k KEYWORD searches the short descriptions of all pages.'],
    seeAlso: ['apropos', 'less'],
  },
  chmod: {
    desc: 'change file mode bits',
    synopsis: ['chmod [OPTION]... MODE[,MODE]... FILE...', 'chmod [OPTION]... OCTAL-MODE FILE...'],
    body: [
      'chmod changes the permissions of each FILE. The letters u (user/owner), g (group), o (others) and a (all) select who. + adds, - removes, = sets. r is read, w is write, x is execute.',
      'In octal mode each digit is a sum: 4 read, 2 write, 1 execute. For example 755 means rwxr-xr-x.',
    ],
    options: [['-R, --recursive', 'change files and directories recursively']],
    examples: [
      ['chmod +x script.sh', 'Make the script executable.'],
      ['chmod 644 notes.txt', 'Owner can read and write, others can only read.'],
    ],
    seeAlso: ['chown', 'ls'],
  },
  chown: {
    desc: 'change file owner and group',
    synopsis: ['chown [OPTION]... [OWNER][:[GROUP]] FILE...'],
    body: ['Change the owner and/or group of each FILE. Only the administrator (root) can do this.'],
    seeAlso: ['chmod', 'sudo'],
  },
  sudo: {
    section: 8,
    desc: 'execute a command as another user',
    synopsis: ['sudo command [arg ...]'],
    body: ['sudo runs a command as the administrator (root). It asks for YOUR password. While you type the password, the screen shows nothing. This is normal.', 'After a correct password, sudo does not ask again for 15 minutes.'],
    seeAlso: ['su', 'apt'],
  },
  apt: {
    section: 8,
    desc: 'command-line interface for the package management system',
    synopsis: ['apt [options] command [package ...]'],
    body: ['apt installs, removes and updates software packages on Debian and Ubuntu. Most commands need sudo.'],
    options: [
      ['update', 'download the list of available packages'],
      ['upgrade', 'install available upgrades'],
      ['install PKG', 'install a package'],
      ['remove PKG', 'remove a package'],
      ['search WORD', 'search for packages'],
      ['list --installed', 'list installed packages'],
    ],
    seeAlso: ['sudo', 'dpkg'],
  },
  brew: {
    desc: 'The Missing Package Manager for macOS (or Linux)',
    synopsis: ['brew install FORMULA...', 'brew uninstall FORMULA...', 'brew list', 'brew update'],
    body: ['Homebrew installs command-line tools on macOS. Do not use sudo with brew.'],
  },
  date: {
    desc: 'print or set the system date and time',
    synopsis: ['date [OPTION]... [+FORMAT]'],
    body: ['Display the current time. +FORMAT controls the output: %Y year, %m month, %d day, %H hour, %M minute, %S second, %A weekday name.'],
    examples: [['date +%Y-%m-%d', 'Print the date like 2026-12-09.']],
    seeAlso: ['cal'],
  },
  cal: {
    desc: 'display a calendar',
    synopsis: ['cal [[month] year]'],
    body: ['Display a simple calendar. Today is highlighted.'],
  },
  whoami: {
    desc: 'print effective user name',
    synopsis: ['whoami'],
    body: ['Print the user name of the current user.'],
    seeAlso: ['id'],
  },
  id: {
    desc: 'print real and effective user and group IDs',
    synopsis: ['id [USER]'],
    body: ['Print user and group information.'],
  },
  clear: {
    desc: 'clear the terminal screen',
    synopsis: ['clear'],
    body: ['Clear the screen. The keyboard shortcut Ctrl+L does the same.'],
  },
  history: {
    desc: 'display the command history list',
    synopsis: ['history [n]', 'history -c'],
    body: ['Show the commands you typed before, with numbers. Press the UP arrow to get the previous command. Press Ctrl+R to search the history.'],
  },
  which: {
    desc: 'locate a command',
    synopsis: ['which [-a] filename ...'],
    body: ['which prints the full path of the program that runs when you type a command name.'],
    seeAlso: ['type'],
  },
  type: {
    desc: 'display information about command type',
    synopsis: ['type NAME...'],
    body: ['Show how a name would be interpreted: alias, shell keyword, function, builtin or file on disk.'],
  },
  ps: {
    desc: 'report a snapshot of the current processes',
    synopsis: ['ps [options]'],
    body: ['ps shows the running processes. "ps aux" shows all processes of all users.'],
    seeAlso: ['top', 'kill'],
  },
  kill: {
    desc: 'send a signal to a process',
    synopsis: ['kill [-signal] PID...'],
    body: ['kill sends a signal (default TERM) to the processes with the given IDs. Find the ID with ps.'],
  },
  ping: {
    section: 8,
    desc: 'send ICMP ECHO_REQUEST to network hosts',
    synopsis: ['ping [-c count] destination'],
    body: ['ping checks if a computer on the network answers. It runs until you press Ctrl+C. In Terminal Kadıköy the network is simulated.'],
    options: [['-c count', 'stop after sending count packets']],
  },
  tree: {
    desc: 'list contents of directories in a tree-like format',
    synopsis: ['tree [-adL] [directory ...]'],
    body: ['tree shows the directory structure as a tree.'],
    options: [
      ['-a', 'show hidden files too'],
      ['-d', 'list directories only'],
      ['-L level', 'descend only level directories deep'],
    ],
  },
  nano: {
    desc: 'Nano\'s ANOther editor, inspired by Pico',
    synopsis: ['nano [FILE]'],
    body: ['nano is a small and friendly text editor. The bottom lines show the shortcuts. ^ means the Ctrl key.', 'Ctrl+O saves the file. Ctrl+X exits. Ctrl+K cuts a line and Ctrl+U pastes it. Ctrl+W searches.'],
  },
  file: {
    desc: 'determine file type',
    synopsis: ['file FILE...'],
    body: ['file looks at the content of each FILE and prints its type.'],
  },
  du: {
    desc: 'estimate file space usage',
    synopsis: ['du [OPTION]... [FILE]...'],
    body: ['Summarize disk usage of each FILE, recursively for directories.'],
    options: [
      ['-h', 'print sizes in human readable format'],
      ['-s', 'display only a total for each argument'],
    ],
  },
  df: {
    desc: 'report file system space usage',
    synopsis: ['df [OPTION]... [FILE]...'],
    body: ['Show how much disk space is used and available.'],
    options: [['-h', 'print sizes in powers of 1024 (e.g., 1023M)']],
  },
  uname: {
    desc: 'print system information',
    synopsis: ['uname [OPTION]...'],
    body: ['Print certain system information. With no OPTION, same as -s (kernel name).'],
    options: [
      ['-a, --all', 'print all information'],
      ['-r', 'print the kernel release'],
      ['-m', 'print the machine hardware name'],
    ],
  },
  env: {
    desc: 'run a program in a modified environment',
    synopsis: ['env [NAME=VALUE]... [COMMAND [ARG]...]'],
    body: ['With no COMMAND, print the environment variables.'],
    seeAlso: ['printenv', 'export'],
  },
  ln: {
    desc: 'make links between files',
    synopsis: ['ln [-s] TARGET LINK_NAME'],
    body: ['Create a link to TARGET with the name LINK_NAME. -s makes a symbolic link (a shortcut).'],
  },
  diff: {
    desc: 'compare files line by line',
    synopsis: ['diff FILE1 FILE2'],
    body: ['Show the lines that differ. Lines starting with < are from FILE1, lines with > are from FILE2.'],
  },
  xargs: {
    desc: 'build and execute command lines from standard input',
    synopsis: ['xargs [OPTION]... COMMAND [INITIAL-ARGS]...'],
    body: ['xargs reads items from standard input and runs the command with them as arguments. -n N: at most N items for each command. -I R: run the command once for each line and put the line in place of R. -0: items end with a null character (find -print0).'],
  },
  crontab: {
    desc: 'maintain crontab files for individual users',
    synopsis: ['crontab [ -u user ] file', 'crontab [ -u user ] [ -i ] { -e | -l | -r }'],
    body: ['crontab installs, shows or removes the table of jobs that cron runs at set times. Each line has five time fields (minute, hour, day of month, month, day of week) and a command. -l shows the table, -e edits it, -r removes it. In Terminal Kadıköy the table is kept, but no job runs: there is no cron daemon.'],
  },
  jq: {
    desc: 'Command-line JSON processor',
    synopsis: ['jq [options...] filter [files...]'],
    body: ['jq reads JSON text, applies the filter to each value and prints the results. . prints the input. .name selects a field. .[] gives each item of an array. | sends the results of one filter into the next. select(cond) keeps only the values where cond is true. -r prints strings without quotes. -c prints each result on one line. -n starts with null and reads no input. On Ubuntu, install it with: sudo apt install jq. macOS 15 and later has /usr/bin/jq.'],
  },
  seq: {
    desc: 'print a sequence of numbers',
    synopsis: ['seq [FIRST [INCREMENT]] LAST'],
    body: ['Print numbers from FIRST to LAST, in steps of INCREMENT.'],
  },
  open: {
    desc: 'open files and directories',
    synopsis: ['open [-a application] file ...'],
    body: ['open opens a file as if you double-clicked it in Finder. "open ." opens the current folder in Finder.'],
  },
  pbcopy: {
    desc: 'copy data to the clipboard',
    synopsis: ['pbcopy', 'pbpaste'],
    body: ['pbcopy puts its standard input into the clipboard. pbpaste prints the clipboard.'],
  },
  pbpaste: {
    desc: 'paste data from the clipboard',
    synopsis: ['pbpaste'],
    body: ['pbpaste prints the clipboard content to standard output.'],
  },
  say: {
    desc: 'Convert text to audible speech',
    synopsis: ['say [string ...]'],
    body: ['say speaks the text through the speakers.'],
  },
  sleep: {
    desc: 'delay for a specified amount of time',
    synopsis: ['sleep NUMBER'],
    body: ['Pause for NUMBER seconds. Press Ctrl+C to stop early.'],
  },
  export: {
    desc: 'set export attribute for shell variables',
    synopsis: ['export [name[=value] ...]'],
    body: ['Mark each name to be passed to child processes in the environment.'],
  },
  alias: {
    desc: 'define or display aliases',
    synopsis: ["alias [name[='value'] ...]"],
    body: ['An alias is a short name for a longer command. Without arguments, alias prints the list of aliases.'],
    examples: [["alias ll='ls -alF'", 'Now "ll" runs "ls -alF".']],
  },
  bash: {
    desc: 'GNU Bourne-Again SHell',
    synopsis: ['bash [options] [file]'],
    body: ['Bash is the shell (command language interpreter) of most Linux systems. It reads the commands you type and runs them.'],
  },
  zsh: {
    desc: 'the Z shell',
    synopsis: ['zsh [options] [file]'],
    body: ['Zsh is the default shell of macOS since macOS Catalina (2019).'],
  },
};
