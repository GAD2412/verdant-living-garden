# VERDANT — The Living Garden

[![make.fun bounty](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/GAD2412/verdant-living-garden/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/GAD2412/verdant-living-garden/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)

*Grow more than plants. Grow an ecosystem.*

A 3D terraced-garden game for the [make.fun gardening bounty](https://make.fun/bounty/best-gardening-game-20261201-2200).
Water, microclimate and biodiversity decide plant health, bloom and harvest.

## What you do

- Guide water downhill: a reservoir feeds a connected terrace network through six gates. Press **G** for the irrigation view (flow arrows, beds coloured by their crop's ideal moisture, a soil section of the selected crop) and hover a gate to see the reservoir draw and tomorrow's soil before you change it.
- Living soil: every bed has a surface layer and a deeper layer; shallow-rooted crops need surface water, deep-rooted ones drink from the deep layer.
- Season strip, order board, crop card and one daily recommendation stay on screen; the night report and the Garden Diary (**Y**) show what your care did.
- Grow through four seasons of twelve days to the Grand Bloom Festival, then keep gardening.

## Play

    node serve.ts        # then open http://localhost:8080 in desktop Chrome

Offline: no network request, three.js is vendored as a minified file.

## Test

    node --test tests/*.test.mjs
    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
