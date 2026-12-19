// Generate the app assets with node scripts/prepare-status-model.cjs --atlas
// Legacy: node scripts/prepare-status-model.cjs <original Lucius GLB>
const fs = require('node:fs');
const path = require('node:path');


const nonMuscle = new Set(['neutral', 'trunks', 'hair']);
const { atlasScores } = require('./atlas-regions.cjs');

// Lucius faces +Z. Each rule is positive inside its region, in model metres.
// Keep signed scores so the cut follows the boundary across each triangle.
function regionScores(x, y, z, mesh) {
  if (mesh === 7 || mesh === 8) return new Map([['hair', 1]]);
  if (mesh === 0 || mesh === 4 || mesh === 5 || mesh === 6) return new Map([['neutral', 1]]);
  const side = Math.abs(x);
  const interval = (value, low, high) => Math.min(value - low, high - value);
  const hips = interval(y, 0.79, 0.98);
  const thighs = interval(y, 0.49, 0.79);
  const upperBody = y - 0.98;
  const upperArm = interval(side, 0.23, 0.50);
  const torso = Math.min(upperBody, 0.23 - side, 1.49 - y);
  const chestLine = y - (1.27 + 0.08 * side);
  const abEdge = 0.077 + 0.07 * (y - 1.13) - 0.2 * (y - 1.13) ** 2;
  const upperBackLine = y - (1.31 + 0.36 * side);
  const latLine = Math.min(side - 0.077, y - 1.08);
  // The shoulder overlaps the adjacent torso and arm rules, so give it priority.
  const shoulder = Math.min(interval(side, 0.161, 0.32), y - 1.34);
  const frontCore = Math.min(torso, z, -chestLine, -shoulder);
  const rules = [
    ['glutes', Math.min(hips, -0.028 - z)],
    ['trunks', Math.min(hips, z + 0.028)],
    ['quads', Math.min(thighs, z - 0.012)],
    ['hamstrings', Math.min(thighs, 0.012 - z)],
    ['calves', interval(y, 0.12, 0.49)],
    ['shoulders', shoulder],
    ['biceps', Math.min(upperBody, upperArm, z + 0.067, -shoulder)],
    ['triceps', Math.min(upperBody, upperArm, -0.067 - z, -shoulder)],
    ['forearms', Math.min(upperBody, interval(side, 0.50, 0.72))],
    ['chest', Math.min(torso, z, chestLine, -shoulder)],
    ['abs', Math.min(frontCore, abEdge - side)],
    ['obliques', Math.min(frontCore, side - abEdge)],
    ['upper-back', Math.min(torso, -z, upperBackLine, -shoulder)],
    ['lats', Math.min(torso, -z, -upperBackLine, latLine, -shoulder)],
    ['lower-back', Math.min(torso, -z, -upperBackLine, -latLine, -shoulder)],
  ];
  const scores = new Map();
  for (const [label, score] of rules) scores.set(label, score);
  scores.set('neutral', -Math.max(...scores.values()));
  return scores;
}

function clip(polygon, distance) {
  const result = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const da = distance(a);
    const db = distance(b);
    if (da >= 0) result.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      const t = da / (da - db);
      result.push(a.map((weight, index) => weight + t * (b[index] - weight)));
    }
  }
  return result;
}

function armAngle(x, y) {
  if (y < 1.12) return 0;
  const weight = Math.max(0, Math.min(1, (Math.abs(x) - 0.17) / 0.14));
  return Math.sign(x) * -0.93 * weight * weight * (3 - 2 * weight);
}

