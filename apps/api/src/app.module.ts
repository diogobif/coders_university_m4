import { type DynamicModule, Module } from "@nestjs/common";
import { AuthModule } from "./modules/auth/auth.module";
import { FilesModule } from "./modules/files/files.module";
import { HealthController } from "./modules/health/interface/health.controller";
import { SharedModule, type SharedModuleOptions } from "./modules/shared/shared.module";

@Module({})
export class AppModule {
  static forRoot(options: SharedModuleOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [SharedModule.forRoot(options), AuthModule, FilesModule],
      controllers: [HealthController],
    };
  }
}
