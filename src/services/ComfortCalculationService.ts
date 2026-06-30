import logger from '../config/Logger';
import { isTracedDevice } from '../config/DebugTrace';
import { DeviceConstants } from '../constants/DeviceConstants';
import { ComfortIndexPacket, Component, ControlParameter } from '../interface/ComfortIndexTypes';
import { ComfortIndexCalculator } from './calculation/ComfortIndexCalculator';
import { ComponentNotFoundError, DeviceMetadataService } from './DeviceMetadataService';
import { HumidityService } from './humidity/HumidityService';
import { InfluxWriteService } from './InfluxWriteService';
import { MetricsService } from './MetricsService';
import { ModeService } from './ModeService';
import { SetpointStrategyFactory } from './setpoint/SetpointStrategyFactory';
import { DecisionRulesStorageService } from './storage/DecisionRulesStorageService';
import { TemperatureStrategyChain } from './temperature/TemperatureStrategyChain';

class ComfortCalculationService {
  private static temperatureChain = new TemperatureStrategyChain();
  private static humidityService = new HumidityService();
  private static calculator = new ComfortIndexCalculator();

  static async process(packet: ComfortIndexPacket): Promise<void> {
    const startTime = Date.now();
    const traced = isTracedDevice(packet.deviceId);

    try {
      if (traced) {
        logger.info({
          siteId: packet.siteId,
          deviceId: packet.deviceId,
          timestamp: packet.timestamp,
          data: packet.data,
        }, '[TRACE] Step 1: entering comfort index processing');
      }

      const component = await DeviceMetadataService.fetchComponent(packet.siteId, packet.deviceId);

      if (traced) {
        logger.info({
          siteId: packet.siteId,
          deviceId: packet.deviceId,
          deviceType: component.deviceType,
          hasControls: !!component.controls,
          controls: component.controls,
        }, '[TRACE] Step 2: component metadata fetched');
      }

      if (!DeviceConstants.VALID_DEVICE_TYPES.includes(component.deviceType)) {
        MetricsService.recordRejected('device_type');
        if (traced) {
          logger.info({ siteId: packet.siteId, deviceId: packet.deviceId, deviceType: component.deviceType }, '[TRACE] Rejected at Step 2: invalid device type');
        }
        logger.warn({
          siteId: packet.siteId,
          deviceId: packet.deviceId,
          deviceType: component.deviceType,
        }, 'Packet rejected: invalid device type');
        return;
      }

      const configuredControl = this.getConfiguredControl(component);

      if (traced) {
        logger.info({
          siteId: packet.siteId,
          deviceId: packet.deviceId,
          configuredControl,
        }, '[TRACE] Step 3: control parameter resolution');
      }

      if (!configuredControl) {
        MetricsService.recordRejected('control_parameter');
        if (traced) {
          logger.info({ siteId: packet.siteId, deviceId: packet.deviceId }, '[TRACE] Rejected at Step 3: no valid control parameters configured');
        }
        logger.debug({ siteId: packet.siteId, deviceId: packet.deviceId }, 'Packet rejected: no valid control parameters configured');
        return;
      }

      const mode = await ModeService.fetchMode(configuredControl.deviceId, configuredControl.device_abbr, configuredControl);

      if (traced) {
        logger.info({
          siteId: packet.siteId,
          deviceId: packet.deviceId,
          mode,
          modeSource: `ModeService(${configuredControl.deviceId}, ${configuredControl.device_abbr})`,
        }, '[TRACE] Step 4: mode resolved');
      }

      // Only reject blocked mode, process all others including jouletrack (default mode)
      if (mode === 'blocked') {
        MetricsService.recordRejected('mode_blocked');
        if (traced) {
          logger.info({ siteId: packet.siteId, deviceId: packet.deviceId, mode }, '[TRACE] Rejected at Step 4: mode=blocked');
        }
        logger.debug({ siteId: packet.siteId, deviceId: packet.deviceId, mode }, 'Packet rejected: mode=blocked');
        return;
      }

      if (!['joulerecipe', 'joulethermostat', 'jouletrack'].includes(mode)) {
        MetricsService.recordRejected('mode_unsupported');
        if (traced) {
          logger.info({ siteId: packet.siteId, deviceId: packet.deviceId, mode }, '[TRACE] Rejected at Step 4: unsupported mode');
        }
        logger.debug({ siteId: packet.siteId, deviceId: packet.deviceId, mode }, 'Packet rejected: unsupported mode');
        return;
      }

      const setpointStrategy = SetpointStrategyFactory.getStrategy(mode);
      const setpointResult = await setpointStrategy.calculate({
        siteId: packet.siteId,
        componentId: packet.deviceId,
        deviceType: component.deviceType,
        mode,
        packetData: packet.data,
      });

      if (traced) {
        logger.info({
          siteId: packet.siteId,
          deviceId: packet.deviceId,
          setpoint: setpointResult.value,
          rule: setpointResult.rule,
          description: setpointResult.description,
        }, '[TRACE] Step 5: setpoint determined');
      }

      const temperatureResult = await this.temperatureChain.select({
        siteId: packet.siteId,
        componentId: packet.deviceId,
        packetData: packet.data,
      });

      if (traced) {
        logger.info({
          siteId: packet.siteId,
          deviceId: packet.deviceId,
          temperature: temperatureResult.value,
          rule: temperatureResult.rule,
          description: temperatureResult.description,
        }, '[TRACE] Step 6: temperature selected');
      }

      const humidityContext = {
        siteId: packet.siteId,
        componentId: packet.deviceId,
        packetData: packet.data,
      };
      const humiditySetpointResult = await this.humidityService.selectSetpoint(humidityContext);
      const humidityValueResult = this.humidityService.selectValue(humidityContext);

      if (traced) {
        logger.info({
          siteId: packet.siteId,
          deviceId: packet.deviceId,
          humiditySetpoint: humiditySetpointResult.value,
          humiditySetpointRule: humiditySetpointResult.rule,
          humidity: humidityValueResult.value,
          humidityValueRule: humidityValueResult.rule,
        }, '[TRACE] Step 7: humidity setpoint and value selected');
      }

      const calculationResult = this.calculator.calculate({
        setpoint: setpointResult.value,
        temperature: temperatureResult.value,
        humiditySetpoint: humiditySetpointResult.value,
        humidity: humidityValueResult.value,
        deviceType: component.deviceType,
      });

      if (traced) {
        logger.info({
          siteId: packet.siteId,
          deviceId: packet.deviceId,
          comfortIndex: calculationResult.value,
          formula: calculationResult.formula,
          inputs: {
            setpoint: setpointResult.value,
            temperature: temperatureResult.value,
            humiditySetpoint: humiditySetpointResult.value,
            humidity: humidityValueResult.value,
            deviceType: component.deviceType,
          },
        }, '[TRACE] Step 8: comfort index calculated');
      }

      await InfluxWriteService.writeComfortIndex({
        siteId: packet.siteId,
        componentId: packet.deviceId,
        deviceType: component.deviceType,
        mode,
        setpoint: setpointResult.value,
        temperature: temperatureResult.value,
        humiditySetpoint: humiditySetpointResult.value,
        humidity: humidityValueResult.value,
        comfortIndex: calculationResult.value,
        timestamp: packet.timestamp,
      });

      if (traced) {
        logger.info({ siteId: packet.siteId, deviceId: packet.deviceId, timestamp: packet.timestamp }, '[TRACE] Step 9: comfort index written to InfluxDB');
      }

      await DecisionRulesStorageService.store({
        siteId: packet.siteId,
        componentId: packet.deviceId,
        mode,
        deviceType: component.deviceType,
        setpointRule: setpointResult.rule,
        setpointDescription: setpointResult.description,
        actualSetpoint: setpointResult.value,
        temperatureRule: temperatureResult.rule,
        temperatureDescription: temperatureResult.description,
        actualTemperature: temperatureResult.value,
        humiditySetpointRule: humiditySetpointResult.rule,
        humidityValueRule: humidityValueResult.rule,
        humiditySetpoint: humiditySetpointResult.value,
        actualHumidity: humidityValueResult.value,
        comfortIndex: calculationResult.value,
        calculationFormula: calculationResult.formula,
        timestamp: packet.timestamp,
      });

      if (traced) {
        logger.info({ siteId: packet.siteId, deviceId: packet.deviceId, timestamp: packet.timestamp }, '[TRACE] Step 10: decision rules stored');
      }

      const processingTime = Date.now() - startTime;
      MetricsService.recordProcessed('success');
      MetricsService.recordDuration(processingTime);
      MetricsService.recordComfortIndex(packet.siteId, packet.deviceId, calculationResult.value);

      logger.info({
        siteId: packet.siteId,
        componentId: packet.deviceId,
        comfortIndex: calculationResult.value,
        processingTime,
      }, 'Comfort index calculated successfully');
    } catch (error) {
      if (error instanceof ComponentNotFoundError) {
        MetricsService.recordProcessed('skipped');
        MetricsService.recordRejected('component_metadata');
        MetricsService.recordDuration(Date.now() - startTime);
        if (traced) {
          logger.info({ err: error, siteId: packet.siteId, deviceId: packet.deviceId }, '[TRACE] Rejected at Step 2: component metadata not found');
        }
        logger.debug({ err: error, siteId: packet.siteId, deviceId: packet.deviceId }, 'Packet rejected: component metadata not found');
        return;
      }

      MetricsService.recordProcessed('failed');
      MetricsService.recordDuration(Date.now() - startTime);
      if (traced) {
        logger.info({ err: error, siteId: packet.siteId, deviceId: packet.deviceId }, '[TRACE] Processing failed with error');
      }
      logger.error({ err: error, siteId: packet.siteId, deviceId: packet.deviceId }, 'Comfort index calculation failed');
    }
  }

  private static getConfiguredControl(component: Component): ControlParameter | null {
    const controls = this.normalizeControls(component);
    const changeSetpoint = controls.find((control) => ['changesetpoint', 'thmchangesetpoint'].includes(control.key));

    if (this.isValidControl(changeSetpoint)) {
      return changeSetpoint;
    }

    const setValvePos = controls.find((control) => control.key === 'setvalvepos');

    if (this.isValidControl(setValvePos)) {
      return setValvePos;
    }

    return null;
  }

  private static normalizeControls(component: Component): ControlParameter[] {
    const rawControls = component.controls;

    if (!rawControls) {
      return [];
    }

    try {
      const parsedControls = typeof rawControls === 'string' ? JSON.parse(rawControls) : rawControls;
      const controls = Array.isArray(parsedControls) ? parsedControls : Object.values(parsedControls);

      return controls;
    } catch (error) {
      logger.warn({
        err: error,
        siteId: component.siteId,
        deviceId: component.deviceId,
      }, 'Failed to parse component controls');
      return [];
    }
  }

  private static isValidControl(control: ControlParameter | undefined): control is ControlParameter {
    return Boolean(control?.expression && control.deviceId && control.device_abbr);
  }
}

export { ComfortCalculationService };
