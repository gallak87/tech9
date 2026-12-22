# Campaign · The Tenth Seat

## Current build

Test a new factory Kestrel, earn your own ship and qualify for the tenth seat on the grid. The route to the Apex trophy takes **18 races** if you win on your first attempt, or **20** if you race all three invitations. [Campaign](../src/progression/saga.js) is the only way to earn ships in the full game.

### Opening series

| Race              | Objective                                | Reward                                             |
| ----------------- | ---------------------------------------- | -------------------------------------------------- |
| Asterion Orbital  | Finish the one-lap Kestrel systems check | Shrike, reserve entry, Quick Race, Cups and Editor |
| Costa Aurea       | Finish                                   | Top speed I                                        |
| Vesper Forest     | Finish                                   | Reserve Injector                                   |
| Jackpot Boulevard | Top seven                                | Slipstream Drive                                   |
| Nacre Tempest     | Finish                                   | Deflector                                          |
| Glasswake Comet   | Top five                                 | Independent license **#10** and Acceleration I     |
| Cindercoil        | Top five in the factory Bastion          | Bastion and World Tour                             |

The factory Bastion carries Deflector and Jump Drive. Use Jump Drive to clear the lava spills at Cindercoil.

After Cindercoil, choose **Replay opening series** on World Tour. Races 2–6 use the ship selected in the Garage. Asterion Orbital and Cindercoil always provide the factory Kestrel and Bastion respectively. You can improve your medals without losing World Tour progress.

### Invitations in Campaign

Preview any invitation, accept it and race with your own ship. You can switch between invitations, resume a series later and replay races for medals. Finish both races in any position to qualify.

- **Flight** — Shatterline → Alpine Rush
- **Precision** — Zephyr Basilica → Momiji Pass
- **Pursuit** — Neon Narrows → Tornado Alley

Your first completed invitation awards Handling I if still locked. Complete **any two** to open both factory contracts. The third remains available.

### Factory contracts

Choose **Factory Contracts** on World Tour. It opens the paused contract or the first unsigned one. Select Needle or Kestrel at the bottom of the screen to switch races or replay a signed contract.

Finish in the top five at **Nightweir** to keep Needle and at **Saffron Leviathan** to keep Kestrel. Each factory supplies the ship and equipment for its race. Your Garage loadouts stay intact. Sign both contracts in either order to open **Apex Cup** on the World Tour screen.

### Championships and rewards

The **Cups** tab sits between Quick Race and Garage. It offers six regular [cups](../src/race/cup.js) after the exhibition. **Apex is the only cup required for the campaign.** You can win it directly in Cups and receive campaign credit as soon as you sign both contracts.

Choosing **Apex Cup** on World Tour opens Cups with Apex selected. Both routes share the same ship, difficulty, results, standings and trophy. **← World Tour** returns to the Apex card. If another cup is underway, finish it or confirm abandonment before starting Apex. Switching tabs preserves the saved run.

| Cup         | Race order                                                                | First win                                       |
| ----------- | ------------------------------------------------------------------------- | ----------------------------------------------- |
| Founders    | Asterion Orbital → Nacre Tempest                                          | Trophy, Freestyle and Deflector if still locked |
| Frontier    | Vesper Forest → Glasswake Comet → Cindercoil                              | Trophy, Eliminator and Magnetic Stabilizer      |
| Horizon     | Saffron Leviathan → Zephyr Basilica → Shatterline                         | Trophy and Interceptor                          |
| High Stakes | Costa Aurea → Jackpot Boulevard → Tornado Alley                           | Trophy                                          |
| Velocity    | Alpine Rush → Momiji Pass → Neon Narrows                                  | Trophy                                          |
| Apex        | Helion Flare → Worldspire → Umbra Fold → Colossus Works → Glasswake Comet | Trophy and Lance                                |
| Encore      | Oriel → Ravel → Nomad Procession                                          | Trophy                                          |

First place in the overall standings earns the trophy. **Campaign → Trophy room** shows each win in color with its points, difficulty and date. Cups marks each win on its selection card. Quick Race has no trophy display. Winning Founders, Frontier, Horizon and Apex also earns Quad Core. [Ship rewards](../src/progression/catalog.js) come from the exhibition, Cindercoil and the contracts.

### Progress displays

Choose **Easy**, **Medium** or **Hard** beside the chapter heading or on World Tour. This sets opponent difficulty for new races across Campaign, Quick Race and Cups. A suspended race or saved cup keeps its original difficulty. After the exhibition, the **Garage** card opens your fleet. Return to Campaign to pick up the same event or invitation.

During a heat, pause and choose **Back to Campaign**. A cup race offers **Back to Cups**. The event card and the header both return to the paused race. Press **Resume** to start driving again. Browsing other tabs or changing Garage equipment keeps the current run intact. Starting another race replaces it. After a reload, a saved cup retains its scored rounds and restarts the current race from the grid.

Each of the three [career slots](intro-and-profiles.md) shows the current chapter, license and progress through 18 required races. The count includes the seven opening races, the two furthest invitations, both contracts and five Apex rounds. The last step requires winning Apex. The optional invitation adds no extra requirement.

**Campaign → Collection & saves** tracks 28 rewards and nine specialist course unlocks. Quick Race contributes to this total. **37/37** opens the three bonus courses, Encore Cup and the collection cinematic. This milestone is separate from the campaign ending.

### Browser playtests

Append one of these query strings to the full browser game's URL. Each opens Campaign with a temporary pilot. Reload to reset the preview or remove the parameter to use your saved careers. No `dev` flag is needed.

| Query         | Starting point                                                   |
| ------------- | ---------------------------------------------------------------- |
| `?campaign=1` | Kestrel test flight at Asterion Orbital                          |
| `?campaign=2` | First reserve race at Costa Aurea with your Shrike               |
| `?campaign=3` | License #10 earned, Bastion trial at Cindercoil                  |
| `?campaign=4` | World Tour with all three invitations available                  |
| `?campaign=5` | Flight and Precision complete, both factory contracts open       |
| `?campaign=6` | Both contracts signed, ready to start Apex                       |
| `?campaign=7` | Glasswake Comet, round five of Apex, tied for first on 86 points |
| `?campaign=8` | Apex won, trophy in the Trophy room, license still #10           |

### Demo campaign

The demo has three separate saves, helmet selection and a sponsored Kestrel with four rank I upgrades, Jump Drive, Slipstream Drive and optional Deflector. The Asterion exhibition is optional. Campaign and Cups share a Demo Cup run across **Nacre Tempest → Jackpot Boulevard**. Finish both races for the full-game preview. Win on points for the trophy.

### Exhibition cues

Both editions use the [flight lesson](../src/core/flight-lesson.js) with Pike and optional prompts for Jump Drive, Slipstream and Boost.

## Remaining work

- Design the championship ending and promote the pilot from **#10** to **#01** after an eligible Apex win. The current game awards the trophy and returns to World Tour.
- Best overall finishes for each cup are on hold.
