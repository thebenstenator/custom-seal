import * as THREE from "three";

// ─── Temple-arm retention loop ───────────────────────────────────────────────
//
// A closed loop that the glasses' temple arm slides through, attached to the
// outer (temporal) wall of each seal by a short tab. It holds the seal in place
// without magnets or glue, so it works on almost any frame.
//
// Geometry, in a per-seal frame:
//   depth  — the face normal (glasses → face). The arm runs back from the hinge
//            roughly along this direction, so the loop's hole axis is the depth
//            axis. In the print orientation that axis is vertical, which makes
//            the loop a plain 2D extrusion: no overhangs, no supports.
//   lat    — outward, away from the nose (perpendicular to depth).
//   up     — world up, made perpendicular to depth and lat.
//
// The loop and tab are separate closed shells that overlap the seal wall.
// Slicers union overlapping shells, so no mesh boolean is needed.
//
// All parameters are in millimetres; world space is 1 unit = 100 mm.

export interface TempleLoopParams {
  enabled: boolean;
  armWidthMm: number;      // arm thickness, side to side (measured near the hinge)
  armHeightMm: number;     // arm height, top to bottom (measured near the hinge)
  clearanceMm: number;     // added to both arm dimensions so the arm slides through
  wallMm: number;          // loop wall thickness
  lengthMm: number;        // loop length along the arm
  behindFrameMm: number;   // where the loop starts, measured back from the frame
  lateralOffsetMm: number; // extra gap between seal wall and loop (outward)
  verticalOffsetMm: number;// move the loop up (+) or down (−) from the seal's outer point
}

export const DEFAULT_TEMPLE_LOOP: TempleLoopParams = {
  enabled: true,
  armWidthMm: 3,
  armHeightMm: 6,
  clearanceMm: 0.5,
  wallMm: 1.6,
  lengthMm: 5,
  behindFrameMm: 4,
  lateralOffsetMm: 0,
  verticalOffsetMm: 0,
};

const MM = 0.01;            // mm → world units
const TAB_HEIGHT_MM = 3;    // tab size along `up`
const TAB_OVERLAP_MM = 1;   // how far the tab reaches into the seal wall
const CORNER_SEGMENTS = 6;  // points per rounded corner

// Points of a rounded rectangle centred on the origin, counter-clockwise in
// (u, v). Same parametrisation for any size, so an inner and outer outline
// made with the same corner angles line up point for point.
function roundedRect(halfU: number, halfV: number, r: number): [number, number][] {
  const pts: [number, number][] = [];
  const centres: [number, number][] = [
    [halfU - r, halfV - r],
    [-(halfU - r), halfV - r],
    [-(halfU - r), -(halfV - r)],
    [halfU - r, -(halfV - r)],
  ];
  for (let c = 0; c < 4; c++) {
    for (let k = 0; k <= CORNER_SEGMENTS; k++) {
      const a = (c + k / CORNER_SEGMENTS) * (Math.PI / 2);
      pts.push([centres[c][0] + r * Math.cos(a), centres[c][1] + r * Math.sin(a)]);
    }
  }
  return pts;
}

interface Frame3 {
  origin: THREE.Vector3; // loop centre at depth 0
  lat: THREE.Vector3;
  up: THREE.Vector3;
  depth: THREE.Vector3;
}

const at = (f: Frame3, u: number, v: number, d: number) =>
  f.origin.clone()
    .addScaledVector(f.lat, u)
    .addScaledVector(f.up, v)
    .addScaledVector(f.depth, d);

// Hollow tube: rounded-rect outline with a rounded-rect hole, extruded along depth.
function buildTube(
  f: Frame3,
  halfU: number, halfV: number, rIn: number, wall: number,
  d0: number, d1: number,
): THREE.BufferGeometry {
  const inner = roundedRect(halfU, halfV, rIn);
  const outer = roundedRect(halfU + wall, halfV + wall, rIn + wall);
  const n = inner.length;

  // Rings: 0 outer@d0, 1 inner@d0, 2 outer@d1, 3 inner@d1
  const rings = [
    outer.map(([u, v]) => at(f, u, v, d0)),
    inner.map(([u, v]) => at(f, u, v, d0)),
    outer.map(([u, v]) => at(f, u, v, d1)),
    inner.map(([u, v]) => at(f, u, v, d1)),
  ];
  const pos = new Float32Array(4 * n * 3);
  rings.forEach((ring, r) => ring.forEach((p, i) => p.toArray(pos, (r * n + i) * 3)));

  const V = (r: number, i: number) => r * n + i;
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    // Outer wall, faces outward
    idx.push(V(0, i), V(0, j), V(2, j), V(0, i), V(2, j), V(2, i));
    // Inner wall, faces into the hole
    idx.push(V(1, i), V(3, j), V(1, j), V(1, i), V(3, i), V(3, j));
    // d0 cap, faces −depth
    idx.push(V(0, i), V(1, j), V(0, j), V(0, i), V(1, i), V(1, j));
    // d1 cap, faces +depth
    idx.push(V(2, i), V(2, j), V(3, j), V(2, i), V(3, j), V(3, i));
  }
  return finish(pos, idx, f);
}

