import { Module } from "@nestjs/common";
import { BackgroundTasks } from "../shared/background/background-tasks";
import { DATABASE, type Database } from "../shared/database/database";
import { StorageService } from "../shared/storage/storage.service";
import { FinishUpload } from "./application/finish-upload";
import { ManageFiles } from "./application/manage-files";
import { FILES, type Files } from "./application/ports";
import { StartUpload } from "./application/start-upload";
import { DrizzleFiles } from "./infrastructure/drizzle-files";
import { FilesController } from "./interface/files.controller";

@Module({
  controllers: [FilesController],
  providers: [
    {
      provide: FILES,
      inject: [DATABASE],
      useFactory: (database: Database) => new DrizzleFiles(database),
    },
    {
      provide: StartUpload,
      inject: [FILES, StorageService, BackgroundTasks],
      useFactory: (files: Files, storage: StorageService, background: BackgroundTasks) =>
        new StartUpload(files, storage, background),
    },
    {
      provide: FinishUpload,
      inject: [FILES, StorageService],
      useFactory: (files: Files, storage: StorageService) => new FinishUpload(files, storage),
    },
    {
      provide: ManageFiles,
      inject: [FILES, StorageService],
      useFactory: (files: Files, storage: StorageService) => new ManageFiles(files, storage),
    },
  ],
})
export class FilesModule {}
