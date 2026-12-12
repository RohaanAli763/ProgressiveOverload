/* eslint-disable react/no-unknown-property -- React Three Fiber scene attributes */
import { Asset } from 'expo-asset';
import { useLoader, useThree } from '@react-three/fiber';
import React, { Suspense, useEffect, useMemo } from 'react';
import { Platform } from 'react-native';
import { Mesh, MeshBasicMaterial, MeshStandardMaterial, Raycaster, Vector2, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isMuscle, statusColors, type Muscle, type ProgressStatus } from './statusData';
import StatusCanvas from './StatusCanvas';
import type { Point } from '../../lib/statusLayout';
import type { ModelPoint, MuscleAnchor } from './StatusLabels';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
const file = require('../../../assets/anatomy/lucius.glb') as number;
const source = Platform.OS === 'web' ? Asset.fromModule(file).uri : file;
const seamPrefix = 'seam-';

export type PickMuscle = (x: number, y: number) => { id: Muscle; point: ModelPoint } | null;

type AnchorSpec = [Muscle, ModelPoint, MuscleAnchor['placement']];
// Points are on the posed Lucius model, before camera rotation and zoom.
const frontAnchors: AnchorSpec[] = [
  ['shoulders', [0.27, 1.43, 0.07], 'outside'],
  ['biceps', [-0.29, 1.22, -0.002], 'outside'],
  ['forearms', [0.33, 0.98, 0.016], 'outside'],
  ['chest', [0.035, 1.33, 0.115], 'inside'],
  ['abs', [0, 1.13, 0.123], 'inside'],
  ['obliques', [-0.125, 1.105, 0.066], 'outside'],
  ['quads', [-0.11, 0.64, 0.085], 'outside'],
  ['calves', [0.115, 0.29, 0.012], 'outside'],
];
const backAnchors: AnchorSpec[] = [
  ['shoulders', [-0.27, 1.43, -0.14], 'outside'],
  ['triceps', [-0.30, 1.22, -0.148], 'outside'],
  ['forearms', [0.33, 0.98, -0.113], 'outside'],
  ['upper-back', [0, 1.39, -0.173], 'inside'],
  ['lats', [0.14, 1.22, -0.124], 'outside'],
  ['lower-back', [0, 1.115, -0.145], 'inside'],
  ['glutes', [-0.05, 0.86, -0.121], 'inside'],
  ['hamstrings', [0.105, 0.63, -0.091], 'outside'],
  ['calves', [-0.115, 0.29, -0.119], 'outside'],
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
  const { camera, size, invalidate } = useThree();
  const model = useMemo(() => {
    const copy = scene.clone();
    copy.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.material = object.name.startsWith(seamPrefix)
        ? new MeshBasicMaterial({ color: '#a7aaae', toneMapped: false })
        : new MeshStandardMaterial({ roughness: 0.83 });
    });
    return copy;
  }, [scene]);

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
      material.color.set(isMuscle(name) ? statusColors[statuses[name]] :
        name === 'trunks' ? '#343940' : name === 'hair' ? '#4a4e54' : '#aeb3bd');
      if (name === selected) material.color.multiplyScalar(1.35);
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
      <ambientLight intensity={1.6} />
      <directionalLight position={[3, 4, 4]} intensity={2.0} />
      <directionalLight position={[-3, 2, -4]} intensity={1.5} />
      <group rotation={[0, rotation, 0]} position={[0, 0.07, 0]} scale={zoom * 0.93}>
        <primitive object={model} position={[0, -0.92, 0]} />
      </group>
    </>
  );
}
