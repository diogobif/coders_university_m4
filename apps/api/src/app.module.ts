import { Module } from "@nestjs/common";
import { HelloController } from "./modules/hello/interface/hello.controller";

@Module({
  controllers: [HelloController],
})
export class AppModule {}
