# Current time

Gives an agent one tool, `current_time`: the current date and time, in the computer's
timezone or in one the agent names (`Europe/Madrid`, `America/Argentina/Buenos_Aires`).

It reads the computer's clock and nothing else, so its tool is declared `neutral`.

## Using it

1. Install it from **Add-ons** in HydraOps. It is installed switched off.
2. Restart HydraOps, then switch it on in its card.
3. Add `- current_time` to the tools of the agents that should have it.

It is also the smallest complete add-on in the catalog: an `addon.json` and an `index.ts`.
Read both before writing your own.
