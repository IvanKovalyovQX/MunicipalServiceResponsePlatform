#!/bin/zsh
# Round 2, D-1: renamed, linked and unfinished set folders. Works only in the scratchpad.
S=/private/tmp/claude-501/s/779546237886/scratchpad
O=$S/acc-b2/own
cd $S/copy-acc-b2
. $S/acc-b2/keys.sh
A=20261226T135819Z
B=20261227T135923Z
BASE=$O/base
mk() { # folder
  mkdir -m 700 $1 $1/sets
  cp $BASE/.msrp-backup $1/
  cp -R $BASE/files $1/files
  cp -R $BASE/sets/$B $1/sets/$B
}
run() { BACKUP_DIR=$1 pnpm -s ${@:2} 2>&1; echo "rc=$?"; }

for label in before-update copy link; do
  W=$O/d1-$label
  mk $W
  case $label in
    before-update) where=$W/sets/$A-before-update; cp -R $BASE/sets/$A $where ;;
    copy) where="$W/sets/$A copy"; cp -R $BASE/sets/$A $where ;;
    link) where=$O/away-$A; cp -R $BASE/sets/$A $where; ln -s $where $W/sets/$A ;;
  esac
  echo "=== $label: files before $(ls $W/files | wc -l)"
  run $W backup:prune
  echo "files after $(ls $W/files | wc -l); sets: $(ls $W/sets | tr '\n' '|')"
  echo "--- under the old name again (surviving files), then check"
  R=$O/d1-$label-back
  mkdir -m 700 $R $R/sets
  cp $W/.msrp-backup $R/
  cp -R $W/files $R/files
  cp -R $where $R/sets/$A
  run $R backup:check --set $A | tail -14
done

echo "=== A.partial (unfinished)"
W=$O/d1-partial
mk $W
cp -R $BASE/sets/$A $W/sets/$A.partial
run $W backup:prune
echo "files after $(ls $W/files | wc -l); sets: $(ls $W/sets | tr '\n' '|')"

echo "=== plain files in sets (.DS_Store, note)"
W=$O/d1-plain
mk $W
echo x > $W/sets/.DS_Store
echo x > $W/sets/note.txt
run $W backup:prune
echo "files after $(ls $W/files | wc -l); sets: $(ls -A $W/sets | tr '\n' '|')"
