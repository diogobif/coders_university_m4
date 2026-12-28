import { Controller, Get } from "@nestjs/common";
import { Public } from "../../shared/http/public";

@Public()
@Controller("health")
export class HealthController {
  @Get()
  getHealth(): { status: "ok" } {
    return { status: "ok" };
  }
}
