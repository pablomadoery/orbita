// Sample the audio clock, not the frame count. The sinusoidal term speeds up
// the surface at each beat without accumulating drift over a full revolution.
function planetAngle(seconds, tempo, phase, beatsPerTurn, halfSpeed) {
  if (!beatsPerTurn) return 0;
  const beats = (seconds * tempo) / 60 - phase;
  const tau = Math.PI * 2;
  return (tau * beats + 0.55 * Math.sin(tau * beats)) / (beatsPerTurn * (halfSpeed ? 2 : 1));
}
