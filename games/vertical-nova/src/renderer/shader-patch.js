// Check the source at the replacement step: a layered finish may target text
// introduced by an earlier hook. Valid patches retain native string semantics.
export function assertShaderAnchor(source, anchor) {
  let present;
  if (anchor instanceof RegExp) {
    const matcher = new RegExp(anchor.source, anchor.flags);
    matcher.lastIndex = anchor.global ? 0 : anchor.lastIndex;
    present = matcher.test(source);
  } else present = source.includes(anchor);
  if (!present) throw new Error(`Shader patch anchor not found: ${anchor}`);
}

export function replaceShader(source, anchor, replacement) {
  assertShaderAnchor(source, anchor);
  return source.replace(anchor, replacement);
}

export function replaceShaderAll(source, anchor, replacement) {
  assertShaderAnchor(source, anchor);
  return source.replaceAll(anchor, replacement);
}

// Three computes attenuation and visibility before evaluating each light.
// Skip the material BRDF only for point lights whose contribution is zero.
// Apply this to the lighting chunk before inserting it into a material so
// directional shadow changes can share the same include.
export function boundPointLightWork(lights) {
  const start = lights.indexOf('#if ( NUM_POINT_LIGHTS');
  const end = lights.indexOf('#if ( NUM_SPOT_LIGHTS');
  if (start < 0 || end <= start) throw new Error('Point light loop not found');
  return (
    lights.slice(0, start) +
    replaceShader(
      lights.slice(start, end),
      'RE_Direct( directLight,',
      'if ( directLight.visible ) RE_Direct( directLight,',
    ) +
    lights.slice(end)
  );
}

/** Append ordered finish layers while retaining the material's base program
 * identity. Read its key before replacing the hook: Three's default key is the
 * hook's source, so looking it up later would identify the wrapper instead. */
export function appendShaderPatch(material, suffix, ...patches) {
  const compile = material.onBeforeCompile;
  const baseKey = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    for (const patch of patches) patch.call(this, shader, renderer);
  };
  material.customProgramCacheKey = () => baseKey + suffix;
  material.needsUpdate = true;
  return material;
}
