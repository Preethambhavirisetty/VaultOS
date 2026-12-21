import createClient from "openapi-fetch";
import { QueryClient } from "@tanstack/react-query";
import type { paths } from "./schema";
export const client = createClient<paths>({ credentials: "same-origin" });
client.use({
  async onResponse({ response }) {
    if (!response.ok) {
      const body: unknown = await response
        .clone()
        .json()
        .catch(() => null);
      const message =
        body &&
        typeof body === "object" &&
        "detail" in body &&
        typeof body.detail === "string"
          ? body.detail
          : "Request failed. Please try again.";
      throw new ApiError(message, response.status);
    }
  },
});
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
