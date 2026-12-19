# Campaign · The Tenth Seat

## Current build

### Opening series

- [x] Three career slots, helmet selection, Garage and full-game save export/import.
- [x] **Asterion Orbital** — Finish the Kestrel exhibition to earn Shrike and open Quick Race and Editor.
- [x] **Costa Aurea** — Top speed I.
- [x] **Vesper Forest** — Reserve Injector.
- [x] **Jackpot Boulevard** — Top seven for Slipstream Drive.
- [x] **Nacre Tempest** — Combat introduction and Deflector.
- [x] **Glasswake Comet** — Top five for an independent license, **#10** and Acceleration I.
- [x] **Cindercoil** — Directly after Glasswake. Top five to keep Bastion and open World Tour.

### Invitations in Campaign

- [x] Preview and accept invitations, switch branches and resume with your selected ship.
- [x] **Flight** — Alpine Rush → Shatterline.
- [x] **Precision** — Momiji Pass → Zephyr Basilica.
- [x] **Pursuit** — Neon Narrows → Tornado Alley.
- [x] Finish both races in any position to complete an invitation. The first completed invitation grants Handling I if still locked.
- [x] Any two completed invitations open both contracts. The third stays available. Replay earlier races for medals.

### Factory contracts

- [x] **Nightweir** — Earn Needle.
- [x] **Helion Flare** — Earn Kestrel.
- [x] Top five in each loan ship, in either order. Garage loadouts stay intact. **The story currently ends here.**

### Championships and collection

- [x] Quick Race championships, saved standings and Trophy Room.
- [x] Founders opens Freestyle, Frontier opens Eliminator and Horizon opens Interceptor.
- [x] **37/37** — Collect 28 rewards and unlock nine specialist courses to open Encore Cup (Oriel → Ravel → Nomad Procession) and the collection cinematic.

### Demo campaign

- [x] Three isolated saves, helmet selection and a sponsored Kestrel with four rank I upgrades, Jump Drive, Slipstream Drive and optional Deflector.
- [x] Optional Asterion exhibition and a shared Demo Cup run across Campaign and Quick Race.
- [x] **Nacre Tempest → Jackpot Boulevard** — Finish both for the full-game preview. Win on points for the trophy.

### Exhibition cues

- [x] Shared [flight lesson](../src/core/flight-lesson.js) with Pike. Optional Jump Drive → Slipstream → Boost prompts.

## Remaining work

### Apex and the ending

After both contracts, open **Worldspire → Umbra Fold → Colossus Works**. Apex will be the only required championship. Winning on overall points changes **#10** to **#01** and ends the story after **16 races**, or **18** with all three invitations. The ending sequence is undecided. The title is independent of 37/37.

### Championships and rewards

Share one Apex run, result and trophy between Campaign and Quick Race. Track best overall finishes without repeating first-win rewards. Remove the [ship rewards](../src/progression/catalog.js) from Founders, Frontier and Horizon so only campaign events award ships.

For the [optional cups](../src/race/cup.js), add a new easy circuit after Asterion Orbital and Nacre Tempest in Founders. Reorder Horizon to Shatterline → Zephyr Basilica → Saffron Leviathan. Add Velocity with Alpine Rush → Momiji Pass → Neon Narrows. Keep Frontier, High Stakes and Encore in their current order.

### Progress displays

Show chapter, license and campaign progress on career slots. Remove the collection bar from Quick Race and keep it in Collection & saves. Quick Race still contributes to the collection.
