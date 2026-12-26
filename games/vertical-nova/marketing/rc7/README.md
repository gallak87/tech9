# VERTICAL//NOVA · High Stakes · RC7

[Play the trailer](vertical-nova-rc7-high-stakes.mp4) · [Script](../script.md) · [Frame-accurate edit](../edit-plan.json) · [Capture and assembly](../../tools/README.md#marketing-trailer)

**Full-game trailer for review.** 1:05.350 at 60 fps. The last four seconds invite viewers to wishlist the game on Steam. Check that the listing accepts wishlists before publishing.

## Capture

The original 23 takes were recorded on an Apple M1 Pro from revision `d8c80f35e` at 1600×900, High, 1× render scale, reduced motion off. Dedicated Chrome tabs ran with muted host output and a direct stereo tap from the game. The camera rig, clock changes and hidden HUD are local to recording. The moving cameras and three-panel composition are editorial views.

The Vertical Nova cut re-renders Kestrel’s opening orbit and center panel with the new hull at 1600×900, High, 1× render scale. The camera and driver follow the edit plan at 60 frames per second. The six takes with a HUD use the current game wordmark composited onto the recorded action. The score and game sounds come from the original cut.

The driver uses a standard gamepad input stream in disposable sessions. Race scenarios set starting positions, speeds, reserves and equipment. Two staged approaches on Jackpot put Rook ahead so the same Lance move could be filmed from two angles. Both takes registered a clean hit and an overtake. The opening bumper chain struck drums 1 and 2. The Interceptor crew dodged Goliath’s pressure shots and the pilot landed a core hit. Shrike drove the two earlier Freestyle transfers before banking **23,581** on the double Corkscrew.

The score uses the [Phase Shift master](../../assets/music/phase-shift.wav) from 23.450 seconds. Added percussion, a gated octave line and a two-note logo sting follow the measured 133 BPM pulse. The major drop at frame 1,949 opens the view of Tornado Alley. The drums fall away at frame 3,681.

## Rebuild and checks

Use `.experiments/marketing/rc7/vertical/` as the local source directory for this cut. It contains the revised takes and silent [title plate](../../tools/marketing/endcard.mjs), with links to unchanged WebMs in `../selects/`. The recording markers live with the original takes. The [edit plan](../edit-plan.json) records camera paths, rates, cuts, mix levels and effects cues. Adjacent cuts on the same Interceptor and Freestyle takes trim held frames. Recheck event timing when recording new runs.

The export contains 3,921 H.264 frames in BT.709 with 48 kHz stereo AAC. Both streams run 65.350 seconds. Full decode found no black intervals or gameplay holds of 70 ms or more. Integrated loudness is −15.0 LUFS with a −1.3 dBTP peak.

89,919,819 bytes · SHA-256 `5de6571ecb95dfe4412861d7868f5a19e8f2328bb2ab96a978cc41b07e820906`
