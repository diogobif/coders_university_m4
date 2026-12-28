import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
} from "@nestjs/common";
import { z } from "zod";
import type { ActiveSession } from "../../auth/application/ports";
import { CurrentSession } from "../../auth/interface/session.guard";
import { ApiError } from "../../shared/http/api-error";
import { validate } from "../../shared/http/validate";
import { FinishUpload } from "../application/finish-upload";
import { type DownloadAddress, ManageFiles } from "../application/manage-files";
import type { StoredFile } from "../application/ports";
import { type StartedUpload, StartUpload } from "../application/start-upload";
import { startUploadSchema } from "./start-upload.schema";

type FileBody = Omit<StoredFile, "storedAt"> & { uploadedAt: Date };

const toBody = ({ id, name, type, size, storedAt }: StoredFile): FileBody => ({
  id,
  name,
  type,
  size,
  uploadedAt: storedAt,
});

/** The same for a missing file, another user's file, and an address that is not a file. */
const notFound = () =>
  new ApiError(HttpStatus.NOT_FOUND, { code: "not_found", message: "Not found." });

const startErrors = {
  storage_full: () =>
    new ApiError(HttpStatus.CONFLICT, {
      code: "storage_full",
      message: "Your storage is full. Delete some files and try again.",
    }),
  too_many_uploads: () =>
    new ApiError(HttpStatus.TOO_MANY_REQUESTS, {
      code: "too_many_uploads",
      message: "Too many uploads. Try again later.",
    }),
};

const finishErrors = {
  not_found: notFound,
  file_not_received: () =>
    new ApiError(HttpStatus.CONFLICT, {
      code: "file_not_received",
      message: "The file has not arrived yet. Send it and try again.",
    }),
  invalid_file: () =>
    new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, {
      code: "invalid_file",
      message: "This file is not a valid PDF or Markdown file.",
    }),
};

function fileId(id: string): string {
  if (!z.uuid().safeParse(id).success) {
    throw notFound();
  }
  return id;
}

@Controller("files")
export class FilesController {
  constructor(
    @Inject(StartUpload) private readonly startUpload: StartUpload,
    @Inject(FinishUpload) private readonly finishUpload: FinishUpload,
    @Inject(ManageFiles) private readonly manageFiles: ManageFiles,
  ) {}

  @Post()
  async start(
    @CurrentSession() { user }: ActiveSession,
    @Body() body: unknown,
  ): Promise<StartedUpload> {
    const result = await this.startUpload.execute(user.id, validate(startUploadSchema, body));
    if (result.outcome !== "started") {
      throw startErrors[result.outcome]();
    }
    return result.upload;
  }

  @Post(":id/finish")
  @HttpCode(HttpStatus.OK)
  async finish(
    @CurrentSession() { user }: ActiveSession,
    @Param("id") id: string,
  ): Promise<{ file: FileBody }> {
    const result = await this.finishUpload.execute(user.id, fileId(id));
    if (result.outcome !== "finished") {
      throw finishErrors[result.outcome]();
    }
    return { file: toBody(result.file) };
  }

  @Get()
  async list(@CurrentSession() { user }: ActiveSession): Promise<{ files: FileBody[] }> {
    return { files: (await this.manageFiles.list(user.id)).map(toBody) };
  }

  @Get(":id/download")
  async download(
    @CurrentSession() { user }: ActiveSession,
    @Param("id") id: string,
  ): Promise<DownloadAddress> {
    const address = await this.manageFiles.download(user.id, fileId(id));
    if (!address) {
      throw notFound();
    }
    return address;
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@CurrentSession() { user }: ActiveSession, @Param("id") id: string): Promise<void> {
    if (!(await this.manageFiles.delete(user.id, fileId(id)))) {
      throw notFound();
    }
  }
}
