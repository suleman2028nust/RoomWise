export function clampPositionToRoom(
  x: number,
  z: number,
  width: number,
  depth: number,
  rotationY: number,
  roomWidth: number,
  roomLength: number,
): { x: number; z: number } {
  const hw = width / 2;
  const hd = depth / 2;
  const cosR = Math.cos(rotationY);
  const sinR = Math.sin(rotationY);
  const effHalfW = Math.abs(hw * cosR) + Math.abs(hd * sinR);
  const effHalfD = Math.abs(hw * sinR) + Math.abs(hd * cosR);

  const clampedX =
    effHalfW * 2 >= roomWidth
      ? roomWidth / 2
      : Math.max(effHalfW, Math.min(roomWidth - effHalfW, x));
  const clampedZ =
    effHalfD * 2 >= roomLength
      ? roomLength / 2
      : Math.max(effHalfD, Math.min(roomLength - effHalfD, z));

  return {
    x: Number(clampedX.toFixed(2)),
    z: Number(clampedZ.toFixed(2)),
  };
}
