# VERTICAL//NOVA · Kestrel 07

Print **one ship, one base and one pylon**. For a first print, use the [single-color ship](kestrel-220.stl), [base](stand-base.stl) and [pylon B](pylon-B-level-hull.stl). The ship is 220 mm long, 108 mm wide and 44 mm tall. Leave all parts at 100% scale in millimeters.

![Four-color render of Kestrel on pylon B](kestrel-color.png)

## Pick the pose

![Side views of the same ship on all three pylons](pylons.png)

| Pylon                                    | What changes                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [A · Level tips](pylon-A-level-tips.stl) | The nose tips line up with the exhaust centers. The hull tilts up 2.15° to compensate for the low prow. |
| [B · Level hull](pylon-B-level-hull.stl) | The skids sit parallel to the desk. The nose tips sit about 8 mm below the exhaust centers.             |
| [C · Nose down](pylon-C-nose-down.stl)   | The hull pitches down 3° for a steeper approach.                                                        |

All three fit the same ship and base. Leave the joints unglued to swap poses.

## Slice in Bambu Studio

Use the **P2S 0.4 mm nozzle** profile and select the actual plate and filament. The test slices used 0.16 mm Standard, Generic PLA, a 0.20 mm first layer, Arachne, 3 walls, 5 top and bottom layers, and 15% gyroid infill. The single-color set came to roughly **204 g and 10 hours** across three separate jobs. These are slicer estimates. The images show renders of the print meshes. A physical test print is still pending.

| Job   | Orientation as supplied      | Supports and adhesion                                                                                       |
| ----- | ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Ship  | Flat on the skids, canopy up | Normal auto, Snug, build plate only, 35° threshold. Use a 5 mm outer brim with a 0.1 mm gap.                |
| Base  | Lettering up                 | No supports or brim. For contrasting letters, switch filament on the first layer **above** the 8.8 mm deck. |
| Pylon | Lying on its broad side      | No supports or brim.                                                                                        |

For the ship, use 3 top interface layers, 0.5 mm interface spacing, 0.20 mm top Z distance and 0.35 mm XY clearance. In Preview, check the supports under both prow tips, the rear engine housings and the socket. Keep the ship in its supplied orientation.

### Optional four-color ship

For an AMS print, set up four PLA filaments in Bambu Studio. Open [kestrel-220-color.3mf](kestrel-220-color.3mf) in place of the ship STL as one assembly with four parts. Check the slots under **Objects**. The file contains the geometry and part assignments. Choose the colors, printer and process in Studio.

| Slot | Color         | Detail                                    |
| ---- | ------------- | ----------------------------------------- |
| 1    | Pearl white   | Body and fins                             |
| 2    | Vermilion     | Stripes and fin tips                      |
| 3    | Graphite      | Canopy, 07, vents, skids and engine bands |
| 4    | Titanium grey | Twin drives                               |

**Keep the ship centered and turn off auto-arrange.** Auto-arrange put the prime tower too close to the edge in testing. The P2S test slice passed with the tower to the left at X 15, Y 15 mm and a width of 50 mm. Check the tower clearance and purge volumes in Preview using your filaments.

The four-color ship alone took an estimated **21 h 46 min and 342 g**, including 450 filament changes. For a quicker print, the single-color STL has raised stripes and a raised 07 for painting.

![Single-color ship with contrasting stand lettering](kestrel.png)

## Assemble

1. Remove the brim and supports. Clear the rectangular socket between the skids, checking for any leftover interface layer.
2. Face the lettering toward you. Fit the pylon's **shorter lower tab** into the slot nearest the lettering. The pylon sweeps back toward the engines.
3. Point the nose toward the lettering and slide the ship onto the upper peg along its axis. Support the hull near the socket. If it binds, check for first-layer flare or stray plastic before pressing farther.

The joints have 0.30 mm clearance per side and 0.50 mm of depth allowance. The hull, stand and insertion paths were checked digitally.

## Model source

The print uses the [editable Kestrel airframe](../assets/ships/kestrel/kestrel.blend) and [racing graphics](../assets/ships/kestrel/finish.py). The conversion seals the canopy, joins the hull, reinforces fine details, levels the skid contact surfaces and adds a keyed socket. The display stand and raised lettering were designed for this kit.
