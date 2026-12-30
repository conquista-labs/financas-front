import { type HttpClient, HttpStatusCode } from "@/data/protocols";
import {
  InvalidCredentialsError,
  UnexpectedError,
  UnprocessableEntity,
} from "@/domain/errors";

import { PatchValorPosicao } from "./patchValorPosicao";

const usecase = (statusCode: HttpStatusCode, body: unknown = {}) => {
  const http: HttpClient = {
    request: vi.fn().mockResolvedValue({ statusCode, body }),
  };
  return {
    http,
    patch: () =>
      new PatchValorPosicao("/patrimonios/posicoes/:id/valor", http).patch(
        { id: "riza" },
        { valor: 7000 },
      ),
  };
};

describe("PatchValorPosicao", () => {
  it("faz PATCH na posição com o valor", async () => {
    const { http, patch } = usecase(HttpStatusCode.ok, {
      data: { id: "riza" },
    });
    await expect(patch()).resolves.toEqual({ data: { id: "riza" } });
    expect(http.request).toHaveBeenCalledWith({
      url: "/patrimonios/posicoes/riza/valor",
      method: "patch",
      body: { valor: 7000 },
    });
  });

  it.each([
    [HttpStatusCode.badRequest, UnprocessableEntity],
    [HttpStatusCode.unauthorized, InvalidCredentialsError],
    [HttpStatusCode.notFound, UnexpectedError],
  ])("status %s vira erro", async (status, erro) => {
    await expect(usecase(status).patch()).rejects.toBeInstanceOf(erro);
  });
});
