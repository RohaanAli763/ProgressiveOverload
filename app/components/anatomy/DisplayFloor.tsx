/* eslint-disable react/no-unknown-property -- React Three Fiber scene attributes */
import React, { useMemo } from 'react';
import { Color } from 'three';
import type { Palette } from '../../theme/tokens';

// The lowest Atlas vertex is 0.001 above its origin, translated down by 0.94.
const sole = -0.939;
const thickness = 0.036;
const radius = 0.49;
const vertexShader = `
  varying vec2 plane;
  varying vec4 clip;
  void main() {
    plane = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    clip = gl_Position;
  }
`;

// A single floor plane. Derivatives keep the grid hairlines approximately
// one pixel wide even as the rows converge towards the horizon.
const gridShader = `
  varying vec2 plane;
  varying vec4 clip;
  uniform vec3 ink;
  void main() {
    vec2 cell = plane / 0.27;
    vec2 pixels = abs(fract(cell + 0.5) - 0.5) / max(fwidth(cell), vec2(0.0001));
    float line = 1. - smoothstep(0., 1., min(pixels.x, pixels.y));
    float fade = 1. - smoothstep(1.2, 10., length(plane * vec2(2.5, 1.)));
    vec2 screen = abs(clip.xy / clip.w);
    fade *= (1. - smoothstep(0.70, 1., screen.x)) * (1. - smoothstep(0.88, 1., screen.y));
    float contact = 1. - smoothstep(0.38, 0.62, length(plane));
    gl_FragColor = vec4(mix(ink, vec3(0.), contact), line * 0.28 * fade + contact * 0.24);
    #include <colorspace_fragment>
  }
`;

// The small index marks, front arc and foot shadows are in turntable space.
// They rotate with the figure without additional draw calls or image assets.
const deckShader = `
  varying vec2 plane;
  uniform vec3 surface;
  uniform vec3 edge;
  uniform vec3 accent;
  void main() {
    float r = length(plane);
    float aa = max(fwidth(r), 0.0001);
    float angle = atan(plane.x, -plane.y);
    float tick = abs(fract(angle * 9.549297 + 0.5) - 0.5);
    float marks = (1. - smoothstep(0.035, 0.09, tick)) * smoothstep(0.413, 0.432, r);
    float arc = 1. - smoothstep(0.31, 0.33, abs(angle));
    float rim = smoothstep(0.465-aa, 0.465+aa, r);
    float band = 1. - smoothstep(0.006, 0.006+aa, abs(r-0.475));
    vec2 feet = (vec2(abs(plane.x), plane.y) - vec2(0.186, -0.08)) / vec2(0.105, 0.212);
    float shadow = 1. - smoothstep(0.08, 1.12, length(feet));
    vec3 base = mix(surface, edge, r * 0.72 + rim * 0.54);
    base *= 1. - shadow * 0.55;
    base = mix(base, accent, marks * (1. - rim) * 0.42);
    gl_FragColor = vec4(mix(base, accent, band * (0.28 + arc * 0.72)), 1.);
    #include <colorspace_fragment>
  }
`;

export function DisplayFloor({ palette, rotation }: { palette: Palette; rotation: number }) {
  const inks = useMemo(() => ({
    ink: { value: new Color(palette.muted) },
    surface: { value: new Color(palette.surface) },
    edge: { value: new Color(palette.border) },
    accent: { value: new Color(palette.accent) },
  }), [palette]);

  return (
    <group position={[0, sole, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -thickness, 0]}>
        <planeGeometry args={[10, 20]} />
        <shaderMaterial uniforms={inks} vertexShader={vertexShader} fragmentShader={gridShader}
          transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <group rotation={[0, rotation, 0]}>
        <mesh position={[0, -thickness / 2, 0]}>
          <cylinderGeometry args={[radius, radius - 0.008, thickness, 96, 1, true]} />
          <meshBasicMaterial color={palette.light ? '#B7BDCA' : palette.raised} toneMapped={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[radius, 96]} />
          <shaderMaterial uniforms={inks} vertexShader={vertexShader} fragmentShader={deckShader} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
