import { Component } from '../interface/ComfortIndexTypes';
import { ComponentRepository } from '../repositories/ComponentRepository';

class ComponentNotFoundError extends Error {
  constructor(siteId: string, deviceId: string) {
    super(`Component not found for ${siteId}:${deviceId}`);
    this.name = 'ComponentNotFoundError';
  }
}

class DeviceMetadataService {
  private static repository?: ComponentRepository;

  static async fetchComponent(siteId: string, deviceId: string): Promise<Component> {
    const component = await this.getRepository().findBySiteAndDevice(siteId, deviceId);

    if (!component) {
      throw new ComponentNotFoundError(siteId, deviceId);
    }

    return component;
  }

  private static getRepository(): ComponentRepository {
    if (!this.repository) {
      this.repository = new ComponentRepository();
    }

    return this.repository;
  }
}

export { ComponentNotFoundError, DeviceMetadataService };
