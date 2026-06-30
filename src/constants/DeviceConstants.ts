export class DeviceConstants {
  static readonly VALID_DEVICE_TYPES = ['criticalAhu', 'ahu', 'fcu', 'cas'] as const;
  static readonly SUPPORTED_CONTROL_PARAMETERS = ['changesetpoint', 'setvalvepos'] as const;
  static readonly KNOWN_MODES = ['jouletrack', 'joulerecipe', 'joulethermostat', 'blocked'] as const;
  static readonly REJECTED_MODE = 'jouletrack';
  static readonly ACTIVE_STATUS = 1;
  static readonly DEFAULT_TEMPERATURE = 24;
  static readonly DEFAULT_HUMIDITY = 50;
}
