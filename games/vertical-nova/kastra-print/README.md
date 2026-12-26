# VERTICAL//NOVA · Kastra 09

Print the **ship** and **stand C** as separate jobs. The ship lifts off the stand. Pylon C gives it a **3° nose-down** flying pose.

![Four-color Kastra 09 mounted on stand C](kastra-09.png)

| Job                    | File to open                                                          | Estimated PLA and time |
| ---------------------- | --------------------------------------------------------------------- | ---------------------- |
| 1 · Ship, single color | [Kastra 09 STL](ship/kastra-09-220.stl)                               | 135 g · 7 h 30 min     |
| 1 · Ship, four colors  | [Kastra 09 AMS 3MF](ship/kastra-09-220-color.3mf)                     | 342 g · 21 h 47 min    |
| 2 · Stand              | [Stand C 3MF](stand/stand-C.3mf) with the base and pylon on one plate | 69 g · 2 h 33 min      |

Choose **one** ship file. Leave everything at 100% scale in millimeters. The ship measures 220 × 108 × 44 mm. The mounted model stands about 106 mm tall.

## Bambu Studio setup

The estimates use the P2S 0.4 mm nozzle, 0.16 mm Standard, Generic PLA, a 0.20 mm first layer, Arachne, 3 walls, 5 top and bottom layers and 15% gyroid infill. Select your actual plate and filament before slicing. These are renders and slicer estimates. A physical test print is still pending.

### Ship

![Single-color Kastra 09 on its skids](ship/ship.png)

Keep the ship flat on its skids with the canopy up. Use Normal auto supports, Snug style, build plate only, a 35° threshold and a 5 mm outer brim with a 0.1 mm gap. The test slice used 3 top interface layers, 0.5 mm interface spacing, 0.20 mm top Z distance and 0.35 mm XY clearance. In Preview, check under both nose tips, the rear engine housings and the rectangular socket. The single-color model has raised stripes and a raised 09 for painting.

For the **four-color ship**, set up four PLA filaments. Open the 3MF as one assembly and check the four parts under **Objects**. Keep the ship centered and turn off auto-arrange. The test slice used a 50 mm wide prime tower to the left at X 15, Y 15 mm. Check the tower clearance and purge volumes for your filaments.

| Slot | Color         | Detail                                    |
| ---- | ------------- | ----------------------------------------- |
| 1    | Pearl white   | Body and fins                             |
| 2    | Vermilion     | Stripes and fin tips                      |
| 3    | Graphite      | Canopy, 09, vents, skids and engine bands |
| 4    | Titanium grey | Twin drives                               |

### Stand C

![Kastra 09 display stand with pylon C installed](stand/stand.png)

The stand plate contains two separate pieces. Keep the lettering facing up and the pylon lying on its broad side. Both print without supports or a brim. Leave the plate layout as supplied.

For contrasting lettering like the render, print the [base](stand/stand-base.stl) separately and switch filament on the first layer **above 8.8 mm**. Print [pylon C](stand/pylon-C-nose-down.stl) in the base color. A global color change on the combined plate would also put a stripe on the pylon.

## Assembly

1. Remove the brim and supports from the ship. Clear the rectangular socket between the skids.
2. Face the base lettering toward you. Insert the pylon's **shorter lower tab** into the slot nearest the lettering. The upright sweeps back toward the engines.
3. Point the nose toward the lettering. Support the hull near the socket and slide it onto the upper peg along the peg's axis. Leave the joints unglued to remove the ship. If either joint binds, check for stray support material or first-layer flare before pressing farther.

The joints have 0.30 mm clearance per side and 0.50 mm of depth allowance. The fit and removal paths were checked digitally. The [other pylon angles](stand/alternates/) also fit this base.

## Model source

Kastra 09 adapts the game's editable Blender airframe for printing. The solid hull has a closed canopy, reinforced fine details, flat skid contacts, a keyed socket and a raised racing number. The stand, lettering and removable mount were designed for this kit.
