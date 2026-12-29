#!/bin/zsh
# Round 2, D-2: checks of a folder and its copy; leftover after SIGKILL (AC-07).
S=/private/tmp/claude-501/s/779546237886/scratchpad
O=$S/acc-b2/own
cd $S/copy-acc-b2
. $S/acc-b2/keys.sh
ORIG=$O/d2-orig
COPY=$O/d2-copy
cp -R $O/base $ORIG
cp -R $ORIG $COPY
ID=$(awk '{print $2}' $ORIG/.msrp-backup)
mine() { docker ps -a --filter label=msrp.backup.folder=$ID --format '{{.Names}} {{.Status}} place={{.Label "msrp.backup.place"}}'; }
chk() { BACKUP_DIR=$1 node tools/backup/bin.mjs check > $2 2>&1; echo "rc=$?" >> $2; }
show() { grep -E 'Removed|passed|NOT pass|Failed|Refused|Another|rc=' $1; }
waitc() { for i in {1..100}; do [[ -n $(mine) ]] && return; sleep 0.1; done; echo 'no container seen'; }

for pair in "ORIG COPY" "COPY ORIG"; do
  first=${(P)${pair% *}} second=${(P)${pair#* }}
  echo "=== first ${pair% *}, then ${pair#* } while it runs"
  chk $first $O/d2-first.log & p1=$!
  waitc; sleep 1.5
  chk $second $O/d2-second.log & p2=$!
  sleep 1.5; echo "containers during both:"; mine
  wait $p1 $p2
  echo "first:"; show $O/d2-first.log
  echo "second:"; show $O/d2-second.log
  echo "containers after: [$(mine)]"
done

echo "=== SIGKILL of a check of ORIG; copy checked next, then ORIG again"
BACKUP_DIR=$ORIG node tools/backup/bin.mjs check > $O/d2-kill.log 2>&1 & pk=$!
waitc; sleep 2
kill -9 $pk; wait $pk; echo "killed rc=$?"
echo "leftover:"; mine
chk $COPY $O/d2-c.log; echo "check of copy:"; show $O/d2-c.log
echo "leftover after copy check:"; mine
ln -s $ORIG $O/d2-via-link
chk $O/d2-via-link/ $O/d2-o.log; echo "check of ORIG (given through a link, trailing slash):"; show $O/d2-o.log
echo "containers after: [$(mine)]"
