#!/bin/sh
# usage: r.sh < script.js
curl -s --max-time 110 --data-binary @- http://127.0.0.1:47819/
echo
