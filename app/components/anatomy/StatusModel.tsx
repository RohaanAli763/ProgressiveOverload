/* eslint-disable react/no-unknown-property -- React Three Fiber scene attributes */
import { Asset } from 'expo-asset';
import { useLoader, useThree } from '@react-three/fiber';
import React, { Suspense, useEffect, useMemo } from 'react';
import { Platform } from 'react-native';
import { Mesh, MeshBasicMaterial, MeshStandardMaterial, Raycaster, SRGBColorSpace, TextureLoader, Vector2, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isMuscle, statusColors, type Muscle, type ProgressStatus } from './statusData';
import StatusCanvas from './StatusCanvas';
import type { Point } from '../../lib/statusLayout';
import type { ModelPoint, MuscleAnchor } from './StatusLabels';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
const file = require('../../../assets/anatomy/atlas.glb') as number;
const fibers = require('../../../assets/anatomy/atlas.jpg') as number;
const textureSource = Platform.OS === 'web' ? Asset.fromModule(fibers).uri : fibers;
const source = Platform.OS === 'web' ? Asset.fromModule(file).uri : file;
const seamPrefix = 'seam-';

// Expo loads the separate image without the browser-only glTF Blob path.
class FiberMapLoader extends TextureLoader {
  override load(...[url, loaded, progress, error]: Parameters<TextureLoader['load']>) {
    return super.load(url, (map) => {
      map.flipY = false;
      map.colorSpace = SRGBColorSpace;
      loaded?.(map);
    }, progress, error);
  }
}

export type PickMuscle = (x: number, y: number) => { id: Muscle; point: ModelPoint } | null;

type AnchorSpec = [Muscle, ModelPoint, MuscleAnchor['placement']];
// Raycast surface points on Atlas V4, before camera rotation and zoom.
const frontAnchors: AnchorSpec[] = [
  ['shoulders', [0.2444, 1.4852, 0.0996], 'outside'],
  ['biceps', [-0.282, 1.3348, 0.1055], 'outside'],
  ['forearms', [0.314, 1.128, 0.0792], 'outside'],
  ['chest', [0, 1.4288, 0.1494], 'inside'],
  ['abs', [0, 1.2408, 0.1314], 'inside'],
  ['obliques', [-0.1053, 1.222, 0.1216], 'outside'],
  ['quads', [-0.1128, 0.7708, 0.1528], 'outside'],
  ['calves', [0.1504, 0.376, 0.0671], 'outside'],
];
const backAnchors: AnchorSpec[] = [
  ['shoulders', [-0.2444, 1.4852, -0.0847], 'outside'],
  ['triceps', [-0.282, 1.3348, -0.0602], 'outside'],
  ['forearms', [0.314, 1.128, -0.0232], 'outside'],
  ['upper-back', [0, 1.4476, -0.0821], 'inside'],
  ['lats', [0.1203, 1.2972, -0.0918], 'outside'],
  ['lower-back', [0, 1.1844, -0.0636], 'inside'],
  ['glutes', [-0.0846, 1.0152, -0.0996], 'inside'],
  ['hamstrings', [0.1128, 0.7708, -0.0473], 'outside'],
  ['calves', [-0.1504, 0.376, -0.0724], 'outside'],
];

type ModelProps = {
  rotation: number;
  zoom: number;
  selected: Muscle | null;
  statuses: Record<Muscle, ProgressStatus>;
  registerPick: (picker: PickMuscle | null) => void;
  showLabels: boolean;
  selectedPoint?: ModelPoint;
  onProject: (labels: MuscleAnchor[], selected: Point | null) => void;
};

export default function StatusViewer(props: ModelProps) {
  return (
    <StatusCanvas frameloop="demand" camera={{ position: [0, 0, 3.55], fov: 34 }}>
      <Suspense fallback={null}><StatusModel {...props} /></Suspense>
    </StatusCanvas>
  );
}

function StatusModel({ rotation, zoom, selected, statuses, registerPick, showLabels, selectedPoint, onProject }: ModelProps) {
  const { scene } = useLoader(GLTFLoader, source as string);
  const texture = useLoader(FiberMapLoader, textureSource as string);
  const { camera, size, invalidate } = useThree();
  const model = useMemo(() => {
    const copy = scene.clone();
    copy.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.material = object.name.startsWith(seamPrefix)
        ? new MeshBasicMaterial({ color: '#ccd2d3', toneMapped: false })
        : new MeshStandardMaterial({ map: texture, roughness: 0.78, toneMapped: false });
    });
    return copy;
  }, [scene, texture]);

  useEffect(() => () => {
    model.traverse((object) => {
      if (object instanceof Mesh) (object.material as MeshStandardMaterial | MeshBasicMaterial).dispose();
    });
  }, [model]);

  useEffect(() => {
    model.traverse((object) => {
      if (!(object instanceof Mesh) || object.name.startsWith(seamPrefix)) return;
      const material = object.material as MeshStandardMaterial;
      const name = object.name;
      // Restore luminance lost when multiplying the grey fiber map by a tint.
      material.color.set(isMuscle(name) ? statusColors[statuses[name]] : '#dadcde')
        .multiplyScalar(name === selected ? 2.5 : 1.85);
    });
    invalidate();
  }, [model, statuses, selected, invalidate]);

  useEffect(() => {
    const ray = new Raycaster();
    registerPick((x, y) => {
      if (!size.width || !size.height) return null;
      ray.setFromCamera(new Vector2(x / size.width * 2 - 1, 1 - y / size.height * 2), camera);
      const hit = ray.intersectObject(model, true)[0];
      if (!hit) return null;
      const name = hit.object.name;
      const id = name.startsWith(seamPrefix) ? name.slice(seamPrefix.length) : name;
      return isMuscle(id) ? { id, point: model.worldToLocal(hit.point).toArray() } : null;
    });
    return () => registerPick(null);
  }, [camera, size, model, registerPick]);

  useEffect(() => {
    const project = ([x, y, z]: ModelPoint) => {
      const v = model.localToWorld(new Vector3(x, y, z)).project(camera);
      return { x: (v.x + 1) * size.width / 2, y: (1 - v.y) * size.height / 2 };
    };
    const anchors = Math.cos(rotation) >= 0 ? frontAnchors : backAnchors;
    const labels = showLabels ? anchors.map(([id, point, placement]) => ({ id, point, placement, ...project(point) })) : [];
    onProject(labels, selectedPoint ? project(selectedPoint) : null);
  }, [camera, model, onProject, rotation, selectedPoint, showLabels, size, zoom]);

  return (
    <>
      <ambientLight intensity={1.45} />
      <directionalLight position={[-3, 5, 4]} intensity={3.2} />
      <directionalLight position={[3, 4, -4]} intensity={3.1} />
      <group rotation={[0, rotation, 0]} position={[0, 0.105, 0]} scale={zoom * 0.94}>
        <primitive object={model} position={[0, -0.94, 0]} />
      </group>
    </>
  );
}
