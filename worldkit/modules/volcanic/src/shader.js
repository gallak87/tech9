export function replaceShader(source, anchor, patch) {
  if (!source.includes(anchor))
    throw new Error('Missing volcanic shader chunk ' + anchor);
  return source.replace(anchor, patch);
}
