// remoteTelemetry.js - Dezactivat permanent conform politicii ZERO-LEAK (AGENTS.md)
// Toate incidentele și diagnosticele rămân exclusiv locale în localHealthStore.

export function getRemoteAlertTopic() {
  return null;
}

export function getRemoteAlertUrl() {
  return null;
}

export async function sendRemoteErrorAlert() {
  return false;
}
