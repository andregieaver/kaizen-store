// How the leather of the photoreal look's bench lies (D1080, src/lib/showroom/bench.ts): a sheet of it, cut a little too large, sewn down in squares over foam
// and buttoned where the seams cross, found by letting it settle. bake.py makes the picture of it that is shipped. Millimetres; the same every time.
//
//   gcc -O3 -ffast-math -o leather leather.c -lm && ./leather settled.bin && python3 bake.py settled.bin ../../../public/showroom/photo/bench.webp
//
// It is found on a coarse net first, then on one twice as fine, and again. In every step the foam presses the leather out, the leather resists being bent and
// stretched, and the seams hold it down.

#include <math.h>
#include <stdio.h>
#include <stdlib.h>

typedef struct { float x, y, z; } V;

// Squares across and along (BENCH.squares in solid.ts), and how large one is.
static const int NX = 4, NZ = 13;
static const float TX = 121.0f, TZ = 121.5f;
// How deep a seam lies, and a button; how thick the foam is over that, and how hard it presses.
static const float LINE = 14.0f, KNOT = 25.0f, FOAM = 28.0f, PUSH = 0.032f;
// How much longer the leather is than what it covers, how much that wanders from place to place, and how little it likes to bend.
static const float LONGER = 0.03f, WANDER = 0.13f, BEND = 0.022f;

// Chance, told by two whole numbers and a third for what it is asked for: from 0 to 1.
static unsigned mixed(unsigned v) {
  v ^= v >> 16; v *= 0x7feb352dU;
  v ^= v >> 15; v *= 0x846ca68bU;
  return v ^ (v >> 16);
}
static float lot(int a, int b, int what) {
  return (mixed((unsigned)(a * 73856093) ^ (unsigned)(b * 19349663) ^ (unsigned)(what * 83492791)) & 0xffffff) / 16777215.0f;
}
static float eased(float t) { return t * t * (3 - 2 * t); }
// The same as soft hills and hollows, from -1 to 1.
static float hills(float x, float z, int what) {
  int i = (int)floorf(x), j = (int)floorf(z);
  float a = eased(x - i), b = eased(z - j);
  float near = lot(i, j, what) * (1 - a) + lot(i + 1, j, what) * a, far = lot(i, j + 1, what) * (1 - a) + lot(i + 1, j + 1, what) * a;
  return 2 * (near * (1 - b) + far * b) - 1;
}
static int within(float v, int many) { int i = (int)v; return i >= many ? many - 1 : i; }

// Where somebody always sits the foam has lost its spring and the leather has grown too long: most in the middle of such a place, and less and less over the
// squares about it, for nobody sits on one square alone. Each place: how many squares across and along, how much, and how many squares it reaches.
static float tired(float x, float z) {
  static const float seats[6][4] = {{1.9f, 8.5f, 0.8f, 1.3f}, {1.7f, 4.0f, 0.68f, 1.25f}, {2.7f, 3.0f, 0.32f, 0.9f}, {0.7f, 11.3f, 0.4f, 0.9f}, {3.3f, 1.4f, 0.36f, 0.9f}, {3.1f, 9.9f, 0.28f, 0.8f}};
  float much = 0;
  for (int k = 0; k < 6; k++) much += seats[k][2] * expf(-(powf((x / TX - seats[k][0]) / seats[k][3], 2) + powf((z / TZ - seats[k][1]) / seats[k][3], 2)));
  return much > 0.8f ? 0.8f : much;
}
// Where people sit all of it has sunk, seams and all: by a finger's breadth at the one place, less at the other.
static float sunk(float x, float z) {
  float first = expf(-(powf((z - 0.30f * NZ * TZ) / 230, 2) + powf((x - 0.54f * NX * TX) / 190, 2)));
  float second = expf(-(powf((z - 0.70f * NZ * TZ) / 210, 2) + powf((x - 0.42f * NX * TX) / 180, 2)));
  return 9.0f * first + 6.5f * second;
}
// How far a place is from the nearest seam that way.
static float beside(float v, float each) { return each * fabsf(v / each - floorf(v / each + 0.5f)); }
static float longer(float x, float z) {
  int i = within(x / TX, NX), j = within(z / TZ, NZ);
  // The thread of a seam gathers the leather on both its sides alike.
  float gathered = (expf(-beside(x, TX) / 12) + expf(-beside(z, TZ) / 12)) * 0.6f * (1 + hills(x / 60, z / 60, 13));
  return LONGER * (0.8f + 0.45f * hills(x / 170, z / 170, 3) + 0.5f * (lot(i, j, 3) - 0.5f) + 1.1f * tired(x, z)) + 0.02f * gathered + WANDER * 0.5f * (hills(x / 38, z / 38, 11) + 0.6f * hills(x / 17, z / 17, 12));
}
// No two squares are stuffed alike, nor quite evenly, but one is much like its neighbour; and where people sit the foam has given way.
static float foam(float x, float z) {
  int i = within(x / TX, NX), j = within(z / TZ, NZ);
  float a = 2 * (x / TX - i) - 1, b = 2 * (z / TZ - j) - 1;
  float own = 0.97f + 0.22f * hills(x / 190, z / 190, 5) + 0.4f * (lot(i, j, 5) - 0.5f) - 0.36f * tired(x, z) + 0.62f * ((lot(i, j, 6) - 0.5f) * a + (lot(i, j, 7) - 0.5f) * b);
  float first = expf(-(powf((z - 0.30f * NZ * TZ) / 210, 2) + powf((x - 0.52f * NX * TX) / 150, 2)));
  float second = expf(-(powf((z - 0.71f * NZ * TZ) / 190, 2) + powf((x - 0.44f * NX * TX) / 150, 2)));
  return FOAM * (own - 0.30f * (first + 0.8f * second));
}

