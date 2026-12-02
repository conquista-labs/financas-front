import { type HttpClient, HttpStatusCode } from "@/data/protocols";
import { InvalidCredentialsError, UnexpectedError } from "@/domain/errors";

import { GetParceladas } from "./getParceladas";

const cliente = (statusCode: HttpStatusCode, body: unknown = { data: [] }) => {
  const httpClient: HttpClient = {
    request: vi.fn().mockResolvedValue({ statusCode, body }),
  };
  return httpClient;
};

describe("GetParceladas", () => {
  it("faz GET na url com os params e devolve o body", async () => {
    const http = cliente(HttpStatusCode.ok, { message: "ok", data: [] });
    await expect(
      new GetParceladas("/transacoes/parceladas", http).get({
        mesesQuitadas: 3,
      }),
    ).resolves.toEqual({ message: "ok", data: [] });
    expect(http.request).toHaveBeenCalledWith({
      url: "/transacoes/parceladas",
      method: "get",
      params: { mesesQuitadas: 3 },
    });
  });

  it("401 vira InvalidCredentialsError", async () => {
    await expect(
      new GetParceladas("/x", cliente(HttpStatusCode.unauthorized)).get(),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it("outros status viram UnexpectedError", async () => {
    await expect(
      new GetParceladas("/x", cliente(HttpStatusCode.serverError)).get(),
    ).rejects.toBeInstanceOf(UnexpectedError);
  });
});
