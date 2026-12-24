import { callBackend, writeBackend } from './backendClient';
import * as TimeService from './TimeService';
import type { ClipboardItem, ClipboardService } from './ClipboardService';
import type { SmsProviderState } from './providers/SmsProvider';
import type { ActivityResult, IntentPayload } from './types/manifest';

type Clock = { timestamp: number; timezone: string; flowing: boolean; speed: number };
export type Screenshot = { id: string; timestamp: number; source: string; image: string };
type SystemState = { sms?: SmsProviderState | null; sim_numbers?: string[] | null; screenshots?: Screenshot[]; clock?: Clock; clipboard: ClipboardItem | null; activity_result: object | null; id_counters?: Record<string, number> };
let localShots: Screenshot[] = [];
export function screenshots() { return system?.screenshots ?? localShots; }
export function saveScreenshot(shot: Screenshot) {
  const shots = [shot, ...screenshots()];
  if (!system) { localShots = shots; return; }
  system = { ...system, screenshots: shots };
  writeBackend('system', system);
}
let system: SystemState | undefined;
let restoring = false;

export function snapshotSimNumbers() { return system?.sim_numbers; }

export function supportsPosition() { return system?.clock != null; }

export function captureClock() {
  if (!system?.clock || restoring) return;
  const config = TimeService.getTimeConfig();
  const clock: Clock = {
    timestamp: Math.floor(TimeService.now()), timezone: TimeService.getTimezone(),
    flowing: config.flowing !== false, speed: config.speed,
  };
  if (JSON.stringify(clock) === JSON.stringify(system.clock)) return;
  system = { ...system, clock };
  writeBackend('system', system);
}

export function resumeClock() {
  if (!restoring) return;
  if (system?.clock?.flowing) TimeService.setFlowing(true);
  restoring = false;
  TimeService.subscribeClock(captureClock);
}

export async function restoreSystem(clipboard: typeof ClipboardService) {
  try {
    system = await callBackend('GET', 'system') as SystemState;
  } catch (error) {
    if (error instanceof Error && error.message.endsWith('/system: 404')) return;
    throw error;
  }
  if (system.clock) {
    restoring = true;
    const { timestamp, timezone, speed } = system.clock;
    TimeService.initTimeService({mode: 'simulated', simulatedTime: timestamp, timezone, speed, flowing: false});
  }
  // Legacy servers only. Current phones keep the inbox in apps.sms.
  if ('sms' in system) {
    const { defaultSmsState, useSmsProviderStore } = await import('./providers/SmsProvider');
    useSmsProviderStore.setState(system.sms ?? structuredClone(defaultSmsState));
    useSmsProviderStore.subscribe(sms => {
      if (!system) return;
      system = { ...system, sms };
      writeBackend('system', system);
    });
  }
  clipboard.restore(system.clipboard);
  clipboard.subscribe(({ current }) => {
    if (!system || current === system.clipboard) return;
    system = { ...system, clipboard: current };
    writeBackend('system', system);
  });
  return true;
}

export function reportActivityResult(from: string, to: string, intent: IntentPayload | undefined, result: ActivityResult) {
  if (!system) return;
  system = { ...system, activity_result: { from, to, action: intent?.action, ...result } };
  writeBackend('system', system);
}

// Restoring a phone also rewinds allocation. Wall-clock IDs remain the fallback for standalone apps.
export function nextPhoneId(app: string, prefix: string): string | undefined {
  if (!system?.id_counters) return;
  const key = `${app}.${prefix}`;
  const n = (system.id_counters[key] ?? 0) + 1;
  system = { ...system, id_counters: { ...system.id_counters, [key]: n } };
  writeBackend('system', system);
  return `${prefix}_sim_${n}`;
}