#define AT(a, i, j) a[(j) * w + (i)]
static V over(V a, V b, V c, V d, V o) {
  return (V){a.x + b.x + c.x + d.x - 4 * o.x, a.y + b.y + c.y + d.y - 4 * o.y, a.z + b.z + c.z + d.z - 4 * o.z};
}
// A thread between two places, which is to be that long.
static void pull(V *a, V *b, float length, float hard) {
  float dx = b->x - a->x, dy = b->y - a->y, dz = b->z - a->z;
  float far = sqrtf(dx * dx + dy * dy + dz * dz) + 1e-9f, k = 0.5f * hard * (far - length) / far;
  a->x += k * dx; a->y += k * dy; a->z += k * dz;
  b->x -= k * dx; b->y -= k * dy; b->z -= k * dz;
}
static void threads(V *p, const float *much, int w, int h, int i, int j, float gx, float gz, float gd) {
  float e = AT(much, i, j);
  if (i + 1 < w) pull(&AT(p, i, j), &AT(p, i + 1, j), gx * e, 0.9f);
  if (j + 1 < h) pull(&AT(p, i, j), &AT(p, i, j + 1), gz * e, 0.9f);
  if (i + 1 < w && j + 1 < h) {
    pull(&AT(p, i, j), &AT(p, i + 1, j + 1), gd * e, 0.25f);
    pull(&AT(p, i + 1, j), &AT(p, i, j + 1), gd * e, 0.25f);
  }
}
// How far off its place a seam's crossing was sewn, and one that has been pulled since.
static float astray(int bi, int bj, int what) { return 5.5f * (lot(bi, bj, what) - 0.5f) + (what == 21 && bi == 2 && bj == 6 ? 6.0f : 0) + (what == 22 && bi == 1 && bj == 10 ? -5.0f : 0); }

// Between two crossings a seam is drawn aside by the fuller of the squares it holds.
static float bow(int bi, int bj, float t, int what) { return 18.0f * t * (1 - t) * (lot(bi, bj, what) - 0.5f); }

