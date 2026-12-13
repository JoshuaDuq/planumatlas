import { BufferAttribute, BufferGeometry, Mesh, MeshPhysicalMaterial } from 'three';
import type { Region } from '../../types/index.ts';
import type { AnatomicalUserData } from '../render/materials.ts';

/** A cortical mesh with just the material uniforms the layer under test uses. */
export function vertexMesh(id: string, vertices: number, userData: Partial<AnatomicalUserData>) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices * 3), 3));
  const material = Object.assign(new MeshPhysicalMaterial(), { userData });
  const shown = new Mesh(geometry, material);
  shown.userData['region_id'] = id;
  return shown;
}

export type VertexMesh = ReturnType<typeof vertexMesh>;

export const region = (id: string, atlas: string, vertexCount: number) =>
  ({ id, atlas, vertex_count: vertexCount }) as Region;
