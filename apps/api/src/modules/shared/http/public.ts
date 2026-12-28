import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC = "isPublic";

/** Opens an endpoint, or every endpoint of a controller, to requests without a session. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