async function main() {
  if (process.argv[2] === '--atlas') return prepareAtlas();
  if (!process.argv[2]) throw new Error('Pass the original Lucius GLB path');
  const source = fs.readFileSync(process.argv[2]);
  const jsonLength = source.readUInt32LE(12);
  const model = JSON.parse(source.toString('utf8', 20, 20 + jsonLength));
  const bin = source.subarray(28 + jsonLength);
  const draco = require('draco3d');
  const d = await draco.createDecoderModule();
  const decoder = new d.Decoder();
  const positions = [];
  const normals = [];
  const groups = new Map();

  model.meshes.forEach((mesh, meshIndex) => {
    const primitive = mesh.primitives[0];
    const extension = primitive.extensions.KHR_draco_mesh_compression;
    const view = model.bufferViews[extension.bufferView];
    const bytes = bin.subarray(view.byteOffset, view.byteOffset + view.byteLength);
    const input = new d.DecoderBuffer();
    input.Init(new Int8Array(bytes), bytes.length);
    const geometry = new d.Mesh();
    const status = decoder.DecodeBufferToMesh(input, geometry);
    if (!status.ok()) throw new Error(status.error_msg());
    const read = (key) => {
      const values = new d.DracoFloat32Array();
      const attribute = decoder.GetAttributeByUniqueId(geometry, extension.attributes[key]);
      decoder.GetAttributeFloatForAllPoints(geometry, attribute, values);
      const result = Array.from({ length: values.size() }, (_, index) => values.GetValue(index));
      d.destroy(values);
      return result;
    };
    const pts = read('POSITION');
    const nrm = read('NORMAL');
    const base = positions.length / 3;
    for (let i = 0; i < pts.length; i += 3) {
      const [x, y, z] = pts.slice(i, i + 3);
      const angle = armAngle(x, y);
      const pivotX = Math.sign(x) * 0.20;
      const pivotY = 1.43;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      positions.push(pivotX + (x - pivotX) * cos - (y - pivotY) * sin,
        pivotY + (x - pivotX) * sin + (y - pivotY) * cos, z);
      normals.push(nrm[i] * cos - nrm[i + 1] * sin, nrm[i] * sin + nrm[i + 1] * cos, nrm[i + 2]);
    }
    const face = new d.DracoInt32Array();
    const faces = [];
    const vertexScores = [];
    for (let i = 0; i < pts.length; i += 3) {
      vertexScores.push(regionScores(pts[i], pts[i + 1], pts[i + 2], meshIndex));
    }
    for (let i = 0; i < geometry.num_faces(); i++) {
      decoder.GetFaceFromMesh(geometry, i, face);
      faces.push(face.GetValue(0), face.GetValue(1), face.GetValue(2));
    }
    splitFaces(positions, normals, [], groups, faces, vertexScores, .005, base);
    [face, status, geometry, input].forEach((item) => d.destroy(item));
  });
  d.destroy(decoder);
  if (positions.length / 3 > 65535) throw new Error('Mesh exceeds 16-bit index range');

  writeGLB(positions, normals, [], groups, 'lucius.glb');
}

// Refine only where a linear edge would miss a curved fold. Share each
// midpoint with both incident triangles, including across UV chart edges.
function refineEdges(faces, positions, normals, uvs, scores) {
  const owner = entry => [...entry].reduce((best, pair) => pair[1] > best[1] ? pair : best)[0];
  const limit = scores.length;
  const labels = scores.map(owner);
  const midpoints = new Map();
  const refined = [];
  function split(a,b,c) {
    const v = [a,b,c];
    let best = 0, cut;
    for (let k=0;k<3;k++) {
      const i=v[k], j=v[(k+1)%3], last=v[(k+2)%3];
      if (i>=limit || j>=limit) continue;
      const left=labels[i], right=labels[j];
      if (left === right) continue;
      const key = Math.min(i,j)*65536 + Math.max(i,j);
      if (!midpoints.has(key)) {
        const p = [0,1,2].map(axis => (positions[3*i+axis]+positions[3*j+axis])/2);
        const s = atlasScores(...p);
        const margin = entry => entry.get(left)-entry.get(right);
        const error = Math.abs(margin(s)-(margin(scores[i])+margin(scores[j]))/2);
        const length = Math.hypot(...p.map((x,n) => x-positions[3*i+n]))*2/.0188;
        if (length > .29 && (error > .045 || length > 1.7)) {
          midpoints.set(key, scores.length);
          scores.push(s);
          labels.push(owner(s));
          positions.push(...p);
          const normal = [0,1,2].map(n => normals[3*i+n]+normals[3*j+n]);
          const norm = Math.hypot(...normal);
          normals.push(...normal.map(n => n/norm));
          for (let n=0;n<2;n++) uvs.push((uvs[2*i+n]+uvs[2*j+n])/2);
        } else midpoints.set(key, -1);
      }
      const mid = midpoints.get(key);
      if (mid >= 0) {
        const length = Math.hypot(...[0,1,2].map(n => positions[3*i+n]-positions[3*j+n]));
        if (length > best) {
          best = length;
          cut = [i,j,mid,last];
        }
      }
    }
    if (cut) {
      const [i,j,mid,last] = cut;
      split(i,mid,last);
      split(mid,j,last);
    } else refined.push(a,b,c);
  }
  for (let i=0;i<faces.length;i+=3) split(faces[i],faces[i+1],faces[i+2]);
  return refined;
}

