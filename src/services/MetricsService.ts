import client from 'prom-client';

class MetricsService {
  private static registry = new client.Registry();
  private static initialized = false;
  private static processedPackets: client.Counter<string>;
  private static rejectedPackets: client.Counter<string>;
  private static processingDuration: client.Histogram<string>;
  private static comfortIndexGauge: client.Gauge<string>;

  static initialize(): void {
    if (this.initialized) return;

    client.collectDefaultMetrics({ register: this.registry });

    this.processedPackets = new client.Counter({
      name: 'comfort_index_packets_processed_total',
      help: 'Total comfort index packets processed',
      labelNames: ['result'],
      registers: [this.registry],
    });

    this.rejectedPackets = new client.Counter({
      name: 'comfort_index_packets_rejected_total',
      help: 'Total comfort index packets rejected by guard decisions',
      labelNames: ['reason'],
      registers: [this.registry],
    });

    this.processingDuration = new client.Histogram({
      name: 'comfort_index_processing_duration_ms',
      help: 'Comfort index processing duration in milliseconds',
      buckets: [10, 25, 50, 100, 250, 500, 1000, 2500, 5000],
      registers: [this.registry],
    });

    this.comfortIndexGauge = new client.Gauge({
      name: 'comfort_index_latest_value',
      help: 'Latest comfort index by site and component',
      labelNames: ['siteId', 'componentId'],
      registers: [this.registry],
    });

    this.initialized = true;
  }

  static recordProcessed(result: 'success' | 'failed' | 'skipped'): void {
    this.initialize();
    this.processedPackets.inc({ result });
  }

  static recordRejected(reason: string): void {
    this.initialize();
    this.rejectedPackets.inc({ reason });
  }

  static recordDuration(durationMs: number): void {
    this.initialize();
    this.processingDuration.observe(durationMs);
  }

  static recordComfortIndex(siteId: string, componentId: string, value: number): void {
    this.initialize();
    this.comfortIndexGauge.set({ siteId, componentId }, value);
  }

  static async metrics(): Promise<string> {
    this.initialize();
    return await this.registry.metrics();
  }

  static contentType(): string {
    this.initialize();
    return this.registry.contentType;
  }
}

export { MetricsService };
