# Campaign · The Tenth Seat

Borrow a factory ship for one exhibition, earn the last open seat and win the world title. Your number, equipment, grid position and trophies tell the story. No recurring cast or rival scorecards are required.

## Agreed campaign route

**Apex is the only required championship.** Winning the series changes entry **#10** to **#01** and ends the story. The separate 37-unlock collection opens Encore.

```text
PROLOGUE
  Asterion Orbital       Factory exhibition → earn Shrike
       ↓
RESERVE
  Costa Aurea            Harbour race
  Vesper Forest          Canopy jumps
  Jackpot Boulevard      Overtaking challenge
  Nacre Tempest          Combat introduction
  Glasswake Comet        Independent license → #10
       ↓
WORLD TOUR
  Cindercoil             Factory trial → earn Bastion
       ├── Flight        Alpine Rush → Shatterline
       ├── Precision     Momiji Pass → Zephyr Basilica
       └── Pursuit       Neon Narrows → Tornado Alley
       ↓ Complete any two invitations
FACTORY CONTRACTS
       ├── Nightweir     Earn Needle
       └── Helion Flare  Earn Kestrel
       ↓ Complete both contracts
APEX CHAMPIONSHIP
  Worldspire → Umbra Fold → Colossus Works
       ↓ Win on overall points
WORLD CHAMPION           #01
```

The title takes **16 races** with two invitations, or **18** with all three. Go straight from Glasswake to Cindercoil. Only campaign events award ships. Factory trials and contracts let pilots race the ship they can earn.

### Invitations in Campaign

Earning Bastion expands the existing timeline into three illustrated invitation cards. Show **World Tour · 0 / 2 qualified**, each discipline, its track art, **2 events** and **View invitation**. Keep Factory Contracts visible and locked below the cards. Invitations need no inbox, unread count or extra tab.

1. **View invitation** previews the two events in the existing event panel. **Accept invitation** opens that branch. Acceptance alone earns no qualification credit.
2. Pilots can switch branches freely and resume where they left off. Completing both events stamps the card, shows the earned medal and counts one invitation toward qualification.
3. Two completed invitations open both factory contracts. The third invitation remains available for medals. Earlier chapters collapse into replayable sections.

Track completion by event ID so two half-finished branches never count as one completed invitation.

### Championships and rewards

Keep one championship system in **Quick Race → Championships**. Founders through Velocity are optional competitions for trophies, specialist modes and premium equipment. Campaign and Championships share Apex results and one trophy. Replaying a series can improve a best finish without awarding a first-win prize twice.

| Cup         | Planned rounds in order                             | Role                         |
| ----------- | --------------------------------------------------- | ---------------------------- |
| Founders    | Asterion Orbital → Nacre Tempest → new easy circuit | Optional · opens Freestyle   |
| Frontier    | Vesper Forest → Glasswake Comet → Cindercoil        | Optional · opens Eliminator  |
| Horizon     | Shatterline → Zephyr Basilica → Saffron Leviathan   | Optional · opens Interceptor |
| High Stakes | Costa Aurea → Jackpot Boulevard → Tornado Alley     | Optional                     |
| Velocity    | Alpine Rush → Momiji Pass → Neon Narrows            | Optional                     |
| Apex        | Worldspire → Umbra Fold → Colossus Works            | World title                  |
| Encore      | Oriel → Ravel → Nomad Procession                    | Bonus at 37/37               |

The new Founders circuit is a placeholder.

### Where progress belongs

| Surface            | Planned display                                             |
| ------------------ | ----------------------------------------------------------- |
| Career slots       | Current chapter, license and campaign progress              |
| Campaign           | Chapter progress, current objective and invitation branches |
| Quick Race         | Race setup and available modes. Remove the collection bar.  |
| Championships      | Trophies, best overall finishes and the active championship |
| Collection & saves | The 37-unlock bar, reward details and save controls         |

Quick Race still contributes to the collection. Collecting all 28 rewards and nine specialist course unlocks opens Oriel, Ravel, Nomad Procession, Encore Cup and the collection cinematic. Pilots can win Apex before reaching 37/37.

## Current build

- [Eight linear stops](../src/progression/saga.js) through Cindercoil. Invitations and contracts come next.
- [Founders](../src/race/cup.js) still gates the Tour. Reassign its Handling I reward when removing that step.
- [Cup wins](../src/progression/catalog.js) still grant ships. Quick Race and save slots still show the collection bar.

## Demo campaign

Pick a helmet, then choose either event in **Campaign → Factory series**.

- **Factory exhibition** runs one tutorial lap of Asterion Orbital with a maxed factory Kestrel. Replay it anytime without changing the Garage setup.
- **Demo Cup** runs Nacre Tempest → Jackpot Boulevard. Campaign and Quick Race share one saved run. Finish both races for the full-game preview. Win on points for the trophy.

Quick Race starts on Jackpot. Both cup courses support racing, Practice and stock Time Trial with ghosts. The sponsored Kestrel starts with Top speed, Acceleration, Handling and Boost duration at rank I. Jump Drive and Slipstream Drive are fitted. Swap in Deflector in the Garage. There are no reward milestones. The three local demo slots stay separate from full-game saves.

## Exhibition cues

In the Asterion exhibition, Pike takes the opening Repulsor gate while the player collects a shield. Only Pike can trigger that gate among the AI racers. Jump Drive appears for a real incoming pulse. Pike aims to stay about 43 metres ahead in the player’s lane until Slipstream activates, either ship recovers, or the opening stretch ends. The rest of the race and Quick Race use ordinary AI.

After landing, the player gets two seconds at normal speed before a Slipstream prompt can appear. It requires a live draft target. Boost follows 0.75 seconds after the surge ends. Skipping Slipstream keeps the distance-based Boost fallback. Each prompt uses the current bindings and ends on success or after at most 3.8 seconds of slow motion. No prompt is required to finish.
