import type { NestExpressApplication } from "@nestjs/platform-express";
import type { AppConfig } from "./modules/shared/config/config";
import { ApiExceptionFilter } from "./modules/shared/http/api-exception.filter";
import { preventCaching, refuseOtherSites } from "./modules/shared/http/request-rules";

/** Settings shared by the running API and its tests. */
export function configureApp(app: NestExpressApplication, config: AppConfig): void {
  app.setGlobalPrefix("api/v1");
  // Read the visitor's address from proxy headers only for proxies we know about.
  app.set("trust proxy", config.trustProxyHops);
  app.disable("x-powered-by");
  app.use(preventCaching, refuseOtherSites(config.webUrl));
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();
}
