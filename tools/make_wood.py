#!/usr/bin/env python3
"""Paint the planks of the case: red-stained softwood like Rae's own, with straight dark grain, knocked edges showing raw
orange wood, scuffs and recessed screws. Needs numpy, scipy and Pillow. Output: assets/hw/wood_{top,bottom,side}.webp"""
import pathlib, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur, zoom
OUT = pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'hw'; S = 1.5
hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
def noise(rng, h, w, sy, sx): n = blur(rng.standard_normal((int(h / max(1, sy / 3)) + 9, int(w / max(1, sx / 3)) + 9)), 1.5); z = zoom(n, ((h + 0.0) / n.shape[0], (w + 0.0) / n.shape[1]), order=1)[:h, :w]; return z / (z.std() + 1e-9)
def plank(seed, w, h, lip=0, screws=()):
    """grain runs along x. lip: how many pixels at the top are the board's upper face, seen at an angle"""
    rng = np.random.default_rng(seed); w, h, lip = int(w * S), int(h * S), int(lip * S); y, x = np.mgrid[0:h, 0:w].astype(float)
    ring = y / S * .30 + noise(rng, h, w, h * 1.5, 700 * S) * 1.5 + noise(rng, h, w, 40, 190 * S) * .32
    late = blur((ring % 1) ** 2.6, (.7, 1.5)); fibre = noise(rng, h, w, 1.2, 46 * S); fleck = noise(rng, h, w, 1, 9 * S); cloud = noise(rng, h, w, 40, 160 * S)
    t = np.clip(.62 - late * .55 + fibre * .075 + fleck * .035 + cloud * .1, 0, 1)[..., None]
    c = np.where(t < .5, hexc('#2b0d08') + (hexc('#6b2519') - hexc('#2b0d08')) * t * 2, hexc('#6b2519') + (hexc('#964030') - hexc('#6b2519')) * (t * 2 - 1))
    for _ in range(int(w / 420)):  # knots
        if rng.random() < .35:
            kx, ky, r = rng.uniform(0, w), rng.uniform(.3, .7) * h, rng.uniform(4, 9) * S; d = np.hypot((x - kx) / 1.7, y - ky) / r; c *= (1 - .62 * np.exp(-d ** 2 * 1.2))[..., None]
    # light: the front face curves away at its long edges; the upper face catches the lamp and is a little bluer and dustier
    f = np.clip((y - lip) / max(1, h - lip), 0, 1); shade = 1.12 - .42 * f ** 1.5; shade *= np.where(f > .93, .62, 1)
    if lip: up = y < lip; shade = np.where(up, 1.32 - .22 * (y / max(1, lip)), shade); c = np.where(up[..., None], c * .82 + np.array([30, 14, 20]), c); shade *= 1 + .42 * np.exp(-((y - lip) / (1.3 * S)) ** 2)
    c = c * shade[..., None]
    # worn corners: stain rubbed off to raw orange wood, in clusters
    for ey, reach in ((lip, 3.2 * S), (h - 1, 2.2 * S)):
        m = noise(rng, h, w, 5 * S, 9 * S) + .9 * noise(rng, h, w, 40, 260 * S); a = np.clip((m - 2.0) * 1.5, 0, 1) * np.exp(-(np.abs(y - ey) / reach) ** 2); a = a[..., None]; c = c * (1 - a) + (hexc('#b9682f') + fibre[..., None] * 14) * a
    # pale scuffs and small dents
    for _ in range(int(w / (150 * S))):
        sx, sy, l, tk = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(4, 26) * S, rng.uniform(.4, 1.3) * S; a = np.exp(-((x - sx) / l) ** 2 - ((y - sy - (x - sx) * rng.uniform(-.12, .12)) / tk) ** 2) * rng.uniform(.12, .45); c += (a[..., None]) * (np.array([196, 160, 130]) - c)
    for _ in range(int(w / (90 * S))):
        sx, sy, r = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(.6, 1.6) * S; c *= (1 - .55 * np.exp(-(((x - sx) / r) ** 2 + ((y - sy) / r) ** 2)))[..., None]
    for sx in screws:  # countersunk, with the stain gone round the hole
        sx = (sx if sx > 0 else w / S + sx) * S; sy = lip + (h - lip) * .5; r = 5.6 * S; d = np.hypot(x - sx, y - sy); u, v = x - sx, y - sy
        c = np.where((d < r * 1.35)[..., None], c * .42, c); met = np.clip(150 - 40 * (u + v) / r, 60, 215); a = np.clip(r - d, 0, 1)[..., None]; c = c * (1 - a) + np.stack([met * .93, met * .88, met * .8], -1) * a
        q, k = np.cos(.5) * u + np.sin(.5) * v, -np.sin(.5) * u + np.cos(.5) * v; s = ((np.abs(q) < .9 * S) & (np.abs(k) < r * .62)) | ((np.abs(k) < .9 * S) & (np.abs(q) < r * .62)); c = np.where(s[..., None], 26, c)
    return np.clip(c + rng.normal(0, 1.6, c.shape), 0, 255).astype(np.uint8)
def save(a, n, q=80): Image.fromarray(a).save(OUT / f'wood_{n}.webp', quality=q, method=6); print(n, a.shape, (OUT / f'wood_{n}.webp').stat().st_size)
if __name__ == '__main__':
    save(plank(7, 2200, 46, 13, (34, 300, 1100, -34)), 'top'); save(plank(23, 2200, 40, 0, (34, -34)), 'bottom'); side = plank(41, 1500, 30, 0, ()); save(np.rot90(side, 3).copy(), 'side')
