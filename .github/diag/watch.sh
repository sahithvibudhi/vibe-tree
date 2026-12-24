declare -A seen
while true; do
  for p in $(pgrep -f 'electron/dist/electron .*test-index.js'); do
    pp=$(awk '{print $4}' /proc/$p/stat 2>/dev/null); [ -z "$pp" ] && continue
    if tr '\0' ' ' < /proc/$pp/cmdline 2>/dev/null | grep -q 'electron/dist/electron .*test-index.js'; then
      seen[$p]=$((${seen[$p]:-0}+1))
      if [ ${seen[$p]} = 4 ]; then echo "UNEXECED CHILD $p of $pp state=$(awk '{print $3}' /proc/$p/stat) wchan=$(cat /proc/$p/wchan) syscall=$(cat /proc/$p/syscall)"; ls -l /proc/$p/fd | grep -E 'pipe|pts|ptmx' | awk '{print $9,$11}' | tr '\n' ';' | cut -c1-600; echo; gdb -p $p -batch -ex bt 2>/dev/null | grep '^#' | head -25; ps -o pid,ppid,stat,args --ppid $pp | cut -c1-140; fi
    fi
  done; sleep 0.7
done
