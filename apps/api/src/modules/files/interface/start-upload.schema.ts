import { z } from "zod";
import { fileTypes, MAX_FILE_BYTES, typeOfName } from "../domain/file-rules";

const wrongType = "Use a PDF or Markdown file.";

export const startUploadSchema = z
  .object({
    name: z
      .string("Enter the file name.")
      .trim()
      .min(1, "Enter the file name.")
      .max(255, "Use a file name of up to 255 characters.")
      .regex(/^[^\p{Cc}/\\]*$/u, "Remove the invalid characters from the file name.")
      .refine((name) => typeOfName(name) !== undefined, wrongType),
    type: z.enum(fileTypes, wrongType),
    size: z
      .int("Enter the file size in bytes.")
      .min(1, "This file is empty.")
      .max(MAX_FILE_BYTES, "Use a file of up to 50 MB."),
  })
  .refine(({ name, type }) => typeOfName(name) === type, {
    path: ["type"],
    message: "The file type does not match the file name.",
  });
