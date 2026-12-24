/* Reads a Weather Service Level III radar file: bzip2, then rows of radar bins. */
function bunzip(src) {
  let pos = 0, buf = 0, n = 0; const out = [];
  const bits = k => { let v = 0; while (k > 0) { if (!n) { buf = src[pos++]; n = 8; } const t = Math.min(k, n); v = v * (1 << t) + ((buf >> (n - t)) & ((1 << t) - 1)); n -= t; k -= t; } return v; };
  if (bits(16) !== 0x425a) throw new Error('not bzip2'); bits(8); const max = (bits(8) - 48) * 1e5;
  for (;;) {
    const a = bits(24), b = bits(24); if (a === 0x177245) break; if (a !== 0x314159 || b !== 0x265359) throw new Error('bad block');
    bits(32); bits(1); const orig = bits(24), used = bits(16), syms = []; for (let i = 0; i < 16; i++) if (used & (32768 >> i)) { const m = bits(16); for (let j = 0; j < 16; j++) if (m & (32768 >> j)) syms.push(i * 16 + j); }
    const groups = bits(3), nsel = bits(15), mtf = [...Array(groups).keys()], sel = []; for (let i = 0; i < nsel; i++) { let j = 0; while (bits(1)) j++; const v = mtf.splice(j, 1)[0]; mtf.unshift(v); sel.push(v); }
    const A = syms.length + 2, tabs = []; for (let g = 0; g < groups; g++) { let len = bits(5); const L = []; for (let i = 0; i < A; i++) { while (bits(1)) len += bits(1) ? -1 : 1; L.push(len); } const lim = [], base = [], perm = []; let code = 0; for (let l = 1; l <= 20; l++) { base[l] = perm.length - code; for (let i = 0; i < A; i++) if (L[i] === l) { perm.push(i); code++; } lim[l] = code; code <<= 1; } tabs.push({ lim, base, perm }); }
    const tt = new Uint32Array(max), list = syms.slice(), cnt = new Uint32Array(257); let c = 0, run = 0, inc = 1, gi = -1, left = 0, T;
    for (;;) { if (!left) { T = tabs[sel[++gi]]; left = 50; } left--; let l = 1, v = bits(1); while (v >= T.lim[l]) { v = v * 2 + bits(1); l++; if (l > 20) throw new Error('bad code'); } const s = T.perm[T.base[l] + v];
      if (s <= 1) { run += inc << s; inc <<= 1; continue; } if (run) { cnt[list[0] + 1] += run; tt.fill(list[0], c, c += run); run = 0; inc = 1; } if (s === A - 1) break; const v2 = list.splice(s - 1, 1)[0]; list.unshift(v2); cnt[v2 + 1]++; tt[c++] = v2; }
    for (let i = 1; i < 257; i++) cnt[i] += cnt[i - 1]; for (let i = 0; i < c; i++) tt[cnt[tt[i] & 255]++] |= i << 8;
    let p = tt[orig] >>> 8, same = 0, prev = -1; for (let i = 0; i < c; i++) { p = tt[p]; const ch = p & 255; p >>>= 8; if (same === 4) { for (let k = 0; k < ch; k++) out.push(prev); same = 0; prev = -1; } else { out.push(ch); same = ch === prev ? same + 1 : 1; prev = ch; } }
  }
  return Uint8Array.from(out);
}
function readRadar(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let h = 0; while (h < 80 && !([153, 154, 161, 172].includes(v.getInt16(h)) && v.getInt16(h + 18) === -1)) h++; if (h >= 80) throw new Error('no header');
  const p = h + 18, hw = i => p + (i - 10) * 2, code = v.getInt16(h), lat = v.getInt32(hw(11)) / 1000, lon = v.getInt32(hw(13)) / 1000, scan = new Date((v.getUint16(hw(21)) - 1) * 864e5 + v.getUint32(hw(22)) * 1000);
  const f = i => v.getFloat32(hw(i)), value = code === 161 ? x => (x - f(33)) / f(31) : code === 172 ? x => (x - f(33)) / f(31) / 100 : x => (v.getInt16(hw(31)) + (x - 2) * v.getInt16(hw(32))) / 10;
  /* A rain total also says when its count began. */
  const since = code === 172 ? new Date((v.getUint16(hw(27)) - 1) * 864e5 + v.getUint16(hw(28)) * 6e4) : null;
  let d = bytes.subarray(h + 120); if (d[0] === 66 && d[1] === 90) d = bunzip(d); const s = new DataView(d.buffer, d.byteOffset, d.byteLength); let q = 16; if (s.getInt16(q) !== 16) throw new Error('packet ' + s.getInt16(q));
  const bins = s.getInt16(q + 4), n = s.getInt16(q + 12), rays = []; q += 14; for (let i = 0; i < n; i++) { const len = s.getInt16(q); rays.push({ a: s.getInt16(q + 2) / 10, w: s.getInt16(q + 4) / 10, d: d.subarray(q + 6, q + 6 + len) }); q += 6 + len; }
  return { code, lat, lon, scan, since, value, bins, rays, km: .25 };
}
/* How the storms near a radar are moving, from the front of its storm relative velocity file: miles an hour, and the direction they come from. */
function stormMotion(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let h = 0; while (h < 80 && !(v.getInt16(h) === 56 && v.getInt16(h + 18) === -1)) h++; if (h >= 80) throw new Error('no storm motion');
  const hw = i => v.getInt16(h + 18 + (i - 10) * 2), mph = hw(51) / 10 * 1.15078, from = hw(52) / 10; if (!(mph >= 0 && mph < 150 && from >= 0 && from <= 360)) throw new Error('odd storm motion');
  return { mph, from };
}
if (typeof module !== 'undefined') module.exports = { bunzip, readRadar, stormMotion };
