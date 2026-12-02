# First Pick: notes for Claude

Static scouting site for FRSim Rebuilt, published by GitHub Actions to https://firstpicks.github.io/. Driver OVR follows
the owner's spec: active (scoring) / inactive (defense + feeding) 50/50 in 1v1 (60/40 since model 33) and 60/40 in team modes, defense is points
prevented (blocks don't count), each driver's last 75 games in 1v1 and last 150 in team modes (model 23; the spec said 50 / 70), opponent and teammate
strength, robot choice, ranked 70% / tournaments 30% (off in models 26-36, back since model 37), win strength 25% of 2v2 and 3v3 (model 38). Since model 22 older ranked games count less (the owner's call,
reversing model 13's equal weighting): a game's weight halves every 21 days from now (`RANKED_HALF_LIFE`), and the FRSim rating is not part of OVR anywhere (no stand-in, no pull toward it). Only drivers with 100+ ranked games in
total (all modes and seasons) are ranked. Seasons are not shown apart: the site has one ranking. Since model 11 the
scoring itself runs over every season's games (the last 50 / 70 can come from any season), and drivers from earlier
seasons who are not on a top board now are scored too (`carriedDrivers`, `build/pipeline/earlier.js`).
`build/seasons.js` only adds up records across seasons. Model 12 set the free settings to agree with top drivers' own
ranking of the best drivers, as long as game predictions got no worse. Model 13: a part from few games sits near 75
(`PART_PULL` games), missing feeding leaves inactive to defense (feeding gains weight with passing data, `FEED_PULL`),
results scale 45 (`RESULT_SCALE`, 35 since model 24). Model 14 (same check, tuned in a lab over every free setting): Ranked OVR counts the
three modes the same, and a mode with no score counts halfway between 75 and the driver's own average in their other
modes (`MISSING_KEEP`). The other free settings sit on a plateau: changing them moves agreement with the list by under
2 points, which is noise. Model 15: the scoring and defense fit is solved fully (BiCGSTAB in `scoringModel`) and its
pull toward average is light (`SCORING_PRIOR` 1/1), so a driver doesn't take a regular teammate's defense or scoring; a
test replaying real lineups with known values cut that from 29% to 17% in 2v2 and 53% to 38% in 3v3. Team defense has no
per-driver data, so always-together drivers still share it. Model 16: per-driver points for Nov 17-27 (Season 1) are saved in
`build/feed-earlier` (read by `rescore.js` and the collector), so own points are known in about 94% of in-window team games
(was 25% / 12%). A separate teammate-support value (feeding seen as teammates' points) was tried and left out: it didn't
beat defense alone against the list or in the backtest. Inactive stays one score: defense, with feeding gaining weight
as passing data builds up. Model 17 (the owner's call): tournament OVR came only from each driver's latest tournament; model 19
loosened that with the owner's leave: every tournament counts and its weight halves every 7 days (`TOURNAMENT_HALF_LIFE`),
counted back from the latest tournament, not today (`clock` in `event-ovr.js`). Ranked games halve every 21 days
since model 22. Across seasons the latest season's tournament OVR is used, not a blend (`build/seasons.js`). The overall board's Scoring OVR (`scoringOverall`) mixes each
mode's active part the same way. Model 18 (tuned to the owner's list, predictions held): the ranked fit's pull toward average is
`SCORING_PRIOR` 4/2 (offense/defense; a little more teammate sharing of defense in exchange for steadier values),
tournaments keep the light 1/1 (`TOURNAMENT_PRIOR`), and a tournament OVR from few games counts less: its 30% is scaled by
games / (games + `TOURNAMENT_PULL` 15) and the rest goes to ranked (`tournamentShare`). History rows carry tournament games
at index 9 for that. Loosening other rules gained nothing (model 19 lab): ranked windows 40-100, active/inactive shares
40-70%, a ranked half-life of 7-30 days and a 60/40 or 80/20 ranked/tournament split all stayed within noise or did worse. Model 20 (logic fixes): a tournament OVR's share of Overall uses `ovrWeight` (games weighted by the same
7-day halving), not the raw game count, so old tournament evidence gives its weight back to ranked; `TOURNAMENT_PULL` is 8
to match. Seasons' tournament OVRs are joined by `tournamentBlend` (weighted by `ovrWeight`, aged from each season's
`ovrAt` to the newest tournament), not replaced by the latest season's. History rows: index 12 is `ovrWeight`, 13 `ovrAt`. Model 21 (the owner's ask): 2v2 and 3v3 mix in win strength, who wins adjusted for
opponents and teammates (`winStrength`: one Bradley-Terry strength per driver, team = average, prior `WIN_PRIOR` 1, fit
over the games in the drivers' windows, put on the OVR scale over the mode's rated drivers). It is `WIN_WEIGHT` 25% of the
mode OVR; the actions and result adjustment keep the rest. 1v1 doesn't use it. Exposed as `m2_winOvr` / `m3_winOvr`. Model 22 (the owner's call, "punish data from a
while ago"): ranked games halve every 21 days (scoring and defense fit, feeding, result adjustment, win strength). The
few-game pull toward 75 still counts games one each; counting them by age gained nothing. 14 and 30 days cost about the
same in the backtest; 7 days did worse. Model 23 (the owner: "optimize the number of games counted too, play around with
everything"): a lab sweep of windows x half-life (150 runs), then every other free setting. Windows are now 75 in 1v1 and
150 in 2v2/3v3 (`RANKED_WINDOW`, was the spec's 50 / 70), `MISSING_KEEP` 0.3, `WIN_WEIGHT` 15%, half-life kept at 21
days. Backtest 3315 -> 3335 games right; built list agreement 79.8% -> 79.3% (top 27 / 15 unchanged). Everything else
(result scale and pull, part pull, scoring prior, active/inactive shares, mode weights, tournament half-life, prior,
pull and the 70/30 split) sat on a plateau or did worse. Model 24 (the owner: "strengthen the teammate + opponent level adjustment"): the
expected result of each ranked game is sharpened (`EXPECT_SHARP` 2: odds squared), so upsets earn much more and expected
wins little, with `RESULT_SCALE` 35 (was 45) so predictions hold. Backtest 3335 -> 3337; lab list agreement within noise.
Sharpening alone (1.5-3) or more win strength (35%) cost 17-44 games in the backtest. Tournaments are not sharpened. Model 25 (the owner: Chromey1714
"stops much more than just 5 points" in 3v3): team defense has no per-driver data, so a driver always paired with strong
teammates got a small share of their side's stops. In 2v2 and 3v3 each driver's defense now starts from `XDEF_RHO` 0.5 of
their defense in their other modes (fit plainly first, weighted by games), worth `XDEF_PULL` 40 games, and team games move
it from there; 1v1 has no starting point. `SCORING_PRIOR` is 2/1 (was 4/2). Next-day holdout (10 days, 2832 games) error
0.5860 -> 0.5811, team modes 0.5339 -> 0.5128; backtest 3337 -> 3349; built list agreement 79.2% -> 80.9%. Splitting a side's
defense by who made the blocks was tried on top and gained nothing, so blocks still don't count. Model 26 (the owner: "cut
tournament"): tournaments no longer count toward Overall (`rankedWeight` 1, so `tournamentShare` is 0); Tournament OVR is
still rated and shown on its own, and a driver with tournaments only keeps it. Built list agreement 80.9% -> 80.5% (top 15:
11 -> 12); ranked scoring is unchanged, so the backtest stays 3349. Setting `rankedWeight` back to 0.70 restores the split. Model 27 (the owner: "why would u place someone who
has only won against weak opponents up this high"): drivers with 6-20 1v1 games (ben2783, Evan_341, Sumone) were in the
1v1 top 10. Two causes: one freak game (an opponent scoring 128 against a usual 572 gave ben2783 a 1v1 defense of 155 from
6 games) and a result adjustment that reached half size after 8 games (a 14-6 two-day run gave +5.9). The ranked fit now
runs twice: after the first pass each side's points are pulled to within `CLIP` 2 spreads of the prediction (`clippedModel`;
tournaments don't use it), and `RESULT_PULL` is 40. Holdout error 0.5811 -> 0.5752, backtest 3349 -> 3358, built list
agreement 80.5% -> 79.1% (dani drops). Tried and worse: a stronger `PART_PULL` (15/25) squeezes everyone and hurt
predictions; `CLIP` alone left the result-driven drivers in place. Mode boards (the owner's call): a driver needs `MODE_MIN_GAMES`
20 games in that mode (`resultGames`, the games the mode OVR is built from) for a mode rank (`rankPositions`); display only,
so no VERSION bump. Ranked OVR still counts every mode. The overall board (the owner's call) also needs `OVERALL_MIN_GAMES`
75 scored games (`scoredGames`, the three modes' `resultGames` added): the 100-game rule counts every FRSim game, but OVR
is built only from window games, so drivers like RyanD (219 games, 44 scored) were ranked on thin evidence. Display only. Model 28 (the owner: Mathew1899 has 266 games
but 68 scored): the archive only had games seen on top drivers' profiles, about half the ranked games before Dec 1. The feed
cache now keeps every complete unmarked match (`keepMatch`), and `likelyRanked` counts one unless the same lineup played again
within `REMATCH_MINUTES` 8 (a private room); on Dec 1, where FRSim marks them, that kept 99% of ranked matches (with archive
games) and let in 60 of 309 rooms. Games 39,673 -> 76,741. Same-game holdout (10 days): right 4324 -> 4528 of 6709 (archive
tests 2073 -> 2160 of 3085, error 0.5826 -> 0.5693); built list agreement 77.7% -> 76.5% (top 27 19 -> 20). The feed has no
games before Nov 17. main's collector doesn't read the feed at all, so the live archive keeps missing these until promotion. Model 29 (the owner: why are fzun and mry so high;
an inactivity penalty was proposed but no board driver had gone more than 8 days without a game, so it would change nothing): thin
evidence counts less. A mode keeps games / (games + `MODE_PULL` 10) of its distance from the missing-mode value in Ranked and
Scoring OVR (fzun's 9-game 3v3 counted a full third: overall #25 -> #33). Players with few games are taken as weak defenders:
the ranked fit's pull aims at `LOW_TARGET` defense -0.2 x the average points, fading as 10 / (games + `LOW_GAMES` 10), since
players with 1-3 games score far under average (1v1: 446 vs 624 for 100+) yet were fit near average on defense. A target
the same for everyone only shifts all values and does nothing. The offense side made predictions worse (1v1 error
0.6063 -> 0.6087) and is off. Holdout (10 days) error 0.5902 -> 0.5901, team modes right 74.9% -> 75.1%; backtest on the 28
rated archive games after 22:20: 21 right for both; built list agreement 76.5% -> 76.3% (top 27 / 15 unchanged). mry (1v1 #8)
stays: 56-19 in their last 75 1v1 games. Model 30 (the owner: David "should be lower" overall; earlier, inactivity should cost
since everyone improves): a mode OVR loses `AGE_PENALTY` 0.5 per day of its games' average age (`gamesAt` to now), up to
`AGE_CAP` 30 days (`ageAdjustment`, shown as `m*_ageAdjustment`, the Age column). The field keeps improving, and an
opponent is rated at their current level, so beating them a week ago over-credits you. David's team games ran Nov 17-30
while BossCamp's 150 were Nov 27-Dec 1. Holdout (10 days, 7065 games): error 0.5901 -> 0.5864, right 4779 -> 4825 (0.3 a
day: 0.5868, 0.75: 0.5877, 1.0: 0.5908); backtest on the 28 rated archive games after 22:20: 21 right for both; built list
agreement 76.3% -> 77.0% (top 27 20 -> 21). Overall: BossCamp #1, David #2. Everyone's OVR is about 2-4 lower (median age
7.6 days). Model 31 (logic fix): model 30 pulled every mode 3-4 under 75, but a missing mode (`MISSING_KEEP`) and the
`MODE_PULL` on a few-game mode still aimed near 75, so skipping a mode or playing few games in it helped. The age now
counts from each mode's typical age (`ageCenter`: median over drivers with `MODE_MIN_GAMES`), so games newer than usual earn
the same 0.5 a day; mode means are back near 75 and gaps inside a mode are unchanged (holdout identical). Backtest 21 right
of 26 decided (2 exact ties); built list agreement 77.0% -> 75.7% (top 27 21, top 15 11 -> 10): dani, Aszura, yippe_,
dowookie lose the edge. Lab (10 days, model 30 base 0.5865): `RESULT_SCALE` 15 -> 0.5839 and 0 -> 0.5841 (the result
adjustment barely helps predictions) but both put David #1; `SCORING_PRIOR` defense 3 -> 0.5882 (list 77.7%); 25 -> 0.5848 and 20 -> 0.5842 also put David #1 (BossCamp leads by 0.2). Not
shipped. Chromey's 1v1 defense (116) is real: opponents score 169 under their usual against them, next best 96;
1v1 defense split-half reliability 0.84 (scoring 0.96). Model 32 (audit): each Mode OVR moves `BORROW` of the way toward the driver's Ranked OVR (1v1 0.4, 2v2/3v3 0.6; since model 35 toward `playedLevel`), since a driver's other modes predict a mode better than its own window alone, most of all in team modes. Ranked OVR is built from each mode's own value (`m*_ownSkill`, read by `acrossModes`), so Overall and the overall board don't move; the change is `m*_borrowAdjustment` (Other modes column). Holdout (10 days) error 0.5865 -> 0.5806 (1v1 0.6027 -> 0.5977, team 0.4900 -> 0.4783; team right 75.4% -> 76.7%); backtest on the 97 fully rated archive games after 22:20: 75 -> 77 right (loss 0.5035 -> 0.5008); built list agreement 75.7% unchanged. The page predictor's fallback for a driver with no Mode OVR is 75 (was 50, from the old 0-100 scale). Predictor (the owner: OVR should count more, rating 10%): `FS.predictP` is Mode OVR 90% and FRSim rating 10%, the OVR gap over `FS.OVR_LOGIT` (5.25 in 1v1, 3.5 in team modes, fitted on the holdout); head-to-head strength is out. On the 90 archive games after 22:20 that have ratings: 72 right vs 62 for the old 45/35/20 blend (strength alone 61). The why-box breaks the gap down by mode (`modeCounts`). Model 33 (the owner: "change what u see fit" on 1v1 defense): 1v1 active/inactive is 60/40 like the team modes. Holdout 1v1 error 0.5977 -> 0.5941 (70/30 0.6025, 80/20 0.6172); backtest 77/97 both (loss 0.5008 -> 0.5140 on the small sample); built list agreement 75.7% -> 75.8% (top 15 10 -> 11). 1v1 board: David #1; Chromey1714's defense counts less. Model 34 (the owner: Chromey "shouldn't be that low", high defense decides matches): at 60/40 Chromey1714 (1v1 Inactive 116, next 96.5) won 137 of 201 holdout games against 122 expected, while drivers with Inactive 90+ as a group were calibrated and drivers under 65 lost more than expected (so low defense isn't softer). In 1v1 the part of Inactive above 95 counts double (`ELITE_DEF`, `eliteInactive`): Chromey expected 135, the 90+ group 548 vs 543 won, 1v1 error unchanged (0.5941); 90 x0.3 cut error to 0.5937 but left Chromey +8.6. The same in all modes (90 x0.5) put David #1 overall, so team modes stay 0. Backtest 77/97 both (loss 0.5140 -> 0.5116); built list agreement 75.8% -> 76.0%. 1v1: Chromey #1 (92.2); overall BossCamp, David, Chromey. Model 35 (audit): `BORROW` leans each mode toward `playedLevel` (the driver's own OVRs in the modes they play: this mode in full, others by games / (games + `MODE_PULL`)), not Ranked OVR, which holds a missing mode near 75; a 2v2-only driver (4414) lost 2.3 on the 2v2 board for skipping 1v1 and 3v3, beemi 2.2. The few-game defense pull (`LOW_TARGET`) now fades by games, not rows (a split team side gave a defender one row per opposing driver). Holdout (10 days) error 0.5774 -> 0.5775, team right 76.7% -> 76.9%; backtest 77 -> 78 of 97 (loss 0.5116 -> 0.5155); built list agreement 76.0% -> 77.2% (top 27 / 15 unchanged). Overall moves at most 0.7. Tried and not shipped: fitting win strength only from each driver's own window (predictions identical, list 77.2% -> 75.8%, top 3 reshuffled). Model 36 (audit, data fixes): the 3720 games in `last-full.json` (main's collector) had no score, so the points fit skipped them; the score now comes from the archive (`fillScore`, lined up by side) or the feed (`attachFeedStats`). Their names were also never mapped to current names in `rescore.js` (`renamed`), so a renamed driver (Connor123423 -> Connor1, Pongo -> DonBongo, and others) was split in two and feed points didn't line up (GucciMane had no points in 1v1 or 2v2). Holdout (10 days) error 0.5775 -> 0.5773, team right 76.9% -> 77.0%; backtest 78 -> 75 of 97 (loss 0.5155 -> 0.5104); built list agreement 77.2% -> 76.0%. Kept as a correctness fix. Page: OVR history reads tournament weight from index 12 of a saved day (9 is 1v1 games there; 9 in the all-seasons rows). History (seasons.js) keeps the pipeline's Ranked OVR (row[0])
for model 11+ rows: recomputing it skipped `MODE_PULL` and put 265 of 281 drivers off their board Overall. Model 37 (the owner's
calls): tournaments are back at 30% of Overall (`rankedWeight` 0.70, scaled by `tournamentShare` as before); win strength is
off (`WIN_WEIGHT` 0 in every mode, the code stays) and so is the sharpened expected result (`EXPECT_SHARP` 1); feeding is off
for now (`inactiveSplit` gives stops 1, feeds 0), since it didn't change predictions. Holdout (10 days) error 0.5705 -> 0.5691,
right 69.1% -> 69.0% (team 0.4662 -> 0.4654, 77.9% -> 77.3%); with feeding left on 0.5696 / 68.9%. Overall-board list
agreement 79.3% -> 80.3% (top 27 22 -> 21). Feeding does move the Ranked OVR board: ranked-only list agreement 75.6% with it off,
79.2% on, mostly Chromey1714 (#7 -> #2 on Ranked OVR). Backtest (17 games after the 15:12 cut): 15 right for both. Saved OVR
history: the page reads only rows at the current `VERSION`, so every bump blanked the profile trend line and the weekly movers.
`rescore.js --history` (run by `history.ps1` after it writes) re-scores the last 10 days that are missing or at an old
`VERSION`, each with only the games before that day's end. Model 38 (the owner: "david should not be #1"): win strength is back
in 2v2 and 3v3 at 25% (`WIN_WEIGHT`; the owner chose more than models 23-36's 15%). In model 37 David's ranked lead (90.7
vs 90.4, 90.3, 90.0) came from team-mode points and defense, and his one tournament win (89.3) made him a clear #1; BossCamp
and EinSteiner3 win more often against the same lineups. Holdout (10 days) error 0.5691 -> 0.5696, team right 77.3% -> 77.2%
(15%: 0.5693 / 78.0%, 20%: 0.5694 / 77.6%, 35%: 0.5703 / 76.6%); backtest (32 archive games after the 15:12 cut, all 1v1) 27
right for both, loss 0.3557 -> 0.3650; ranked-board list agreement 75.6% for both, places off 9.7 -> 8.9 (top 27 22). Overall:
BossCamp 92.0, EinSteiner3 91.4, David 91.1. Tried on model 37 and not shipped (David stayed #1 overall in each): sharpening 2,
feeding on, `AGE_PENALTY` 0.75, team active/inactive 70/30, `RESULT_SCALE` 55, a per-day level prior. Mode cards show each
part's share of the mode OVR (45 / 30 / 25 in team modes), as the How page does. Model 39 (the David + Tommy council, on top of
model 38's owner calls, on branch `merged-model-39`): both models were run on one bench (lab/bench on this PC: the same 90,167
games, names, renames and leaver rule; next-day holdout over Nov 22 - Dec 1, 52,464 games; backtest; split-half list check;
the bench copies matched ovr.js model 36 and the lab page exactly). The biggest finding: a driver the model hadn't rated (under
5 games in a mode) counted as 75, the average board driver, and thin parts were pulled toward it, though most players are far
weaker. Now every driver in the games is rated (`rankedModes` rates everyone, `players` only says whose values are written),
from 1 game (`RATE_MIN_GAMES`), so the 75 scale is set by all rated drivers, and the site's predictor counts a driver with no
Mode OVR as `UNRATED` 72. Tommy's capped opponent and teammate bonus replaces the result adjustment in ranked play
(`OPP_BONUS` 10, `OPP_SPREAD` 8, `OPP_PULL` 10, lopsided games count less; tournaments keep `RESULT_SCALE`), and a game where
one side scored under `DEAD_POINTS` 100 a driver counts for the result only. Re-tuned together: `RANKED_WINDOW` 100 / 200,
`BORROW` 0.5 / 0.7, `PART_PULL` 3. Win strength's scale comes from drivers with `MODE_MIN_GAMES` games in the fit: with
everyone rated, one-off drivers sit near 0 and squeezed it (Jest_controller #1, list 72%). Bench numbers (model 38 -> 39):
holdout error 0.6176 -> 0.5405, right 66.2% -> 72.2% (2v2+3v3 0.5792 -> 0.5043; games with a top-30 driver 0.4483 -> 0.4101;
games between board drivers 0.5922 -> 0.5815), better on all 10 days; backtest (1,015 archive games after last-full's 22:20
Dec 1) 781 -> 802.5 right, loss 0.5109 -> 0.4422; list agreement 82.3% -> 79.0% (places off 6.3 -> 8.8). Win strength at 0
would predict a little better (0.5393, list 80.0%); 25% is kept as the owner's call. Tried and not kept: Season 2 only
(+0.028), Tommy's inactivity ramp, win-rate, top-30 and track-record bonuses, blocks, defense weighted by opponent
strength, Tommy's 99 scale, his mode mix, tournaments as games, 1v1 50/50, the FRSim rating (+10 made it worse). The tests were
run in a browser on this PC (no Node here): 54 pass, and the feed-cache test needs Node. The saved data still holds model 38's
numbers until `rescore.js` runs.

## Branches
- `main` is the live site. A bot commits "Data update" about every 30 minutes. Only workflow and collector-infrastructure
  changes go on main directly, and only when the user asks.
- `preview` is where all site and scoring work happens. It is published at `/preview/` with a banner.
- Before promoting, or after main gets code changes: `powershell -ExecutionPolicy Bypass -File .\build\preview-sync.ps1`
  (`-NoPush` stops before pushing). Going live is the Actions workflow "Promote preview to live" (type PROMOTE), only on
  the user's say-so.

## Layout
- Edit sources only: `build/page.html` (markup, CSS and app script), `build/seasons.js`, `build/pipeline/*.js`
  (collector and scoring; `ovr.js` is the driver OVR model), `build/cloud/*.mjs` (runs on GitHub), `build/*.ps1`.
- Generated, never hand-edit: `index.html`, `css/`, `js/`, `data/`, `seasons/`, `pipeline/`. Rebuild with `build.ps1`.
- Saved data: `build/data/*.json` (current season), `build/seasons/<n>/` (season copies; ended seasons are frozen apart
  from `finalize-season.ps1`), `build/pipeline/last-full.json` (last full collection plus block-count cache).
- `build/feed-earlier/` is the same feed for earlier seasons' days (Nov 17-27), filled once by `build/cloud/feed-earlier.mjs`.
  Generated, never hand-edit; the collector only reads it.
- `build/feed/` caches FRSim's official match feed for the current season (ranked matches with each driver's points, blocks,
  robot and passing); `state.json` holds each day's cursor. Written by the collector, generated: never hand-edit.
- `build/archive/ranked/*.json` is the permanent game archive, written only by the live collector. Never rewrite or delete it.

## Commands (PowerShell)
- Model tests: `node --test build/pipeline/ovr.test.js`
- Build the site: `powershell -ExecutionPolicy Bypass -File .\build\build.ps1`
- Preview locally: `powershell -ExecutionPolicy Bypass -File .\build\serve.ps1 -Port 8093` (launch config "firstpick")
- Re-score saved data after a scoring change, without collecting:
  `node build/pipeline/rescore.js <out.json>` then `powershell -ExecutionPolicy Bypass -File .\build\update.ps1 -From <out.json> -NoDeploy`
- Full collection (no browser; needs `FRSIM_API_KEY`, which on this PC is a user environment variable):
  `node build/cloud/collect.mjs full <out.json>`. Set `FP_SKIP_ARCHIVE=1` unless it is the live update.

## Rules
- Merge conflicts in generated data: keep the branch's own copy of `build/data`, the current season folder and
  `build/pipeline/last-*.json`, then rebuild. Never hand-merge those JSON files.
- Workflows (`.github/workflows`) change on main only. Promotion never copies them, and the Actions token can't push them.
- Bump `VERSION` in `ovr.js` whenever the model's output changes; history, predictions and season blending key off it.
- Check scoring changes two ways: the unit tests, and a backtest (score with games up to `last-full.json`'s
  `generatedAt`, then check winners of the archive games played after it). Report both numbers.
- FRSim data: public endpoints only. The official API is api.frsim.com (120 requests/minute, 20,000/day; the key lives in
  the GitHub secret `FRSIM_API_KEY2` and, on this PC, the user environment variable `FRSIM_API_KEY`; never in a file). Don't copy every player's profile; FRSim forbids it.
- Commit after each working step with a message that says why. Run the tests and build before committing.
- Site text: plain, short sentences.
