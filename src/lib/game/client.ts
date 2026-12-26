/** An error answer from our API. A plain Error from fetch means the server was not reached. */
export class RequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function request<T>(url: string, body?: object): Promise<T> {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: body && { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new RequestError(
      response.status,
      data?.error?.code ?? "SERVER_ERROR",
      data?.error?.message ?? "Something went wrong. Please try again.",
    );
  }
  return data;
}
