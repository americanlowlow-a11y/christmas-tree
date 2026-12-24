import * as THREE from 'three';
import { SNOW_FRAGMENT_SHADER, SNOW_VERTEX_SHADER } from './shaders/treeShaders';

export class SnowSystem {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;

  constructor(count: number, pixelRatio: number) {
    const positions = new Float32Array(count * 3);
    const params = new Float32Array(count * 4);

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const i4 = i * 4;
      positions[i3] = (Math.random() - 0.5) * 34;
      positions[i3 + 1] = (Math.random() - 0.5) * 26;
      positions[i3 + 2] = (Math.random() - 0.5) * 34;

      params[i4] = 0.65 + Math.random() * 1.45; // fall speed
      params[i4 + 1] = 1.6 + Math.pow(Math.random(), 1.6) * 4.2; // size
      params[i4 + 2] = Math.random(); // phase
      params[i4 + 3] = 0.35 + Math.random() * 0.95; // drift amplitude
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aSnowParams', new THREE.BufferAttribute(params, 4));

    this.material = new THREE.ShaderMaterial({
      vertexShader: SNOW_VERTEX_SHADER,
      fragmentShader: SNOW_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio }
      }
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  setPixelRatio(pixelRatio: number): void {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  update(elapsed: number): void {
    this.material.uniforms.uTime.value = elapsed;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