// Solid box spanning [u0,u1] × [v0,v1] × [d0,d1].
function buildBox(
  f: Frame3,
  u0: number, u1: number, v0: number, v1: number, d0: number, d1: number,
): THREE.BufferGeometry {
  const corners: THREE.Vector3[] = [];
  for (let k = 0; k < 8; k++) {
    corners.push(at(f, k & 1 ? u1 : u0, k & 2 ? v1 : v0, k & 4 ? d1 : d0));
  }
  const pos = new Float32Array(24);
  corners.forEach((p, i) => p.toArray(pos, i * 3));
  // Faces as (a, b, c, d) quads, counter-clockwise seen from outside in a
  // right-handed (u, v, d) frame.
  const quads = [
    [0, 2, 3, 1], // −d
    [4, 5, 7, 6], // +d
    [0, 1, 5, 4], // −v
    [2, 6, 7, 3], // +v
    [0, 4, 6, 2], // −u
    [1, 3, 7, 5], // +u
  ];
  const idx: number[] = [];
  for (const [a, b, c, d] of quads) idx.push(a, b, c, a, c, d);
  return finish(pos, idx, f);
}

// The windings above assume (lat, up, depth) is right-handed. If it is not,
// flip every triangle so normals still point outward.
function finish(pos: Float32Array, idx: number[], f: Frame3): THREE.BufferGeometry {
  const rightHanded =
    new THREE.Vector3().crossVectors(f.lat, f.up).dot(f.depth) > 0;
  if (!rightHanded) {
    for (let t = 0; t < idx.length; t += 3) {
      const tmp = idx[t + 1];
      idx[t + 1] = idx[t + 2];
      idx[t + 2] = tmp;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/**
 * Builds the loop and tab for one seal.
 *
 * @param glassesEdge  seal path at the frame-contact side (world space)
 * @param faceEdge     matching face-contact points (world space)
 * @param outward      direction away from the nose for this seal
 * @param faceNormal   glasses → face
 * @param sealOuterHalfWidth  how far the seal's outer surface sits beyond the
 *                     path (half the flange thickness), world units
 */
export function buildTempleLoop(
  glassesEdge: THREE.Vector3[],
  faceEdge: THREE.Vector3[],
  outward: THREE.Vector3,
  faceNormal: THREE.Vector3,
  sealOuterHalfWidth: number,
  params: TempleLoopParams,
  worldUp: THREE.Vector3 = new THREE.Vector3(0, 0, 1),
): THREE.BufferGeometry[] {
  if (!params.enabled || glassesEdge.length < 3) return [];

  const depth = faceNormal.clone().normalize();
  const lat = outward.clone().addScaledVector(depth, -outward.dot(depth)).normalize();
  const up = worldUp.clone()
    .addScaledVector(depth, -worldUp.dot(depth))
    .addScaledVector(lat, -worldUp.dot(lat));
  if (up.lengthSq() < 1e-8) up.crossVectors(depth, lat);
  up.normalize();

  // Outermost point of the seal path along `lat`.
  let best = 0;
  let bestLat = -Infinity;
  glassesEdge.forEach((p, i) => {
    const l = p.dot(lat);
    if (l > bestLat) { bestLat = l; best = i; }
  });
  const anchor = glassesEdge[best];
  const anchorDepth = faceEdge[best]
    ? faceEdge[best].clone().sub(anchor).dot(depth)
    : Infinity;

  const halfU = ((params.armWidthMm + params.clearanceMm) / 2) * MM;
  const halfV = ((params.armHeightMm + params.clearanceMm) / 2) * MM;
  const rIn = Math.min(halfU, halfV) * 0.8;
  const wall = params.wallMm * MM;

  // Loop centre: just outside the seal's outer surface, plus any user offset.
  const centreLat = sealOuterHalfWidth + params.lateralOffsetMm * MM + wall + halfU;
  const f: Frame3 = {
    origin: anchor.clone()
      .addScaledVector(lat, centreLat)
      .addScaledVector(up, params.verticalOffsetMm * MM),
    lat, up, depth,
  };

  const d0 = params.behindFrameMm * MM;
  const d1 = d0 + params.lengthMm * MM;
  const tube = buildTube(f, halfU, halfV, rIn, wall, d0, d1);

  // Tab from inside the seal wall to the middle of the loop's inner wall.
  // If the loop was moved up or down, the seal wall at the tab's height sits
  // further in than the anchor, so reach to the seal path at that height.
  const hv = Math.min(TAB_HEIGHT_MM * MM, 2 * (halfV + wall)) / 2;
  const tabUpMid = f.origin.dot(up);
  let wallLat = -Infinity;
  for (const p of glassesEdge) {
    if (Math.abs(p.dot(up) - tabUpMid) <= hv) wallLat = Math.max(wallLat, p.dot(lat));
  }
  if (!isFinite(wallLat)) wallLat = bestLat; // no path points at that height
  const originLat = f.origin.dot(lat);

  // The tab spans the loop's length. Where the seal is shallow at the temple
  // and ends before the loop starts, the tab starts further forward, inside
  // the seal, so the loop never floats free.
  const tabD0 = Math.max(0, Math.min(d0, anchorDepth - TAB_OVERLAP_MM * MM));
  const u0 = wallLat - originLat - TAB_OVERLAP_MM * MM;
  const u1 = -halfU - wall / 2;
  return [tube, buildBox(f, u0, u1, -hv, hv, tabD0, d1)];
}