int main(int argc, char **argv) {
  if (argc < 2) return 1;
  const int nets[3] = {12, 24, 48}, steps[3] = {900, 500, 260};
  V *p = NULL;
  int w = 0, h = 0;
  for (int net = 0; net < 3; net++) {
    int c = nets[net], wide = NX * c + 1, high = NZ * c + 1;
    V *q = malloc(sizeof(V) * wide * high);
    for (int j = 0; j < high; j++) for (int i = 0; i < wide; i++) {
      if (!p) {
        float x = TX * i / c, z = TZ * j / c, a = fabsf(2 * (x / TX - floorf(x / TX)) - 1), b = fabsf(2 * (z / TZ - floorf(z / TZ)) - 1);
        q[j * wide + i] = (V){x, -LINE + LINE * 0.8f * (1 - a * a) * (1 - b * b), z};
        continue;
      }
      // Between the places of the net before it, and none quite there.
      float fi = 0.5f * i, fj = 0.5f * j;
      int a = (int)fi >= w - 1 ? w - 2 : (int)fi, b = (int)fj >= h - 1 ? h - 2 : (int)fj;
      float s = fi - a, t = fj - b;
      V o = AT(p, a, b), u = AT(p, a + 1, b), v = AT(p, a, b + 1), e = AT(p, a + 1, b + 1);
#define BETWEEN(k) ((o.k * (1 - s) + u.k * s) * (1 - t) + (v.k * (1 - s) + e.k * s) * t)
      q[j * wide + i] = (V){BETWEEN(x) + 0.02f * (lot(i, j, 31) - 0.5f), BETWEEN(y) + 0.10f * (lot(i, j, 32) - 0.5f), BETWEEN(z) + 0.02f * (lot(i, j, 33) - 0.5f)};
    }
    free(p);
    p = q; w = wide; h = high;
    float gx = TX / c, gz = TZ / c, gd = sqrtf(gx * gx + gz * gz), push = PUSH * 12.0f / c, bend = BEND * (net == 0 ? 0.4f : net == 1 ? 0.8f : 1.0f);
    float *much = malloc(sizeof(float) * w * h), *full = malloc(sizeof(float) * w * h), *low = malloc(sizeof(float) * w * h);
    V *bent = malloc(sizeof(V) * w * h), *out = malloc(sizeof(V) * w * h);
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { AT(much, i, j) = 1 + longer(gx * i, gz * j); AT(full, i, j) = foam(gx * i, gz * j); AT(low, i, j) = sunk(gx * i, gz * j); }
    for (int step = 0; step < steps[net]; step++) {
      // The foam presses it out, the more the further it is pressed down.
      for (int j = 1; j < h - 1; j++) for (int i = 1; i < w - 1; i++) {
        V a = AT(p, i + 1, j), b = AT(p, i - 1, j), d = AT(p, i, j + 1), e = AT(p, i, j - 1);
        float ux = a.x - b.x, uy = a.y - b.y, uz = a.z - b.z, vx = d.x - e.x, vy = d.y - e.y, vz = d.z - e.z;
        float x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, m = 1 / sqrtf(x * x + y * y + z * z + 1e-9f);
        AT(out, i, j) = (V){x * m, y * m, z * m};
      }
      for (int j = 1; j < h - 1; j++) for (int i = 1; i < w - 1; i++) {
        V *a = &AT(p, i, j);
        float k = push * (AT(full, i, j) - LINE - AT(low, i, j) - a->y) / FOAM * 2.2f;
        if (k < -push) k = -push;
        a->x += AT(out, i, j).x * k; a->y += AT(out, i, j).y * k; a->z += AT(out, i, j).z * k;
      }
      // It does not like to bend, but over a seam.
      for (int j = 1; j < h - 1; j++) for (int i = 1; i < w - 1; i++) AT(bent, i, j) = over(AT(p, i + 1, j), AT(p, i - 1, j), AT(p, i, j + 1), AT(p, i, j - 1), AT(p, i, j));
      for (int j = 2; j < h - 2; j++) for (int i = 2; i < w - 2; i++) {
        if (i % c == 0 || j % c == 0) continue;
        V k = over(AT(bent, i + 1, j), AT(bent, i - 1, j), AT(bent, i, j + 1), AT(bent, i, j - 1), AT(bent, i, j)), *a = &AT(p, i, j);
        a->x -= bend * k.x; a->y -= bend * k.y; a->z -= bend * k.z;
      }
      // Nor to stretch: along its threads hardly at all, across them a little. Pulled in turns from the one end and the other.
      for (int turn = 0; turn < 2; turn++) {
        if ((step + turn) & 1) for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) threads(p, much, w, h, i, j, gx, gz, gd);
        else for (int j = h - 1; j >= 0; j--) for (int i = w - 1; i >= 0; i--) threads(p, much, w, h, i, j, gx, gz, gd);
      }
      // The seams, sewn by hand: deepest where two of them cross, and nearly straight between two crossings.
      for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) {
        int along = i % c == 0, across = j % c == 0, rim = i == 0 || j == 0 || i == w - 1 || j == h - 1;
        if (!along && !across) continue;
        V *a = &AT(p, i, j);
        float x = gx * i, z = gz * j;
        int bi = (i + c / 2) / c, bj = (j + c / 2) / c;
        float dx = x - bi * TX, dz = z - bj * TZ, knot = KNOT * (0.88f + 0.24f * lot(bi, bj, 23));
        float deep = rim ? LINE + 1.5f : LINE + (knot - LINE) * expf(-sqrtf(dx * dx + dz * dz) / 9.0f) + 0.7f * hills(x / 60, z / 60, 24) + AT(low, i, j);
        a->y += (along && across ? 1.0f : 0.55f) * (-deep - a->y);
        if (along) {
          int from = within((float)(j / c), NZ);
          float t = (float)(j - from * c) / c;
          a->x += 0.8f * (x + (rim ? 0 : astray(bi, from, 21) * (1 - t) + astray(bi, from + 1, 21) * t + bow(bi, from, t, 25)) - a->x);
        }
        if (across) {
          int from = within((float)(i / c), NX);
          float t = (float)(i - from * c) / c;
          a->z += 0.8f * (z + (rim ? 0 : astray(from, bj, 22) * (1 - t) + astray(from + 1, bj, 22) * t + bow(from, bj, t, 26)) - a->z);
        }
        if (along && across) { a->x = x + (rim ? 0 : astray(bi, bj, 21)); a->z = z + (rim ? 0 : astray(bi, bj, 22)); }
      }
    }
    free(much); free(full); free(low); free(bent); free(out);
  }
  FILE *f = fopen(argv[1], "wb");
  if (!f) return 1;
  int size[2] = {w, h};
  fwrite(size, sizeof(int), 2, f);
  fwrite(p, sizeof(V), (size_t)w * h, f);
  fclose(f);
  free(p);
  return 0;
}
