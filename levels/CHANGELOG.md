# Level changes

Every change that makes a level easier for the agent is logged here (spec: at most 1 tile per obstacle,
at most 10% of obstacles in total).

## Design fixes before training (not loosening)
- 2-2: added a brick bump at column 72 so the two enemies after the spike tunnel turn back instead of
  walking into the 1-tile-high tunnel, where the level could not be cleared at all.
