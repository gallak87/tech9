export const calderaKitURL = new URL(
  '../assets/cindercoil-hero-kit-v7.glb.gz',
  import.meta.url,
).href;
export const basaltURL = new URL(
  '../assets/basalt-albedo-v1.png',
  import.meta.url,
).href;
export const ashSkyURL = new URL(
  '../assets/cindercoil-sky-v2.png',
  import.meta.url,
).href;
export const ceramicURLs = Object.freeze({
  color: new URL('../assets/ceramic/color.ktx2', import.meta.url).href,
  normal: new URL('../assets/ceramic/normal.ktx2', import.meta.url).href,
  arm: new URL('../assets/ceramic/arm.ktx2', import.meta.url).href,
});
