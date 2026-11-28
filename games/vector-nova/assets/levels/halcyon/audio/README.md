# Current audio sources

Blue Hour is the Halcyon direction; the other songs are tagged `mix`. These are roughly two-minute instrumental auditions, with gameplay balance and loop transitions still subject to listening feedback.

| Song          | Tempo / key        | Prompt or renderer                       | Playable MP3            |
| ------------- | ------------------ | ---------------------------------------- | ----------------------- |
| Blue Hour     | 128 BPM / F♯ minor | [prompt.txt](prompt.txt)                 | `blue-hour-preview.mp3` |
| Phase Shift   | 132 BPM / E minor  | [phase-shift.txt](phase-shift.txt)       | `phase-shift.mp3`       |
| Nightshift    | 122 BPM / F♯ minor | [nightshift.txt](nightshift.txt)         | `nightshift.mp3`        |
| Undertow      | 128 BPM / F♯ minor | [undertow.txt](undertow.txt)             | `undertow.mp3`          |
| Ionwake       | 134 BPM / D minor  | [render-ionwake.mjs](render-ionwake.mjs) | `ionwake.mp3`           |
| Event Horizon | 138 BPM / G minor  | [event-horizon.txt](event-horizon.txt)   | `event-horizon.mp3`     |
| Slipstream    | 128 BPM / D minor  | [slipstream.txt](slipstream.txt)         | `slipstream.mp3`        |
| Mirage        | 124 BPM / B minor  | [mirage.txt](mirage.txt)                 | `mirage.mp3`            |

Original stereo 48 kHz / 16-bit WAV masters live beside their sources, using the same basenames as the MP3s. Playable exports are in `public/assets/levels/halcyon/audio/`: 192 kbps stereo 48 kHz MP3, encoded directly from the masters with FFmpeg/libmp3lame via `npm run audio:encode`. [tracks.js](../../../../src/audio/tracks.js) owns title, BPM, tags and the fixed picker order, with Blue Hour first. See the [audio guide](../../../../docs/audio/README.md) for setup, generation commands, settings and iteration rules, and the [Halcyon brief](../../../../docs/audio/halcyon.md) for its world direction.

## Source and licence

Ionwake is an original sequenced composition with synthesized instruments. From `games/vector-nova`, run `node assets/levels/halcyon/audio/render-ionwake.mjs` to render the 64-bar WAV and `npm run audio:encode -- ionwake` to update its playable export. The renderer uses Node and has no package dependencies.

The other tracks were generated locally from project-authored prompts without reference audio using [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5), [acestep.cpp](https://github.com/ServeurpersoCom/acestep.cpp) and the [published GGUF weights](https://huggingface.co/Serveurperso/ACE-Step-1.5-GGUF). Their MIT licence files remain with the installed source/models. [Pinned revisions and model checksums](../../../../tools/audio-models.json) define the local setup. The game ships the encoded MP3s. The WAV masters remain here for future exports.
