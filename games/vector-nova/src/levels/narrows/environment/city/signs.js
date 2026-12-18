import * as T from 'three';

// Hand-bent tubes. Each pair of hex digits is a point on a 16×16 jig,
// spaces lift the tube. The texture works even on a machine with no CJK font.
const glass = {
  茶: '13d3 5155 b1a5 8519 85e9 4bbb 898e 6c3e acde',
  室: '7182 2413d3c4 45b5 7548c8 a6d9 4bbb 888d 2ddd',
  牛: '414325 43c3 18e8 818e',
  肉: '2e23d3debd 818549 85b9 888b4d 8bbd',
  海: '1224 1527 2d3a 7155 63e3 66c6bd9d 665bdb 48e8 7798 899a',
  味: '2b24 24545b2b 74d4 68e8 a1ae a87d a8ed',
  火: '81875b1e 87abde 3447 d4a7',
  鍋: '144125 4155 2565 1767 454c 1d6b 292b 695b 8782c2c7 a7a4c4 6e67e7eece 898cbcb989',
  魚: '5125 439365 35c5ca3a35 37c7 858a 3c1e 5c6e 9cae ccee',
  丸: '24b4bddaee 71885b2e 48ab',
  米: '2436 c396 19e9 818e 881d 88ed',
  粉: '2246 7356 1767 414e 471c 476b 9266 91b4e7 87c7bdae8d',
  早: '32c2c83832 35c5 1beb 888e',
  小: '818d7e5d 46491c b6de',
  食: '8117 81e7 7485 46b6ba4a464e8c 48b8 8abcfe d9ab',
  金: '8117 81e7 45b5 28d8 858d 3a5c caac 1ded',
  玉: '22d2 37c7 828d 1ded bacb',
  明: '2c22525b2b 2656 6e8a82d2debd 86d6 89d9',
  月: '1e39 3932c2cead 36c6 39c9',
  山: '818d d5dd 252ddd',
  水: '818e6d 26664a1d c5a7 86a9ed',
  太: '16e6 81865b1e 86abde 6b8d',
  子: '32c286 868e6d 18e8',
  永: '6283 44848e6d 27674a1d c5a7 86abed',
  安: '7182 2413d3c4 17e7 845acd b7895c2e',
  光: '8187 2446 c4a6 17e7 675b1e 979dccdeec',
  華: '13d3 5155 a1a5 26d6 18e8 2ada 465a b6ba 868e 2cdc',
  天: '32c2 17e7 82875b1e 87abed',
  星: '32c2c63632 34c4 481b 39c9 5bbb 878d 1ded',
  大: '16e6 81865b1e 86abed',
  中: '2b2444d4db2b 818e',
};
const labels = [
  '茶室',
  '牛肉',
  '海味',
  '火鍋',
  '魚丸',
  '米粉',
  '早茶',
  '小食',
  '金玉',
  '明月',
  '山水',
  '太子',
  '永安',
  '光華',
  '天星',
  '大中',
];
const icons = [
  '26b6ba9c6c3a26 c7d7e9caba 3ede 5364 8394',
  '11244364a4c3e1d4b8ad6d495364 6778 a798',
  '28346494d8ab7b4a28 4264 4658 646885',
  '26d6cb4b26 18e8 43c3 7153 4dbd',
  '273464a5b7d5dbb9ab6b4827 4657 646994',
  '273b4dadcbd727 3ede 75d1 96e2',
  '16e6ac5c16 32d2 5164 8174 b1a4 4dbd',
  '26d6c94a26 4a6dadba 47b2 68d3',
  '4262b2d4dbad4d2b2442 5585a5aa5a55',
  'a263578bcb9d6d3b274562a2',
  '1b54ab 6983dc 2ede',
  '71562748197d6b9badd9c6a471',
  '27d7 4755a5c7 673d 86abdd 36d6 2ddd',
  '712471b4d7abae8a5e4b176573 56758a9a',
  '817616594d8acdbaece6a681',
  '2462a2d4daac5c2924 46b6 4898 828b',
];
const colors = [
  [1, 0.024, 0.097],
  [0.006, 0.98, 0.69],
  [1, 0.16, 0.014],
  [0.05, 0.46, 1],
  [1, 0.016, 0.42],
  [1, 0.52, 0.11],
];
export function createNeonAtlas() {
  const width = 128,
    height = 3 * width,
    stride = width * 4;
  const data = new Uint8Array(stride * height * 4 * 4);
  const pixels = new Float32Array(width * height);
  function tube(x, y, u, v) {
    const dx = u - x,
      dy = v - y,
      inv = 1 / Math.max(0.001, dx * dx + dy * dy);
    for (
      let j = Math.max(0, Math.floor(Math.min(y, v) - 13));
      j < Math.min(height, Math.max(y, v) + 13);
      j++
    )
      for (
        let i = Math.max(0, Math.floor(Math.min(x, u) - 13));
        i < Math.min(width, Math.max(x, u) + 13);
        i++
      ) {
        const t = Math.min(1, Math.max(0, ((i - x) * dx + (j - y) * dy) * inv));
        const d = (i - x - dx * t) ** 2 + (j - y - dy * t) ** 2;
        pixels[j * width + i] = Math.min(pixels[j * width + i], d);
      }
  }
  function shape(s, cx, cy, size) {
    for (const path of s.split(' ')) {
      const offset = (i) => size * (parseInt(path[i], 16) - 7.5);
      for (let i = 2; i + 1 < path.length; i += 2)
        tube(
          cx + offset(i - 2),
          cy + offset(i - 1),
          cx + offset(i),
          cy + offset(i + 1),
        );
    }
  }
  for (let k = 0; k < labels.length; k++) {
    const dx = (k % 4) * width,
      dy = Math.floor(k / 4) * height;
    function light(color, background = false) {
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const i = ((height - 1 - y + dy) * stride + x + dx) * 4;
          const d = pixels[y * width + x];
          const core = 1 - Math.min(1, Math.max(0, (d - 1.8) * 0.25));
          const glow = 0.48 / (1 + d * 0.13);
          for (let c = 0; c < 3; c++)
            data[i + c] = Math.min(
              255,
              data[i + c] +
                Math.round(
                  (background ? 1 : 0) +
                    255 * ((core * 0.87 + glow) * color[c] + 0.15 * core),
                ),
            );
          data[i + 3] = 255;
        }
      pixels.fill(200);
    }
    pixels.fill(200);
    shape(glass[labels[k][0]], 64, 190, 6.47);
    shape(glass[labels[k][1]], 64, 307, 6.47);
    light(colors[k % 6], true);
    shape(icons[k], 64, 65, 6);
    tube(26, 127, 102, 127);
    tube(9, 27, 9, 357);
    tube(119, 27, 119, 357);
    if (k % 3 === 0) {
      tube(9, 27, 27, 9);
      tube(27, 9, 101, 9);
      tube(101, 9, 119, 27);
      tube(9, 357, 27, 375);
      tube(27, 375, 101, 375);
      tube(101, 375, 119, 357);
    }
    light(colors[(k + 1 + (k % 3)) % 6]);
  }
  const map = new T.DataTexture(data, stride, height * 4);
  map.name = 'Narrows / bent glass sign paintings';
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
