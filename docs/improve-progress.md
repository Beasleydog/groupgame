# Campaign Improvement Progress

| # | Level | Status | What changed | What was turned down and why |
|---|---|---|---|---|
| 1 | `baby-steps` | Done | Replaced the repeated lethal `throwGap` with `redCarpet` (throw over a flat red pad through an open doorway under a low roof, non-latched far hold), moved `lastPassenger` earlier, and added `airlock` as the finale (combines `PairDoor` with an `n - 1` holding button so even groups 2/4/6 also get a stranded-friend rescue). Added cheat tests for both in `first-steps.test.ts`. | Turned down *Alley-Oop* (a near `n - 2` button opening a far gate over a throw gap): at 4–7 players it just asks `n - 2` people to stand on a button before a throw, violating "never count heads for its own sake." Fixed *The Red Carpet*'s proposed 2-tile safe landing strip (which allowed anyone to walk across, wait 0.7s, and stroll through alone) by running the red pad flush to the gate and adding a 4.4-tile roof to block 7-player tower jumps. |
