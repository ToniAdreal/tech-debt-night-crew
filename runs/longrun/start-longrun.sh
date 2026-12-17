#!/bin/bash
cd ~/workspace/web3-bounty-operations/work/night-shift/repo
export TIRION_BIN=$HOME/workspace/web3-bounty-operations/work/night-shift/scratch-precheck/tirion-install/bin/tirion
export TIRION_HOME=$HOME/workspace/web3-bounty-operations/work/night-shift/scratch-precheck/tirion-install/home
exec node src/longrun.js
