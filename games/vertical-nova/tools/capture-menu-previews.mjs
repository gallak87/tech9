import { launchVerificationBrowser } from './verification-browser.mjs';
import { levelAvailable } from '../src/levels/access.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  menuCatalog,
  readPreviewManifest,
  previewPreset,
  previewSize,
  heroPreviewSize,
  webpSize,
} from './menu-catalog.mjs';

// Explicitly refreshed runtime assets. Source changes never hide saved images.
const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'public/assets/menu');
const base = process.env.VN_URL || 'http://127.0.0.1:5179';
const args = process.argv.slice(2);
const missingOnly = args.includes('--missing');
// --force remains an alias for the previous all-circuit refresh command.
const requested = args.filter((arg) => !['--force', '--missing'].includes(arg));
const catalog = await menuCatalog();
const unknown = requested.filter(
  (id) => !catalog.some((route) => route.id === id),
);
if (unknown.length) throw new Error(`Unknown circuits: ${unknown.join(', ')}`);
const routes = catalog.filter(
  (r) => !requested.length || requested.includes(r.id),
);
await mkdir(resolve(output, 'hero'), { recursive: true });
const manifest = await readPreviewManifest(output);
const sourceRevision = execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: root,
  encoding: 'utf8',
}).trim();
const sourceDirty = Boolean(
  execFileSync(
    'git',
    ['status', '--porcelain', '--', '.', ':!public/assets/menu'],
    { cwd: root, encoding: 'utf8' },
  ).trim(),
);
const browser = await launchVerificationBrowser();
try {
  for (const route of routes) {
    if (missingOnly && route.preview && route.heroPreview) {
      console.log(`Saved: ${route.id}`);
      continue;
    }
    const context = await browser.newContext({
      viewport: { width: 2560, height: 1600 },
      deviceScaleFactor: 1,
    });
    try {
      await context.addInitScript(() =>
        localStorage.setItem(
          'vertical-nova.settings',
          JSON.stringify({
            quality: 'high',
            volume: 0,
            reducedMotion: true,
            difficulty: 'easy',
          }),
        ),
      );
      const page = await context.newPage();
      await page.goto(
        new URL(
          `?level=${route.id}&artPass=1&music=0${levelAvailable(route.id) ? '' : '&dev=1'}`,
          base,
        ).href,
      );
      await page.waitForFunction(
        () => window.__VN?.ready || window.__VN_FRONTEND?.getState().error,
        null,
        { timeout: 120000 },
      );
      const failure = await page.evaluate(
        () => window.__VN_FRONTEND.getState().error,
      );
      if (failure) throw new Error(`${route.id}: ${failure}`);
      await page.waitForFunction(
        () => window.__VN?.ready && window.__VN.getSnapshot().mode === 'fly',
      );
      const capture = {
        id: route.id,
        card: previewSize,
        hero: heroPreviewSize,
      };
      const data = await page.evaluate(async ({ id, card, hero }) => {
        const game = window.__VN;
        const track = game.getTrack();
        const { scene, camera, renderer, renderFrame, quality } =
          game.getScene();
        // Free camera already hides the player, rivals and driving effects.
        // Pull back from the grid and turn into the circuit, rather than taking
        // the title camera's close-up of the starting ship.
        if (id === 'cindercoil') {
          // The lake is low and the fault is fully open above Curtain Reach.
          track.scenarios.__curtainPreview = {
            distance: 5470,
            speed: 0,
            time: 21.6,
          };
          game.loadScenario('__curtainPreview');
        }
        if (id === 'colossus') {
          // Frame the new pinion over the receiving lights during the first lift.
          track.scenarios.__forgePreview = {
            distance: track.jumps[1].takeoff - 105,
            speed: 0,
            time: 33,
          };
          game.loadScenario('__forgePreview');
        }
        if (id === 'orbital') {
          track.scenarios.__departure = { distance: 8500, speed: 0, time: 38 };
          game.loadScenario('__departure');
        }
        if (id === 'saffron') game.loadScenario('burrower-breach');
        if (id === 'glasswake') game.loadScenario('breakaway-showcase');
        if (id === 'costa') {
          // Let the yacht clear the raised leaf before framing the harbour.
          track.scenarios.__harbour = {
            distance: track.jumps[0].takeoff - 130,
            time: 11.4,
            speed: 0,
          };
          game.loadScenario('__harbour');
        }
        if (id === 'nightweir') game.loadScenario('spillway-leap-approach');
        if (game.getSnapshot().mode !== 'fly') game.fly();
        const start = track.sample(0);
        const center = start.position.clone().set(0, 0, 0);
        const samples = 180;
        for (let i = 0; i < samples; i++)
          center.add(track.sample((i * track.length) / samples).position);
        center.multiplyScalar(1 / samples);
        const framing = { side: -4.5, lift: 3.5, back: -5.5, toward: 0.55 };
        const target = start.position.clone().lerp(center, framing.toward);
        const scale = Math.max(24, track.width);
        camera.position
          .copy(start.position)
          .addScaledVector(start.right, framing.side * scale)
          .addScaledVector(start.up, framing.lift * scale)
          .addScaledVector(start.tangent, framing.back * scale);
        camera.up.set(0, 1, 0);
        camera.fov = 58;
        camera.clearViewOffset();
        if (id === 'orbital') {
          // Follow the bank into the vacated cradle under the departing keel.
          const turn = track.sample(8500);
          const berth = track.sample(8850);
          camera.position
            .copy(turn.position)
            .addScaledVector(turn.up, 43)
            .addScaledVector(turn.right, 26);
          target.copy(berth.position).addScaledVector(berth.up, 90);
          camera.up.copy(turn.up);
          camera.fov = 67;
        }
        if (id === 'saffron') {
          // The traveller faces the filter basket across the Vista bend.
          const vista = track.sample(track.landmarks.vistaStart + 735);
          camera.position.copy(vista.position).addScaledVector(vista.up, 19);
          target
            .copy(vista.position)
            .addScaledVector(vista.tangent, 660)
            .addScaledVector(vista.right, -112);
          target.y = camera.position.y + 149;
          camera.fov = 48;
        }
        if (id === 'umbra') {
          // Look over the outside of the opening climb. The return and
          // its three towers bend around the rim above the real road.
          const crest = track.sample(395);
          camera.position
            .copy(crest.position)
            .addScaledVector(crest.up, 38)
            .addScaledVector(crest.right, -14);
          target.copy(track.accretionCenter);
          target.x -= 380;
          target.y -= 150;
          target.z -= 260;
          camera.fov = 60;
        }
        if (id === 'zephyr') {
          // Catch the belfry tipping beside the silver veil and broken rose.
          const lip = track.sample(track.jumps[0].takeoff);
          track.zephyrPresentation.towerStart =
            game.getSnapshot().vehicle.time - 4.1;
          camera.position
            .copy(lip.position)
            .addScaledVector(lip.tangent, -259)
            .addScaledVector(lip.up, 81)
            .addScaledVector(lip.right, -71);
          target
            .copy(lip.position)
            .addScaledVector(lip.tangent, 112)
            .addScaledVector(lip.up, 51)
            .addScaledVector(lip.right, -101);
          camera.fov = 56;
        }
        if (id === 'zephyr-skywell') {
          // The Veil lip, open flight path and receiving tube fit between
          // the two silver falls. Keep the amber timing ladder in the crop.
          const frame = track.sample(track.jumps[2].takeoff);
          const forward = frame.tangent.clone().setY(0).normalize();
          const right = forward.clone().set(forward.z, 0, -forward.x);
          camera.position
            .copy(frame.position)
            .addScaledVector(forward, -170)
            .addScaledVector(right, 12);
          camera.position.y += 62;
          target.copy(frame.position).addScaledVector(forward, 600);
          target.y -= 6;
          camera.fov = 72;
        }
        if (id === 'freestyle-oriel' || id === 'freestyle-ravel') {
          // Look from the open flight corridor toward a formed pipe arrival;
          // the starting overview hides these courses' defining destinations.
          const jump = track.jumps[id === 'freestyle-oriel' ? 0 : 1];
          const departure = track.sample(jump.takeoff);
          const receiver = track.sample(jump.landingStart);
          camera.position
            .copy(departure.position)
            .lerp(receiver.position, 0.45)
            .addScaledVector(departure.right, -24);
          camera.position.y += 65;
          target
            .copy(track.sample(jump.landingStart + 100).position)
            .addScaledVector(receiver.up, 14);
          camera.fov = 70;
        }
        if (id === 'eliminator-glasswake') {
          // Face the copper planet through the cut lamps on the return bend.
          const lip = track.sample(track.length - 54);
          camera.position
            .copy(lip.position)
            .addScaledVector(lip.right, -14)
            .addScaledVector(lip.up, 16);
          target.copy(track.sample(130).position);
          target.y += 47;
          camera.fov = 69;
        }
        if (id === 'eliminator-saffron') {
          const station = track.length * 0.245 - 110;
          const frame = track.sample(station);
          camera.position
            .copy(frame.position)
            .addScaledVector(frame.tangent, -30)
            .addScaledVector(frame.right, -18)
            .addScaledVector(frame.up, 25);
          target
            .copy(track.sample(station + 165).position)
            .addScaledVector(frame.up, 10);
          camera.up.copy(frame.up);
          camera.fov = 64;
        }
        // Look up the climb between the wall springs and the inner forest.
        if (id === 'vesper-forest') {
          const station = 1375;
          const frame = track.sample(station);
          camera.position
            .copy(frame.position)
            .addScaledVector(frame.up, 16)
            .addScaledVector(frame.tangent, -24);
          target
            .copy(track.sample(station + 156).position)
            .addScaledVector(frame.up, 21);
          camera.up.copy(frame.up);
          camera.fov = 67;
        }

        if (id === 'shatterline') {
          // Follow the Crown Shot through the split ring into Overturn.
          const shot = track.jumps.find((j) => j.id === 'crown-shot');
          const lip = track.sample(shot.takeoff);
          const basin = track.sample(shot.landingStart);
          camera.position
            .copy(lip.position)
            .lerp(basin.position, 0.13)
            .addScaledVector(lip.right, -85)
            .addScaledVector(lip.up, 103);
          target.copy(basin.position).addScaledVector(basin.up, 148);
          camera.fov = 48;
        }
        if (id === 'worldspire') {
          // Keep the summit, Crown Flight and the cloud deck in the wide crop.
          camera.position.set(2580, 12040, 3500);
          target.set(-605, 11620, 470);
          camera.fov = 60;
        }
        if (id === 'nightweir') {
          // Look across the lit receiving pylons into the generating district.
          const jump = track.jumps.find((j) => j.id === 'spillway-leap');
          const frame = track.sample(jump.takeoff);
          camera.position
            .copy(frame.position)
            .addScaledVector(frame.tangent, 132)
            .addScaledVector(frame.right, 82);
          camera.position.y += 12;
          target.copy(track.sample(jump.landingStart).position);
          target.y += 106;
          camera.fov = 59;
          scene.getObjectByName(
            'Nightweir / the floodgates',
          ).userData.phaseOverride = 1;
        }
        if (id === 'colossus') {
          const frame = track.sample(track.scenarios.__forgePreview.distance);
          camera.position
            .copy(frame.position)
            .addScaledVector(frame.right, -18)
            .addScaledVector(frame.up, 8);
          target
            .copy(track.sample(track.jumps[1].takeoff + 245).position)
            .addScaledVector(frame.up, 118);
          camera.fov = 52;
        }
        if (
          id === 'interceptor' ||
          id === 'interceptor-helion' ||
          id === 'helion'
        ) {
          // The generic rear overview sits inside Dispatch's new galleries.
          // Frame the left vault against the star. Breach sees the same
          // observatory from the inverted exit of the shield rim.
          const station =
            id === 'helion'
              ? 8480
              : id === 'interceptor-helion'
                ? 4850
                : track.length * 0.04;
          const frame = track.sample(station);
          camera.position
            .copy(frame.position)
            .addScaledVector(frame.tangent, -30)
            .addScaledVector(frame.up, 14);
          target
            .copy(track.sample(station + 115).position)
            .addScaledVector(frame.up, 5);
          camera.up.copy(frame.up);
          camera.fov = 62;
        }

        if (id === 'ravel') {
          // See the foil drop between the fairleads into the payout reel.
          const catchAt = track.jumps.find((j) => j.hero).landingStart;
          const frame = track.sample(catchAt);
          camera.position
            .copy(frame.position)
            .addScaledVector(frame.tangent, -270)
            .addScaledVector(frame.up, 235)
            .addScaledVector(frame.right, -68);
          target
            .copy(track.sample(catchAt + 770).position)
            .addScaledVector(frame.up, 112);
          camera.up.copy(frame.up);
          camera.fov = 57;
        }
        if (id === 'nomad') {
          // View Shoulder Ascent from the salt shelf. Frame the lit receiving
          // hold, the wraparound climb and its moving companion together.
          const stern = track.sample(track.jumps[0].landingStart);
          camera.position
            .copy(stern.position)
            .addScaledVector(stern.right, 278)
            .addScaledVector(stern.tangent, -365)
            .addScaledVector(stern.up, 146);
          target
            .copy(stern.position)
            .addScaledVector(stern.tangent, 195)
            .addScaledVector(stern.up, 55);
          camera.fov = 52;
        }
        if (id === 'eliminator-nomad') {
          // Explain the race on the actual decks at thumbnail size. The full
          // convoy overview makes the drivable hold and receiver too small.
          const transfer = track.jumps[0];
          const frame = track.sample(transfer.takeoff - 140);
          camera.position
            .copy(frame.position)
            .addScaledVector(frame.tangent, -32)
            .addScaledVector(frame.up, 22);
          target
            .copy(track.sample(transfer.landingStart + 100).position)
            .addScaledVector(frame.up, 8);
          camera.up.copy(frame.up);
          camera.fov = 64;
        }
        if (id === 'costa') {
          camera.position.set(-163, 89, 815);
          target.set(-134, 48, 998);
          camera.fov = 72;
        }
        if (id === 'alpine') {
          // Look into Belfry Bank from the base of the big ski jump.
          const village = track.sample(track.churchStation - 315);
          camera.position
            .copy(village.position)
            .addScaledVector(village.up, 15);
          target.copy(track.sample(track.churchStation + 22).position);
          target.y += 64;
          camera.fov = 61;
        }
        if (id === 'momiji') {
          // Enter the first sling with the whole bell against the caldera.
          camera.position.set(6, 161, -104);
          target.set(-30, 175, 10);
          camera.fov = 72;
        }
        if (id === 'jackpot') {
          // See the spindle, pockets and star sign before the first bank.
          camera.position.set(-2, 37, 161);
          target.set(50, 31, 255);
          camera.fov = 66;
        }
        if (id === 'narrows') {
          // Between the two expressways, looking through the split at the dragon.
          const f = track.sample(track.landmarks.dragon + 152);
          camera.position.copy(f.position);
          camera.position.y += 10;
          target.set(-764, 133, 560);
          camera.fov = 60;
        }
        if (id === 'tornado') {
          const f = track.sample(track.landmarks.highline - 50);
          camera.position.copy(f.position);
          camera.position.y += 33;
          target.set(1450, 148, 995);
          camera.fov = 61;
        }
        if (id === 'oriel') {
          // Stay inside the habitat and show the inhabited ceiling, axial sun,
          // lakes and circumferential route together.
          camera.position.set(-140, 350, -1980);
          target.set(0, 1100, 1200);
          camera.fov = 74;
        }
        if (id === 'nacre') {
          // Look across the first jump, leaving the full arch against the sky.
          const lip = track.jumps[0].takeoff;
          const approach = track.sample(lip - 171);
          camera.position
            .copy(approach.position)
            .addScaledVector(approach.right, -83);
          camera.position.y = 92;
          target.copy(track.sample(lip + 88).position);
          target.y = 126;
          camera.fov = 64;
        }
        if (id === 'glasswake') {
          // Look down Breakaway toward the planet and crossing tails.
          const crest = track.sample(5655);
          camera.position
            .copy(crest.position)
            .addScaledVector(crest.up, 21)
            .addScaledVector(crest.right, -16);
          target
            .copy(track.sample(5800).position)
            .addScaledVector(crest.up, 64)
            .addScaledVector(crest.right, -21);
          camera.fov = 65;
        }
        if (id === 'cindercoil') {
          // Look through the diagonal crossing to the erupting chimney.
          camera.position.set(-71, -251, 840);
          target.set(-178, -184, 336);
          camera.fov = 93;
        }
        camera.lookAt(target);
        camera.updateProjectionMatrix();
        // Let ordinary world updates relocate sky/weather around the free
        // camera and apply racer visibility before freezing this frame.
        await new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        );
        game.setSuspended(true);
        if (id === 'nacre') {
          // Stage the real encounter in this one frozen frame. Advance the
          // scenery clock from the trigger through its authored hero pose.
          const world = scene.getObjectByName(
            'Nacre / ocean planet and living reef canyon',
          ).userData;
          const { heroDistance, heroAge } = world.getLeviathanPresentation();
          const speed = 112;
          const steps = Math.ceil(heroAge / 0.25);
          for (let i = -1; i <= steps; i++) {
            const time = (heroAge * i) / steps;
            const distance = heroDistance - speed * (heroAge - time);
            const { position, quaternion } = track.sample(distance);
            world.updateVehicle({
              position,
              quaternion,
              speed,
              distance,
              time,
              reset: i === -1,
            });
          }
          world.updateScene(scene, camera.position, heroAge, {
            quality: 'high',
          });
          if (!world.getLeviathanPresentation().visible)
            throw new Error('Nacre preview missed the first breach');
        }
        // Read both sizes from the same composed frame, including world passes
        // and antialiasing. Never upscale a smaller buffer or a Low fallback.
        renderFrame();
        const source = renderer.domElement;
        if (
          renderer.getContext().isContextLost() ||
          quality !== 'high' ||
          source.width < hero.width ||
          source.height < hero.height
        )
          throw new Error(
            `Invalid High capture for ${id}: ${source.width}×${source.height}`,
          );
        function encode({ width, height }, compressionQuality) {
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext('2d');
          context.imageSmoothingQuality = 'high';
          context.drawImage(source, 0, 0, width, height);
          return canvas
            .toDataURL('image/webp', compressionQuality)
            .split(',')[1];
        }
        return { card: encode(card, 0.9), hero: encode(hero, 0.93) };
      }, capture);
      const file = `${route.id}.webp`;
      const hero = { file: `hero/${file}`, ...heroPreviewSize };
      for (const [name, size, encoded] of [
        [file, previewSize, data.card],
        [hero.file, hero, data.hero],
      ]) {
        const bytes = Buffer.from(encoded, 'base64');
        const { width, height } = webpSize(bytes);
        if (width !== size.width || height !== size.height)
          throw new Error(`Invalid capture dimensions for ${name}`);
        await writeFile(resolve(output, name), bytes);
      }
      manifest.images[route.id] = {
        file,
        ...previewSize,
        hero,
        preset: previewPreset,
        sourceRevision,
        sourceDirty,
        routeSignature: route.routeSignature,
      };
      // Keep each image and its record paired even when a later capture fails.
      await writeFile(
        resolve(output, 'previews.json'),
        JSON.stringify(manifest, null, 2) + '\n',
      );
      console.log(`Captured: ${route.id}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
