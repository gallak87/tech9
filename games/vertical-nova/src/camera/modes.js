// Keep the menu order and the driving shortcut identical. Developer views
// are temporary and never become a saved driving preference.
export const DRIVING_CAMERAS = ['chase', 'cockpit', 'vista'];

export function nextDrivingCamera(mode) {
  const next = (DRIVING_CAMERAS.indexOf(mode) + 1) % DRIVING_CAMERAS.length;
  return DRIVING_CAMERAS[next];
}
