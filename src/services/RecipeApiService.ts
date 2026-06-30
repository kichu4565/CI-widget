import axios, { AxiosInstance } from 'axios';
import { OtPanelRecipe, RecipeData } from '../interface/ComfortIndexTypes';
import { AppConfig } from '../config/appConfig';

class RecipeApiService {
  private static axiosInstance: AxiosInstance;

  private static getInstance(): AxiosInstance {
    if (!this.axiosInstance) {
      const config = AppConfig.getConfig();

      this.axiosInstance = axios.create({
        baseURL: config.jtApiV2.url,
        timeout: config.jtApiV2.timeout,
      });
    }
    return this.axiosInstance;
  }

  static async fetchOtPanelRecipe(siteId: string, componentId: string): Promise<OtPanelRecipe> {
    const response = await this.getInstance().get<OtPanelRecipe>(
      '/m2/recipe/ahu/fetch-ot-panel-controlled-recipe',
      { params: { siteId, componentId } }
    );
    return response.data;
  }

  static async fetchActiveRecipe(siteId: string, componentId: string): Promise<RecipeData> {
    const response = await this.getInstance().get<RecipeData>(
      '/m2/recipe/active',
      { params: { siteId, componentId } }
    );
    return response.data;
  }
}

export { RecipeApiService };
