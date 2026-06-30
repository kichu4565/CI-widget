const DEFAULT_TRACE_DEVICE_IDS = 'suh-hyd_25';

const TRACE_DEVICE_IDS: ReadonlySet<string> = new Set(
  (process.env.TRACE_DEVICE_IDS || DEFAULT_TRACE_DEVICE_IDS)
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id.length > 0),
);

const isTracedDevice = (deviceId: string | undefined): boolean =>
  deviceId !== undefined && TRACE_DEVICE_IDS.has(deviceId);

export { TRACE_DEVICE_IDS, isTracedDevice };