function prepareAtlas() {
  const source = fs.readFileSync(path.join(__dirname,'../design/anatomy/v4/atlas.glb'));
  const n = source.readUInt32LE(12);
  const model = JSON.parse(source.toString('utf8',20,20+n));
  const view = id => {
    const { byteOffset = 0, byteLength } = model.bufferViews[id];
    return source.subarray(28+n+byteOffset,28+n+byteOffset+byteLength);
  };
  const read = (id, Type) => {
    const a = model.accessors[id];
    const data = view(a.bufferView);
    if (a.byteOffset || (Type === Float32Array ? 5126 : 5123) !== a.componentType) throw Error('Unexpected Atlas layout');
    return Array.from(new Type(data.buffer,data.byteOffset,data.length/Type.BYTES_PER_ELEMENT));
  };
  const {attributes,indices} = model.meshes[0].primitives[0];
  const positions = read(attributes.POSITION,Float32Array);
  const normals = read(attributes.NORMAL,Float32Array);
  const uvs = read(attributes.TEXCOORD_0,Float32Array);
  const faces = read(indices,Uint16Array);
  const scores = [];
  for (let i=0;i<positions.length;i+=3) scores.push(atlasScores(...positions.slice(i,i+3)));
  const groups = new Map();
  let refined = faces;
  for (let pass=0;pass<3;pass++) refined = refineEdges(refined,positions,normals,uvs,scores);
  splitFaces(positions,normals,uvs,groups,refined,scores,.19,0);
  writeGLB(positions,normals,uvs,groups,'atlas.glb');
  // Use Expo's native asset loader instead of a browser-only Blob URL.
  fs.writeFileSync(path.join(__dirname,'../assets/anatomy/atlas.jpg'),view(model.images[0].bufferView));
}

