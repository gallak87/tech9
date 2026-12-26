export function captureSize(specification = '1920x1080') {
  const match = /^(\d+)x(\d+)$/.exec(specification);
  const width = Number(match?.[1]);
  const height = Number(match?.[2]);
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 2 ||
    height < 2 ||
    width % 2 ||
    height % 2 ||
    width * 9 !== height * 16
  )
    throw new Error(
      'Capture resolution must be even 16:9 pixels (WIDTHxHEIGHT).',
    );
  return { width, height };
}
