import { handleRequest } from "./handler.js";

export default {
  fetch(request: Request): Promise<Response> {
    return handleRequest(request, fetch);
  },
};
