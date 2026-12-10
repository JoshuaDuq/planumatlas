import { Group } from 'three';

/**
 * A group whose matrices rest while it is hidden.
 *
 * A walk of the scene works out every object's matrices, drawn or not, and each frame starts with
 * one. A hidden group that nothing reads until it is shown again is left out of the walk, with all
 * it holds: the first walk that finds it shown works its matrices out as it always did. It is for
 * what is only drawn and picked while shown; `updateWorldMatrix` still reaches a hidden one.
 */
export class RestingGroup extends Group {
  override updateMatrixWorld(force?: boolean): void {
    if (this.visible) super.updateMatrixWorld(force);
  }
}
