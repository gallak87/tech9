// Project both deck and reef onto the same inclined wave field. Two refracted
// wave trains create folds of light within the much broader cloud openings.
export const nacreTransmission = `
  vec2 nacreTransmittedLight(vec3 world, float time) {
    vec2 p = world.xz - world.y * vec2(.38, -.26);
    vec2 swell = sin(p * .071 + cos(p.yx * .049 + time * .13));
    float sun = smoothstep(-1.3, 1.3, swell.x + swell.y);
    vec2 q = p * .72 + swell * 1.6;
    q += sin(p.yx*.23 + swell*.67)*.96;
    vec2 wave = vec2(dot(q, vec2(.84, .56)), dot(q, vec2(.53, -.89)));
    wave += sin(q.yx * 1.35 + time * .33) * .77 + cos(q - time * .48) * .34;
    vec2 fold = abs(cos(wave + .55 * sin(wave.yx * 1.8 - time * .68)));
    vec2 swellDetail = sin(q*2.74 + sin(q.yx*3.9 + wave) + time*.4);
    vec2 rim = 1. - smoothstep(vec2(.0), vec2(.145), abs(fold+.13*swellDetail));
    vec2 shutter = sin(q.yx*1.68 + wave + swellDetail*.58 - time*.5);
    rim *= smoothstep(vec2(-.5), vec2(1.), shutter);
    rim += .15 * (1.-smoothstep(vec2(0.),vec2(.55),fold));
    float veil = 1. - smoothstep(.16, 1.45, length(fwidth(p)));
    return vec2(sun, (rim.x + rim.y) * (.04 + .78 * sun) * veil);
  }
`;
