import { KafkaMessage } from 'kafkajs';
import { DeviceConstants } from '../constants/DeviceConstants';
import logger from '../config/Logger';
import { isTracedDevice } from '../config/DebugTrace';
import { ComfortIndexPacket, SensorData } from '../interface/ComfortIndexTypes';
import { ComfortCalculationService } from '../services/ComfortCalculationService';
import { MetricsService } from '../services/MetricsService';
import moment from 'moment-timezone';

class ComfortIndexDataHandler {
  async handle(message: KafkaMessage): Promise<void> {
    try {
      // Debug: Log raw message structure (sample every 100th message)
      const randomSample = Math.random() < 0.01; // 1% sampling
      if (randomSample) {
        const rawValue = message.value?.toString();
        if (rawValue) {
          try {
            const parsedPreview = JSON.parse(rawValue);
            console.log('=== RAW KAFKA MESSAGE ===');
            console.log('Is Array:', Array.isArray(parsedPreview));
            console.log('Keys:', Object.keys(parsedPreview));
            console.log('Sample:', JSON.stringify(parsedPreview).slice(0, 200));
          } catch (e) {
            console.log('=== RAW KAFKA MESSAGE (PARSE ERROR) ===');
            console.log('Raw value:', rawValue.slice(0, 200));
          }
        }
      }

      const packets = this.parsePackets(message);

      for (const packet of packets) {
        const traced = isTracedDevice(packet.deviceId);

        if (traced) {
          logger.info({
            siteId: packet.siteId,
            deviceId: packet.deviceId,
            status: packet.status,
            timestamp: packet.timestamp,
            timestampWithTimezone: packet.timestampWithTimezone,
            data: packet.data,
          }, '[TRACE] Packet parsed from Kafka message');
        }

        if (!this.isValidStatus(packet)) {
          MetricsService.recordRejected('status');
          if (traced) {
            logger.info({ siteId: packet.siteId, deviceId: packet.deviceId, status: packet.status }, '[TRACE] Packet rejected: status !== 1');
          }
          logger.debug({ packetId: `${packet.siteId}:${packet.deviceId}`, status: packet.status }, 'Packet rejected: status !== 1');
          continue;
        }

        await ComfortCalculationService.process(packet);
      }
    } catch (error) {
      MetricsService.recordProcessed('failed');
      logger.error({
        err: error,
        key: message.key?.toString(),
        valuePreview: message.value?.toString().slice(0, 500),
      }, 'Failed to handle Kafka message');
    }
  }

  private parsePackets(message: KafkaMessage): ComfortIndexPacket[] {
    if (!message.value) {
      throw new Error('Kafka message value is empty');
    }

    const parsed = JSON.parse(message.value.toString());
    const candidates = this.unwrapCandidates(parsed);
    const packets = candidates
      .map((candidate) => this.toPacket(candidate))
      .filter((packet): packet is ComfortIndexPacket => packet !== null);

    if (packets.length === 0) {
      throw new Error(`Kafka message has no comfort index packet candidates. Keys: ${Object.keys(parsed).join(',')}`);
    }

    return packets;
  }

  private unwrapCandidates(parsed: unknown): unknown[] {
    if (Array.isArray(parsed)) {
      return parsed;
    }

    if (!this.isRecord(parsed)) {
      return [];
    }

    for (const key of ['payload', 'message', 'body']) {
      const wrapped = parsed[key];

      if (typeof wrapped === 'string') {
        try {
          return this.unwrapCandidates(JSON.parse(wrapped));
        } catch {
          return [];
        }
      }

      if (wrapped !== undefined) {
        return this.unwrapCandidates(wrapped);
      }
    }

    for (const key of ['records', 'events', 'packets']) {
      const collection = parsed[key];

      if (Array.isArray(collection)) {
        return collection;
      }
    }

    if (Array.isArray(parsed.data) && !parsed.deviceId && !parsed.componentId) {
      return parsed.data;
    }

    return [parsed];
  }

  private toPacket(candidate: unknown): ComfortIndexPacket | null {
    if (!this.isRecord(candidate)) {
      return null;
    }

    const data = this.getPacketData(candidate);
    const siteId = candidate.siteId || candidate.site_id || data.siteId || data.site_id;
    const deviceId = candidate.deviceId || candidate.componentId || candidate.assetId || data.deviceId || data.componentId || data.assetId;

    if (!siteId || !deviceId) {
      return null;
    }

    // Timestamp extraction exactly like altlife service
    const rawTimestamp = candidate.timestamp || candidate.ts || data.timestamp || data.ts;
    const rawTimestampWithTimezone = candidate.timestampWithTimezone || data.timestampWithTimezone;

    let timestamp: number;
    if (rawTimestampWithTimezone || rawTimestamp) {
      try {
        const timestampToParse: any = rawTimestampWithTimezone || rawTimestamp;
        // Use moment.tz() exactly like altlife
        const momentTimestamp = moment.tz(timestampToParse, "Asia/Kolkata");
        if (momentTimestamp.isValid()) {
          // Use unix() * 1000 exactly like altlife
          timestamp = momentTimestamp.unix() * 1000;
        } else {
          timestamp = Date.now();
        }
      } catch (error) {
        timestamp = Date.now();
      }
    } else {
      timestamp = Date.now();
    }

    return {
      siteId: String(siteId),
      deviceId: String(deviceId),
      data: this.toSensorData(data),
      timestamp,
      timestampWithTimezone: this.getOptionalString(candidate.timestampWithTimezone || data.timestampWithTimezone),
      status: Number(candidate.status ?? data.status ?? 0),
    };
  }

  private getPacketData(candidate: Record<string, unknown>): Record<string, unknown> {
    const data = candidate.data || candidate.params || candidate.values || candidate.readings;
    return this.isRecord(data) ? data : candidate;
  }

  private toSensorData(data: Record<string, unknown>): SensorData {
    return Object.entries(data).reduce<SensorData>((acc, [key, value]) => {
      if (typeof value === 'number' || typeof value === 'string' || value === undefined) {
        acc[key] = value;
      }

      return acc;
    }, {});
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private getOptionalString(value: unknown): string | undefined {
    return value === undefined ? undefined : String(value);
  }

  private isValidStatus(packet: ComfortIndexPacket): boolean {
    return packet.status === DeviceConstants.ACTIVE_STATUS;
  }
}

export { ComfortIndexDataHandler };
