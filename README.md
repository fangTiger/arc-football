<div align="center">

# Night City · built on Arc

**Live USDC transfers on Arc, played out as a 3D night city with a football stadium at its heart.**

*Every pass, steal and shot on the pitch is a real USDC transfer on Arc mainnet.*

[![Live on Arc Mainnet](https://img.shields.io/badge/Arc-Mainnet%20·%205042-5ee7ff?style=for-the-badge)](https://nightcity.captain-dock.xyz)
[![USDC](https://img.shields.io/badge/Data-real%20USDC%20transfers-2775ca?style=for-the-badge)](https://nightcity.captain-dock.xyz)
[![three.js](https://img.shields.io/badge/three.js-0.180-000000?style=for-the-badge&logo=threedotjs)](#tech-stack)
[![Vercel](https://img.shields.io/badge/Deployed-Vercel-000000?style=for-the-badge&logo=vercel)](https://nightcity.captain-dock.xyz)

### [▶ Watch it live: nightcity.captain-dock.xyz](https://nightcity.captain-dock.xyz)

**English** · [中文](README.zh-CN.md)

<img src="docs/screenshots/01-match.jpg" alt="The live pitch at Central Stadium" width="100%" />

</div>

---

## What it is

Arc produces a block about every half second, and USDC moves in almost every one of them. Night City reads those transfers from the public RPC every 6 seconds and turns them into activity across the city.

- The **city guide** appears on your first visit to the overview. Open it again with **?** on the brand card.
- Choose **Roam** on desktop. Drive with **W/A/S/D**, boost with **Shift**, fly with **Space**, roll with **R**, and honk with **H**. Press **N** to jump to the next stop or **G** to toggle **Chase the Light** and follow transaction beacons.
- Press **T** to open the **Time Machine** and replay up to the last hour of activity.
- **Mood weather** follows on-chain activity. Click the weather badge on the brand card to toggle effects.

In the stadium, transfers become plays in a continuous football match:

- **On the pitch:** the 6 largest transfers of each round become passes, steals, shots, throw-ins and balls out of play.
- **In the stands:** every other transfer lights up a seat. Click a light to see that transfer.
- **LED ring:** live transfers scroll around the stadium, and the whole ring flashes the scoring team's color on a goal.
- **Detail card:** the full 6-decimal amount, block, From/To, the network fee paid in USDC, and *why* this transfer became this play.

The football is just the stage. The transfers are the story.

> **Personal experiment, not an official Arc or Circle product.** It only reads public chain data. No wallet connection, no signing, no transactions, no betting. API keys live in server-side environment variables only. Arc is a trademark of Circle Internet Group, Inc. and/or its affiliates.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/02-detail-card.jpg" alt="Detail card for an on-pitch transfer" /></td>
<td width="50%"><img src="docs/screenshots/03-pass-network.jpg" alt="Address lookup: pass network graph" /></td>
</tr>
<tr>
<td align="center"><sub>Detail card: a 597.07 USDC pass, with block, addresses, fee and the rule behind it</sub></td>
<td align="center"><sub>Address lookup: 20,017 transfers and 529 counterparties as a pass network</sub></td>
</tr>
</table>

*All screenshots are from the live site on Arc mainnet (Nov 25, 2026). No transfers were injected.*

## The rules

| Onchain | On the pitch |
|---|---|
| Last hex digit of the address is odd / even | Teal / Orange |
| Address digits 2–7 from the end, mod 11 | Position in a 4-3-3 (0 is the goalkeeper) |
| Transfer between two addresses on the same team | Pass |
| Transfer to an address on the other team | Steal |
| Amount beats the highest of the last 40 on-pitch transfers (after at least 12) | Shot: tx hash ending in 0–4 scores, otherwise saved |
| Mint (from the zero address) | Throw-in |
| Burn (to the zero address) | Out of play |

A match lasts 5 real minutes for 90 match minutes, and the next one kicks off 6 seconds after full time. Team strength depends entirely on who is transferring at the moment, so a match can be one-sided. That's what the chain is doing.

## Look up any address

Press **/** or the magnifier, paste any Arc address, or open `?addr=0x…`.

<img src="docs/screenshots/04-pitch-layout.jpg" alt="Pass network in pitch layout" width="100%" />

- You see instantly which team and position the address plays.
- Its full USDC history loads page by page through an indexer, falling back to the public RPC, and the graph draws as data arrives.
- **Pass network:** counterparties colored by team, solid lines for passes and dashed lines for steals, line width by amount. Switch between a force-directed graph and the 4-3-3 pitch layout shown above.
- **Timeline:** scrub or play back how the relationships grew, block by block. `?addr=0x…&at=<block>` shares a moment.
- **Ledger:** sort, filter, open any transfer, and export CSV.

Relationships only reflect USDC transfers. They say nothing about identity.

## More

- **Full-time report:** a 1200×675 card with the score, stats, goals, most active address and pass network, ready to download or share.
- **TV mode:** press **T** or add `?tv` for a clean full-screen view for recording.
- **Sound:** crowd, kicks, goals and whistles are synthesized live with WebAudio. Background music is public-domain stadium classics (see the Chinese README for sources).
- **Languages:** English by default, `?lang=zh` for Chinese, switchable without reloading.
- **Testnet:** add `?net=testnet` to watch Arc testnet instead.

## Data

- Match data: `Transfer` events from the USDC ERC-20 interface `0x3600…0000` (6 decimals) via `https://rpc.mainnet.arc.io`. Two small requests every 6 seconds; requests never overlap and time out after 8 seconds.
- Address lookup also reads the system emitter `0xffff…fffe` (18 decimals), which covers native USDC transfers as well as ERC-20 ones.
- The network fee on a detail card is `gasUsed × effectiveGasPrice` from the receipt, fetched only when you open the card.

## Run locally

Requires Node.js 20.19+.

```bash
npm install
npm run dev        # http://127.0.0.1:8941
npm test           # unit tests: rules, log parsing, formatting
npm run e2e        # build, then drive mainnet/testnet, goal flow and mobile layout in headless Chrome
npm run build      # static frontend in dist/, serverless function in api/transfers.js
```

The address lookup can use an Alchemy index. Put `ALCHEMY_API_KEY` in `.env.local` (never with a `VITE_` prefix, and never commit it). Without it, lookups fall back to the public RPC. On Vercel, set the same variable in the project's server-side environment.

When deploying on a different domain, set `VITE_SITE_URL` to the public origin (for example, `https://night-city.example`) in the build environment and rebuild. Its default is `https://nightcity.captain-dock.xyz`. The homepage's Open Graph and Twitter tags use this origin for `/og-image.jpg`. To refresh the image, build, run `perl -e 'alarm shift; exec @ARGV' 300 node --max-old-space-size=4096 tools/og-image.mjs` with Playwright Chromium installed, then rebuild to copy the new image into `dist/`. You can point the script at a running preview with `OG_IMAGE_BASE_URL`.

## Tech stack

- **Rendering:** three.js 0.180 with a half-float render target, 4× MSAA, bloom, ACES tone mapping and a procedural environment map. 22 instanced, jointed players in about 80 draw calls; quality drops automatically below 40 fps.
- Roam loads a car model and road textures on demand. See the [asset credits](CREDITS.md).
- **Graph:** d3-force for the pass network.
- **Chain:** plain JSON-RPC with timeouts; parsing and match rules are pure functions with unit tests.
- **Backend:** one Vercel function (`api/transfers.js`) that proxies read-only index queries with daily quotas.
- **Build:** Vite.

```
src/
  chain/     RPC, log parsing, polling, receipts
  match/     rules (pure mapping) and the match engine
  render/    stadium, players, ball, crowd lights, camera, effects
  graph/     address lookup and pass network
  ui/        HUD, detail card, report
  audio/     WebAudio sound and music
api/         serverless index proxy
tests/       unit tests and e2e
openspec/    specs and change history
```

