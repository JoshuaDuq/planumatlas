import { Mesh } from 'three';
import type { Intersection } from 'three';
import { thicknessOf } from '../../core/catalog/thickness-ramp.ts';
import type { CorticalThickness, VertexMeasure } from '../../types/index.ts';
import { fieldDecode } from '../render/materials.ts';
import type { AnatomicalUserData, Appearance } from '../render/materials.ts';
import type { SurfaceHit } from '../render/picking.ts';

/**
 * The measure the cortex is coloured by at a hit, interpolated between the triangle's vertices as its
 * colour is. Null off the cortex, where a vertex is unmeasured, or where another colour covers it.
 */
export function measureAt(
  { face, barycoord, object }: SurfaceHit & Partial<Pick<Intersection, 'barycoord'>>,
  { cortical_thickness }: { cortical_thickness?: CorticalThickness | undefined },
  ranges: Appearance['field_ranges'],
): VertexMeasure | null {
  if (!face || !barycoord || !(object instanceof Mesh)) return null;
  const { thicknessMix, thickness, sulcMix } = object.material
    .userData as Partial<AnatomicalUserData>;
  const between = (valueOf: (vertex: number) => number) =>
    barycoord.dot({ x: valueOf(face.a), y: valueOf(face.b), z: valueOf(face.c) });
  if (sulcMix?.value) {
    const depths = object.geometry.getAttribute('_sulc');
    const [low, span] = fieldDecode(ranges, '_SULC');
    return { kind: 'sulc', mm: low + span * between((vertex) => depths.getX(vertex)) };
  }
  const codes = thickness?.thicknessCodes.value?.image.data as Uint8Array | undefined;
  if (!thicknessMix?.value || !codes) return null;
  const mm = between((vertex) => thicknessOf(codes[vertex]!, cortical_thickness!) ?? NaN);
  return Number.isNaN(mm) ? null : { kind: 'thickness', mm };
}
