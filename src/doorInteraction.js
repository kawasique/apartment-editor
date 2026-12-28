import * as THREE from 'three';

export function createDoors(tower, camera) {
  const doors = new Map();
  tower.children.forEach((level, levelIndex) => {
    const architecture = level.children[0];
    if (!architecture) return;
    architecture.traverse((object) => {
      const data = object.userData.door;
      if (!data) return;
      doors.set(`${levelIndex}:${data.openingIndex}`, { pivot: object, data, open: false });
    });
  });

  const raycaster = new THREE.Raycaster();
  raycaster.far = 3;
  const center = new THREE.Vector2(0, 0);

  function targetedDoor() {
    tower.updateWorldMatrix(true, true);
    camera.updateWorldMatrix(true, false);
    raycaster.setFromCamera(center, camera);
    for (const hit of raycaster.intersectObject(tower, true)) {
      const object = hit.object;
      let ancestor = object;
      while (ancestor.parent && ancestor.parent !== tower) ancestor = ancestor.parent;
      if (!ancestor.visible) continue;
      if (object.userData.doorOpening !== undefined) {
        let level = object;
        while (level.parent && level.parent !== tower) level = level.parent;
        const levelIndex = tower.children.indexOf(level);
        const door = doors.get(`${levelIndex}:${object.userData.doorOpening}`);
        if (door) return door;
      }
      if (object.userData.pickOnly || object.visible === false || object.material?.visible === false)
        continue;
      return null;
    }
    return null;
  }

  return {
    update(dt) {
      let changed = false;
      const step = Math.max(0, Number.isFinite(dt) ? dt : 0) * Math.PI * 2;
      for (const door of doors.values()) {
        const target = door.open ? door.data.openRotation : door.data.closedRotation;
        const difference = target - door.pivot.rotation.y;
        if (difference !== 0 && step > 0) {
          door.pivot.rotation.y += Math.sign(difference) * Math.min(Math.abs(difference), step);
          changed = true;
        }
      }
      return changed;
    },
    toggle() {
      const door = targetedDoor();
      if (door) door.open = !door.open;
    },
    isOpen(levelIndex, openingIndex) {
      const door = doors.get(`${levelIndex}:${openingIndex}`);
      return !!door && Math.abs(door.pivot.rotation.y - door.data.openRotation) < 0.01;
    },
    hint() {
      const door = targetedDoor();
      return door ? (door.open ? 'E / клик — закрыть дверь' : 'E / клик — открыть дверь') : '';
    },
  };
}
