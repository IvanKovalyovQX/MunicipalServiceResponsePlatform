#!/bin/zsh
# Round 2 regression: AC-09 walk, a set that is not known beside expired ones, message advice.
S=/private/tmp/claude-501/s/779546237886/scratchpad
O=$S/acc-b2/own
cd $S/copy-acc-b2
. $S/acc-b2/keys.sh
run() { BACKUP_DIR=$1 pnpm -s ${@:2} 2>&1; echo "rc=$?"; }
short() { grep -E 'Removed|removed|WARNING|passed|Failed|Refused|known|no backup|rc='; }
sets() { ls $1/sets | tr '\n' ' '; echo "| files $(ls $1/files | wc -l)"; }
S45=20261112T135815Z S40=20261117T135816Z S35=20261122T135817Z S1=20261226T135819Z

R=$O/reg
cp -R $O/pristine $R
echo note > $R/notes.txt
ln -s $O/pristine $R/elsewhere
echo "=== AC-09"
run $R backup:check --set $S45 | short
run $R backup:check --set $S40 | short
run $R backup:prune; sets $R
run $R backup:check | short
W=$O/reg-stranger
cp -R $R $W
mkdir -m 700 $W/sets/keep-me
run $R backup:prune; sets $R
ls -ld $R/notes.txt $R/elsewhere | awk '{print $1, $9}' | sed "s#$S#S#"
run $R backup:check | short
echo "=== same, with an unknown folder in sets"
run $W backup:prune; sets $W
run $W backup:check | short
run $W backup:check --set keep-me | short
run $W backup:create | tail -3
rmdir_note="(folder stays)"
ls -d $W/sets/keep-me >/dev/null && echo "keep-me still there $rmdir_note"

echo "=== renamed set moved out of sets/ (into the backup folder), as the message advises"
M=$O/reg-moved
mkdir -m 700 $M $M/sets
cp $O/base/.msrp-backup $M/
cp -R $O/base/files $M/files
cp -R $O/base/sets/20261227T135923Z $M/sets/
cp -R $O/base/sets/$S1 $M/$S1-before-update
run $M backup:prune; sets $M
cp -R $M/$S1-before-update $M/sets/$S1
run $M backup:check --set $S1 | short

echo "=== wrong inputs"
BACKUP_RETENTION_DAYS=0 run $R backup:prune | tail -2
BACKUP_KEY=$(openssl rand -base64 32) run $R backup:check | tail -3
