import { type HttpClient, HttpStatusCode } from "@/data/protocols";
import {
  InvalidCredentialsError,
  UnexpectedError,
  UnprocessableEntity,
} from "@/domain/errors";
import type {
  PatchValorPosicaoModel,
  PatchValorPosicaoParams,
  PatchValorPosicaoRequest,
  PatchValorPosicaoUseCase,
} from "@/domain/usecases";

/** Informa quanto foi colocado numa aplicação que veio da corretora. */
export class PatchValorPosicao implements PatchValorPosicaoUseCase {
  constructor(
    private readonly url: string,
    private readonly httpClient: HttpClient,
  ) {}

  async patch(
    { id }: PatchValorPosicaoParams,
    body: PatchValorPosicaoRequest,
  ): Promise<PatchValorPosicaoModel> {
    const httpResponse = await this.httpClient.request<PatchValorPosicaoModel>({
      url: this.url.replace(":id", encodeURIComponent(id)),
      method: "patch",
      body,
    });

    switch (httpResponse.statusCode) {
      case HttpStatusCode.ok:
        return httpResponse.body;
      case HttpStatusCode.badRequest:
        throw new UnprocessableEntity();
      case HttpStatusCode.unauthorized:
        throw new InvalidCredentialsError();
      default:
        throw new UnexpectedError();
    }
  }
}
