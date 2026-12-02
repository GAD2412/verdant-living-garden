# VERDANT — The Living Garden

[![make.fun bounty](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/GAD2412/verdant-living-garden/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/GAD2412/verdant-living-garden/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)

*Grow more than plants. Grow an ecosystem.*

A 3D terraced-garden game for the [make.fun gardening bounty](https://make.fun/bounty/best-gardening-game-20261201-2200).
Water, microclimate and biodiversity decide plant health, bloom and harvest.

## Play

    node serve.ts        # then open http://localhost:8080 in desktop Chrome

Offline: no network request, three.js is vendored as a minified file.

## Test

    node --test tests/*.test.mjs
    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
