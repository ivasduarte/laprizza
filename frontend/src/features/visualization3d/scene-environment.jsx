import { Environment, Lightformer } from '@react-three/drei';

/**
 * Soft image-based lighting built in the browser from a few light panels (no HDR file is
 * downloaded): metal and plastic surfaces get reflections and the shadows get some fill.
 * Rendered once (frames=1); it only lights the scene, the background stays transparent.
 */
export default function SceneEnvironment({ intensity = 0.45 }) {
  return (
    <Environment resolution={128} frames={1} environmentIntensity={intensity}>
      <Lightformer
        form="rect"
        intensity={2}
        position={[0, 6, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[12, 12, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1}
        position={[-8, 3, 0]}
        rotation={[0, Math.PI / 2, 0]}
        scale={[10, 4, 1]}
        color="#fff1d6"
      />
      <Lightformer
        form="rect"
        intensity={1}
        position={[8, 3, 0]}
        rotation={[0, -Math.PI / 2, 0]}
        scale={[10, 4, 1]}
        color="#dfeaff"
      />
      <Lightformer form="ring" intensity={0.8} position={[0, 3, 8]} scale={4} />
    </Environment>
  );
}