function splitFaces(positions, normals, uvs, groups, faces, vertexScores, seamWidth, base) {
  const cuts = new Map();
  const add = (key, vertices) => {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(...vertices);
  };
  const cornerWeights = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const emit = (key, polygon, corners) => {
    if (polygon.length < 3) return;
    const indices = polygon.map((weights) => {
      const sourceIndex = weights.findIndex((weight) => weight > 1 - 1e-8);
      if (sourceIndex >= 0) return corners[sourceIndex];
      const interpolate = (array) => [0, 1, 2].map((axis) =>
        corners.reduce((sum, vertex, index) => sum + array[vertex * 3 + axis] * weights[index], 0));
      const point = interpolate(positions);
      const normal = interpolate(normals);
      const length = Math.hypot(...normal) || 1;
      const uv = uvs.length ? [0,1].map(axis => corners.reduce((sum,v,j) =>
        sum + uvs[2*v+axis]*weights[j],0)) : [];
      const cutKey = [...point, ...normal, ...uv].map((value) => Math.round(value * 1e6)).join(':');
      if (!cuts.has(cutKey)) {
        cuts.set(cutKey, positions.length / 3);
        positions.push(...point);
        uvs.push(...uv);
        normals.push(...normal.map((component) => component / length));
      }
      return cuts.get(cutKey);
    });
    for (let i = 1; i + 1 < indices.length; i++) {
      const triangle = [indices[0], indices[i], indices[i + 1]];
      if (new Set(triangle).size === 3) add(key, triangle);
    }
  };
  for (let i = 0; i < faces.length; i += 3) {
    const vertices = faces.slice(i,i+3);
    const corners = vertices.map(v => v+base);
    const scores = vertices.map(v => vertexScores[v]);
    const candidates = scores.map((entry) => {
      const best = Math.max(...entry.values());
      return [...entry].filter(([, score]) => score >= best - seamWidth).map(([label]) => label);
    });
    const winners = [...new Set(candidates.flat())];
    const labels = winners.length === 1 ? winners : [...scores[0].keys()].sort();
    if (labels.length === 1) {
      add(labels[0], corners);
      continue;
    }
    for (const [rank, label] of labels.entries()) {
      const rivals = labels.filter((other) => other !== label);
      let cell = cornerWeights;
      const difference = (other) => (weights) => weights.reduce((sum, weight, j) =>
        sum + weight * ((scores[j].get(label) ?? 0) - (scores[j].get(other) ?? 0)), 0)
        + (rank - labels.indexOf(other)) * 1e-7;
      // A region owns the part where its interpolated score wins.
      for (const other of rivals) cell = clip(cell, difference(other));
      if (!nonMuscle.has(label)) {
        // Peel a little off each side where two muscle colors actually meet.
        for (const other of rivals.filter((rival) => !nonMuscle.has(rival))) {
          const compare = difference(other);
          emit(`seam-${label}`, clip(cell, (weights) => seamWidth - compare(weights)), corners);
          cell = clip(cell, (weights) => compare(weights) - seamWidth);
        }
      }
      emit(label, cell, corners);
    }
  }
}

function writeGLB(positions,normals,uvs,groups,filename) {
  if (positions.length/3 > 65535) throw Error('Mesh exceeds 16-bit index range');
  const chunks = [];
  const output = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }], nodes: [],
    meshes: [], buffers: [], bufferViews: [], accessors: [],
  };
  let offset = 0;
  const accessor = (array, type, componentType, count, bounds = {}) => {
    const data = Buffer.from(array.buffer);
    const bufferView = output.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length }) - 1;
    const padding = Buffer.alloc((4 - data.length % 4) % 4);
    chunks.push(data, padding);
    offset += data.length + padding.length;
    return output.accessors.push({ bufferView, type, componentType, count, ...bounds }) - 1;
  };
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  positions.forEach((value, i) => {
    min[i % 3] = Math.min(min[i % 3], value);
    max[i % 3] = Math.max(max[i % 3], value);
  });
  const POSITION = accessor(Float32Array.from(positions), 'VEC3', 5126, positions.length / 3, { min, max });
  const NORMAL = accessor(Float32Array.from(normals), 'VEC3', 5126, normals.length / 3);
  const attributes = { POSITION, NORMAL };
  if (uvs.length) attributes.TEXCOORD_0 = accessor(Float32Array.from(uvs), 'VEC2', 5126, uvs.length / 2);
  for (const [name, indices] of groups) {
    const index = accessor(Uint16Array.from(indices), 'SCALAR', 5123, indices.length);
    const mesh = output.meshes.push({ primitives: [{ attributes, indices: index }] }) - 1;
    output.scenes[0].nodes.push(output.nodes.push({ name, mesh }) - 1);
    console.log(name, indices.length / 3, 'triangles');
  }
  output.buffers.push({ byteLength: offset });
  const json = JSON.stringify(output);
  const meta = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4));
  const header = Buffer.alloc(20);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + meta.length + offset, 8);
  header.writeUInt32LE(meta.length, 12);
  header.write('JSON', 16);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(offset);
  binHeader.write('BIN', 4);
  const destination = path.join(__dirname, '../assets/anatomy');
  fs.mkdirSync(destination, { recursive: true });
  fs.writeFileSync(path.join(destination, filename), Buffer.concat([header, meta, binHeader, ...chunks]));
  console.log('Output:', header.readUInt32LE(8), 'bytes');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
